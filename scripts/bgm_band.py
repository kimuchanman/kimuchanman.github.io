"""ゲームの BGM を MuseScore_General で演奏し、繰り返し用の mp3 に書き出す部品。

必要なもの: numpy scipy pedalboard soundfile pyloudnorm、ffmpeg、tinysoundfont(pip の --no-deps で入れると PortAudio が要らない)
"""
import pathlib, subprocess, tempfile
import numpy as np, pyloudnorm, soundfile as sf, tinysoundfont
from pedalboard import Pedalboard, HighpassFilter, LowpassFilter, Reverb

SR = 44100


def swing(beat):
    whole, part = divmod(beat, 1)
    return whole + (.58 if abs(part - .5) < .01 else part)


class Part:
    def __init__(self, band, program, level, pan, bank):
        self.band, self.program, self.level, self.pan, self.bank, self.events = band, program, level, pan, bank, []

    def note(self, bar, beat, key, velocity, beats):
        rng, length = self.band.rng, self.band.beat
        start = int((bar * 4 + swing(beat)) * length + max(0, rng.normal(4, 3)) * SR / 1000)
        loud = int(np.clip(velocity + rng.normal(0, 4), 1, 127))
        self.events += [(start, 1, key, loud), (start + int(beats * length), 0, key, 0)]

    def render(self):
        synth = tinysoundfont.Synth(samplerate=SR, gain=0)
        synth.program_select(0, synth.sfload(self.band.soundfont), self.bank, self.program)
        blocks, now = [], 0
        for at, on, key, velocity in sorted(self.events) + [(self.band.length, 0, 0, 0)]:
            at = min(at, self.band.length)
            if at > now:
                blocks.append(np.frombuffer(bytes(synth.generate(at - now)), np.float32).reshape(-1, 2).copy())
                now = at
            synth.noteon(0, key, velocity) if on else synth.noteoff(0, key)
        sound = np.concatenate(blocks)
        frames = np.sqrt((sound[:len(sound) // 2048 * 2048].reshape(-1, 4096) ** 2).mean(axis=1))
        playing = frames[frames > frames.max() * .1]
        gain = 10 ** (self.level / 20) / np.sqrt((playing ** 2).mean())
        return sound * gain * np.array([min(1, 1 - self.pan), min(1, 1 + self.pan)])


class Band:
    def __init__(self, soundfont, bpm, bars, seed):
        self.soundfont, self.beat, self.rng, self.parts = soundfont, SR * 60 / bpm, np.random.default_rng(seed), []
        self.length = int((bars * 4 + 1.5) * self.beat)

    def part(self, program, level, pan, bank=0):
        self.parts.append(Part(self, program, level, pan, bank))
        return self.parts[-1]

    def save(self, out, loudness=-26):
        mix = sum(part.render() for part in self.parts).astype(np.float32)
        room = Pedalboard([HighpassFilter(60), LowpassFilter(9500), Reverb(room_size=.35, damping=.6, wet_level=.14, dry_level=.86)])
        mix = room(mix.T, SR).T
        # 曲の切れ目で音が途切れて聞こえないよう、最後は無音まで下げてから繰り返す。
        fade = int(1.8 * self.beat)
        mix[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 2
        mix *= 10 ** ((loudness - pyloudnorm.Meter(SR).integrated_loudness(mix)) / 20)
        out = pathlib.Path(out)
        out.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory() as folder:
            wav = pathlib.Path(folder) / 'bgm.wav'
            sf.write(wav, mix, SR, subtype='PCM_24')
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '96k', '-map_metadata', '-1', out], check=True)
        print(f'{len(mix) / SR:.1f} 秒 最大 {20 * np.log10(np.abs(mix).max()):.1f} dBFS {out.stat().st_size // 1024} KB')
