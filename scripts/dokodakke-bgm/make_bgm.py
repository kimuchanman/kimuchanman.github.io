"""「どこだっけ？」の BGM を演奏して mp3 に書き出す。

python make_bgm.py <出力 mp3> <MuseScore_General.sf3>
必要なもの: numpy scipy pedalboard soundfile pyloudnorm、ffmpeg、tinysoundfont(pip の --no-deps で入れると PortAudio が要らない)
"""
import pathlib, subprocess, sys, tempfile
import numpy as np, pyloudnorm, soundfile as sf, tinysoundfont
from pedalboard import Pedalboard, HighpassFilter, LowpassFilter, Reverb

OUT, SOUNDFONT = pathlib.Path(sys.argv[1]), sys.argv[2]
SR, BPM, BARS = 44100, 104, 32
BEAT = SR * 60 / BPM
LENGTH = int((BARS * 4 + 1.5) * BEAT)
LOUDNESS = -26
rng = np.random.default_rng(7)

CHORDS = {
    'F': (5, [0, 4, 7]), 'Dm7': (2, [0, 3, 7, 10]), 'Gm7': (7, [0, 3, 7, 10]), 'C7': (0, [0, 4, 7, 10]),
    'Am7': (9, [0, 3, 7, 10]), 'D7': (2, [0, 4, 7, 10]), 'Bb': (10, [0, 4, 7, 11]), 'Bdim': (11, [0, 3, 6, 9]),
}
A = ['F', 'Dm7', 'Gm7', 'C7', 'F', 'Am7 D7', 'Gm7 C7', 'F']
B = ['Bb', 'Am7', 'Gm7', 'F', 'Bb', 'Bdim', 'F D7', 'Gm7 C7']
FORM = A + A + B + A

# (拍, 音の高さ, 長さ)。前半は「どこだっけ？」と語尾が上がる 4 音を繰り返す
TUNE_A = [
    [(0, 69, .5), (.5, 72, .5), (1, 74, .5), (1.5, 72, 1.1)],
    [(0, 69, .5), (.5, 72, .5), (1, 74, .5), (1.5, 77, 1.3)],
    [(0, 74, .5), (.5, 70, .5), (1, 67, .5), (1.5, 70, 1), (3, 72, .5)],
    [(0, 70, .5), (.5, 67, .5), (1, 64, 1.6)],
    [(0, 69, .5), (.5, 72, .5), (1, 74, .5), (1.5, 72, 1.1)],
    [(0, 69, .5), (.5, 72, .5), (1, 76, .8), (2, 74, .5), (2.5, 72, .5), (3, 69, .7)],
    [(0, 70, .5), (.5, 74, .5), (1, 74, .5), (1.5, 70, .5), (2, 67, .5), (2.5, 64, .5), (3, 67, .6)],
    [(0, 65, 1.6)],
]
TUNE_B = [
    [(0, 74, 1.4), (1.5, 77, .5), (2, 81, 1.6)],
    [(0, 79, .9), (1, 76, .5), (1.5, 72, 1.7)],
    [(0, 70, .9), (1, 74, .5), (1.5, 77, 1.7)],
    [(0, 77, .5), (.5, 74, .5), (1, 72, 2.2)],
    [(0, 74, 1.4), (1.5, 77, .5), (2, 81, .9), (3, 82, .8)],
    [(0, 80, .9), (1, 77, .5), (1.5, 74, 1.7)],
    [(0, 72, .5), (.5, 77, .5), (1, 81, .9), (2, 78, .5), (2.5, 74, .5), (3, 72, .7)],
    [(0, 70, .9), (1, 74, .5), (1.5, 70, .5), (2, 67, 1.6)],
]


def chord(bar, beat):
    names = FORM[bar].split()
    root, shape = CHORDS[names[-1] if beat >= 2 else names[0]]
    return root, shape


def voicing(bar, beat, low):
    root, shape = chord(bar, beat)
    return sorted(low + (root + i - low) % 12 for i in shape)


def swing(beat):
    whole, part = divmod(beat, 1)
    return whole + (.58 if abs(part - .5) < .01 else part)


class Part:
    def __init__(self, program, level, pan, bank=0):
        self.program, self.level, self.pan, self.bank, self.events = program, level, pan, bank, []

    def note(self, bar, beat, key, velocity, beats):
        start = int((bar * 4 + swing(beat)) * BEAT + max(0, rng.normal(4, 3)) * SR / 1000)
        loud = int(np.clip(velocity + rng.normal(0, 4), 1, 127))
        self.events += [(start, 1, key, loud), (start + int(beats * BEAT), 0, key, 0)]

    def render(self):
        synth = tinysoundfont.Synth(samplerate=SR, gain=0)
        synth.program_select(0, synth.sfload(SOUNDFONT), self.bank, self.program)
        blocks, now = [], 0
        for at, on, key, velocity in sorted(self.events) + [(LENGTH, 0, 0, 0)]:
            at = min(at, LENGTH)
            if at > now:
                blocks.append(np.frombuffer(bytes(synth.generate(at - now)), np.float32).reshape(-1, 2).copy())
                now = at
            synth.noteon(0, key, velocity) if on else synth.noteoff(0, key)
        sound = np.concatenate(blocks)
        frames = np.sqrt((sound[:len(sound) // 2048 * 2048].reshape(-1, 4096) ** 2).mean(axis=1))
        playing = frames[frames > frames.max() * .1]
        gain = 10 ** (self.level / 20) / np.sqrt((playing ** 2).mean())
        return sound * gain * np.array([min(1, 1 - self.pan), min(1, 1 + self.pan)])


guitar = Part(24, -26, -.35)
bass = Part(32, -25, 0)
pizzicato = Part(45, -18, .3)
clarinet = Part(71, -20, .1)
ocarina = Part(79, -20, -.1)
marimba = Part(12, -26, .35)
bells = Part(9, -29, .45)
percussion = Part(0, -34, -.2, bank=128)
parts = [guitar, bass, pizzicato, clarinet, ocarina, marimba, bells, percussion]

for bar in range(BARS):
    section, step = divmod(bar, 8)
    closing = bar == BARS - 1
    for beat in ((0,) if closing else (0, 2)):
        root, _ = chord(bar, beat)
        low = 36 + (root - 40) % 12 + 4
        bass.note(bar, beat, low, 82 if beat == 0 else 68, 2.5 if closing else 1.3)
    if closing:
        for i, key in enumerate(voicing(bar, 0, 53)): guitar.note(bar, i * .25, key, 62, 3)
    else:
        for i, beat in enumerate((.5, 1, 1.5, 2.5, 3, 3.5)):
            notes = voicing(bar, beat, 53)
            guitar.note(bar, beat, notes[(1, 2, 0, 1, 2, 0)[i]], 60 if beat % 1 else 52, .9)

    tune = (TUNE_B if section == 2 else TUNE_A)[step]
    lead = [pizzicato, clarinet, ocarina, pizzicato][section]
    for beat, key, beats in tune:
        lead.note(bar, beat, key, 84 if beat == 0 else 74, beats * .95)
        if section == 1 and step % 4 == 1: bells.note(bar, beat, key + 12, 58, 1)
        if section == 3 and step >= 4: marimba.note(bar, beat, key - 12, 62, .5)

    if step == 7 and not closing:
        for beat, key in ((2, 84), (2.5, 81), (3, 77)): bells.note(bar, beat, key, 62, 1)
    if section == 2:
        for beat in (1, 3): marimba.note(bar, beat, voicing(bar, beat, 60)[1], 58, .4)
    if section in (1, 2) and not (step == 7 and section == 2):
        for beat in (0, .5, 1, 1.5, 2, 2.5, 3, 3.5): percussion.note(bar, beat, 82, 58 if beat % 1 else 40, .2)
    if section in (0, 1) and step % 2: percussion.note(bar, 3, 76, 56, .2); percussion.note(bar, 3.5, 77, 48, .2)

mix = sum(part.render() for part in parts).astype(np.float32)
room = Pedalboard([HighpassFilter(60), LowpassFilter(9500), Reverb(room_size=.35, damping=.6, wet_level=.14, dry_level=.86)])
mix = room(mix.T, SR).T
# 曲の切れ目で音が途切れて聞こえないよう、最後は無音まで下げてから繰り返す。
fade = int(1.8 * BEAT)
mix[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 2
mix *= 10 ** ((LOUDNESS - pyloudnorm.Meter(SR).integrated_loudness(mix)) / 20)

OUT.parent.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as folder:
    wav = pathlib.Path(folder) / 'bgm.wav'
    sf.write(wav, mix, SR, subtype='PCM_24')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '96k', '-map_metadata', '-1', OUT], check=True)
print(f'{len(mix) / SR:.1f} 秒 最大 {20 * np.log10(np.abs(mix).max()):.1f} dBFS {OUT.stat().st_size // 1024} KB')
