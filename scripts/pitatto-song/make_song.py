"""「ピタッ！」の曲を演奏・ミックスし、伴奏の層・叩いた音・譜面を書き出す。

python make_song.py <出力先> <MuseScore_General.sf3>
必要なもの: numpy scipy pedalboard soundfile tinysoundfont、ffmpeg、localhost:50021 の VOICEVOX
書き出した mp3 5 つと song.json を public/games/pitatto/ に置く。
"""
import hashlib, io, json, multiprocessing as mp, pathlib, subprocess, sys, urllib.parse, urllib.request
import numpy as np, soundfile as sf, tinysoundfont
from pedalboard import Pedalboard, Compressor, Reverb, HighpassFilter, LowpassFilter, LowShelfFilter, HighShelfFilter, PeakFilter, Limiter, Distortion, Delay
from scipy.signal import resample_poly

SR, BPM = 44100, 126
BEAT = SR * 60 // BPM
BARS = 64
SOUNDFONT = sys.argv[2]
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
N = BARS * 4 * BEAT
rng = np.random.default_rng(4)

# ---- リズムの型(2 小節 = 8 拍の中の位置) ----
PAT = {
    'clap': [1, 3, 5, 7],
    'tatan': [1, 3, 3.5, 5, 7, 7.5],
    'stab': [0, 1.5, 3, 4, 5.5, 7],
    'hook': [0, .5, 1.5, 2.5, 3, 4, 4.5, 5.5, 7],
    'ura': [.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5],
}
# (始まりの小節, 長さ, 型, 聞く小節数)。型が None の区間は自由に叩く
SECTIONS = [
    dict(bar=1, bars=8, pat='clap', listen=2, name='てびょうし'),
    dict(bar=9, bars=8, pat='tatan', listen=2, name='タン・タタン'),
    dict(bar=17, bars=8, pat='stab', listen=2, name='パー・パー・パ'),
    dict(bar=25, bars=2, pat=None, listen=0, name='じゆうに！'),
    dict(bar=27, bars=8, pat='hook', listen=2, name='サビ'),
    dict(bar=35, bars=8, pat='ura', listen=2, name='ウラ'),
    dict(bar=43, bars=2, pat=None, listen=0, name='じゆうに！'),
    dict(bar=45, bars=8, pat='hook', listen=2, name='サビ'),
    dict(bar=53, bars=8, pat='hook', listen=0, name='大サビ'),
    dict(bar=61, bars=3, pat='end', listen=0, name='おわり'),
]

# ---- 和音 ----
Q = {'m7': [0, 3, 7, 10], '9': [0, 4, 10, 14], 'maj7': [0, 4, 7, 11], '7': [0, 4, 7, 10], 'm': [0, 3, 7, 12], 'maj': [0, 4, 7, 12], 'sus': [0, 5, 7, 10]}
R = dict(C=0, Db=1, D=2, Eb=3, E=4, F=5, Gb=6, G=7, Ab=8, A=9, Bb=10, B=11)
VAMP = [('D', 'm7'), ('G', '9')]
CHORUS = [('Bb', 'maj7'), ('C', '7'), ('A', 'm7'), ('D', 'm7'), ('G', 'm7'), ('C', '7'), ('F', 'maj7'), ('F', '7')]
BREAK = [('Bb', 'maj7'), ('A', 'm7'), ('G', 'm7'), ('C', 'sus'), ('Bb', 'maj7'), ('A', '7'), ('D', 'm7'), ('C', '7')]
STAB = [('D', 'm7'), ('G', '9'), ('D', 'm7'), ('G', '9'), ('Bb', 'maj7'), ('C', '7'), ('D', 'm7'), ('A', '7')]
HOOK = [74, 74, 72, 69, 72, 72, 72, 70, 67,
        72, 72, 69, 67, 69, 69, 69, 72, 74,
        74, 74, 72, 70, 74, 76, 76, 74, 72,
        77, 77, 76, 72, 69, 72, 72, 74, 77]


def chord_at(bar):
    if bar < 1: return VAMP[0]
    if bar < 17: return VAMP[(bar - 1) % 2]
    if bar < 25: return STAB[bar - 17]
    if bar < 27: return [('G', 'm7'), ('C', '7')][bar - 25]
    if bar < 35: return CHORUS[bar - 27]
    if bar < 43: return BREAK[bar - 35]
    if bar < 45: return [('G', 'm7'), ('C', '7')][bar - 43]
    if bar < 53: return CHORUS[bar - 45] if bar != 52 else ('D', '7')
    if bar < 61: r, q = CHORUS[bar - 53]; return list(R)[(R[r] + 2) % 12], q
    return ('G', 'maj')


def voicing(bar, low=57):
    r, q = chord_at(bar)
    notes = sorted({low + (R[r] + i - low) % 12 for i in Q[q]})
    return notes


def bass_root(bar):
    return 28 + (R[chord_at(bar)[0]] - 28) % 12


# ---- 演奏(楽器ごとに 1 本ずつ鳴らす) ----
class Track:
    def __init__(self, prog, bank=0, gain=1.0, pan=0.0, fx=None, human=0.0):
        self.ev, self.prog, self.bank, self.gain, self.pan, self.fx, self.human = [], prog, bank, gain, pan, fx, human

    def note(self, beat, key, vel=100, dur=.4):
        off = rng.normal(0, self.human) * SR / 1000 if self.human else 0
        s = max(0, int(round(beat * BEAT + off)))
        v = int(np.clip(vel + (rng.normal(0, 4) if self.human else 0), 1, 127))
        self.ev += [(s, 1, key, v), (s + max(200, int(dur * BEAT)), 0, key, 0)]
        return self

    def key(self, length):
        return pathlib.Path('cache') / (hashlib.sha1(repr((self.ev, self.prog, self.bank, self.gain, self.pan, str(self.fx) + ''.join(str(p) for p in self.fx or []), length)).encode()).hexdigest() + '.npy')

    def render(self, length=N):
        f = self.key(length)
        if f.exists(): return np.load(f)
        a = self.play(length).astype(np.float32); f.parent.mkdir(exist_ok=True); np.save(f, a)
        return a

    def play(self, length):
        s = tinysoundfont.Synth(samplerate=SR, gain=0)
        f = s.sfload(SOUNDFONT)
        s.program_select(0, f, self.bank, self.prog)
        out, pos = [], 0
        for t, on, key, vel in sorted(self.ev, key=lambda e: (e[0], e[1])):
            t = min(t, length)
            if t > pos:
                out.append(np.frombuffer(bytes(s.generate(t - pos)), np.float32).reshape(-1, 2)); pos = t
            s.noteon(0, key, vel) if on else s.noteoff(0, key)
        if pos < length: out.append(np.frombuffer(bytes(s.generate(length - pos)), np.float32).reshape(-1, 2))
        a = np.concatenate(out).copy()
        if self.fx: a = self.fx(a.T, SR, reset=True).T[:length]
        l, r = np.cos((self.pan + 1) * np.pi / 4) * 1.414, np.sin((self.pan + 1) * np.pi / 4) * 1.414
        return a * np.array([l, r]) * self.gain


def swing(b):  # 16 分の裏だけ少し後ろへ
    return b + (.035 if round(b * 4) % 2 else 0)


DR, ROOM = 128, Reverb(room_size=.28, damping=.6, wet_level=.10, dry_level=.95, width=1)
kick = Track(25, DR, 1.05, fx=Pedalboard([LowShelfFilter(70, 3), PeakFilter(3200, 5, 1), Compressor(-12, 3, 4, 90)]))
kick2 = Track(16, DR, .55, fx=Pedalboard([HighpassFilter(90), PeakFilter(3500, 5, 1)]))
snare = Track(16, DR, .62, fx=Pedalboard([PeakFilter(200, 2, 1), HighShelfFilter(6000, 3), ROOM]))
clapT = Track(25, DR, .95, fx=Pedalboard([HighpassFilter(400), HighShelfFilter(5000, 3), ROOM]))
clapB = Track(0, DR, .75, fx=Pedalboard([HighpassFilter(300), ROOM]))
hat = Track(0, DR, .50, .25, Pedalboard([HighpassFilter(5000), HighShelfFilter(9000, 5)]), 2)
ohat = Track(0, DR, .42, .2, Pedalboard([HighpassFilter(4500), HighShelfFilter(9000, 4)]))
crash = Track(0, DR, .50, -.2, Pedalboard([HighpassFilter(500)]))
perc = Track(0, DR, .45, -.5, Pedalboard([HighpassFilter(250), ROOM]), 3)
shaker = Track(0, DR, .55, -.35, Pedalboard([HighpassFilter(4000)]), 3)
toms = Track(16, DR, .62, 0, Pedalboard([ROOM]))
stick = Track(0, DR, .85)
bass = Track(36, 0, .95, 0, Pedalboard([HighpassFilter(32), LowShelfFilter(100, 3), PeakFilter(900, 3, 1), Compressor(-16, 4, 5, 80)]), 1)
sub = Track(38, 0, .32, 0, Pedalboard([LowpassFilter(170), HighpassFilter(30)]))
gtr = Track(28, 0, .62, -.55, Pedalboard([HighpassFilter(250), PeakFilter(2600, 4, 1), Compressor(-18, 4, 3, 60), ROOM]), 2)
gtr2 = Track(27, 0, .52, .55, Pedalboard([HighpassFilter(300), PeakFilter(3000, 3, 1), Compressor(-18, 4, 3, 60), ROOM]), 3)
ep = Track(4, 0, .55, .1, Pedalboard([HighpassFilter(180), ROOM]), 3)
clav = Track(7, 0, .42, .45, Pedalboard([HighpassFilter(300), PeakFilter(1800, 3, 1), ROOM]), 2)
strings = Track(48, 0, .80, -.1, Pedalboard([HighpassFilter(300), HighShelfFilter(5000, 3), Reverb(room_size=.6, wet_level=.22, dry_level=.85)]))
brassC = Track(61, 0, .55, .3, Pedalboard([HighpassFilter(220), HighShelfFilter(4000, 3), Compressor(-18, 3, 5, 80), ROOM]), 2)
choir = Track(52, 0, .55, 0, Pedalboard([HighpassFilter(300), Reverb(room_size=.6, wet_level=.25, dry_level=.8)]))
bells = Track(9, 0, .30, .4, Pedalboard([ROOM, Delay(60 / BPM * .75, .25, .22)]))
lead = Track(61, 0, .85, 0, Pedalboard([HighpassFilter(200), HighShelfFilter(4000, 4), Compressor(-16, 3, 4, 80), ROOM]))
lead2 = Track(56, 0, .62, 0, Pedalboard([HighpassFilter(250), HighShelfFilter(4000, 3), ROOM]))
lead3 = Track(65, 0, .45, 0, Pedalboard([HighpassFilter(200), ROOM]))
agogo = Track(0, DR, .60, .1, Pedalboard([ROOM]))
uragtr = Track(27, 0, .85, 0, Pedalboard([HighpassFilter(280), PeakFilter(2500, 4, 1), Compressor(-18, 4, 2, 50), ROOM]))


def region(bar):
    return next((s for s in SECTIONS if s['bar'] <= bar < s['bar'] + s['bars']), None)


CH = lambda b: 27 <= b < 35 or 45 <= b < 61
for i in range(4): stick.note(i, 37, 120); stick.note(i, 42, 90)
for bar in range(1, 61):
    b0, free, soft = bar * 4, bar in (25, 26, 43, 44), 35 <= bar < 39
    last = region(bar)['bar'] + region(bar)['bars'] - 1 == bar
    sec = region(bar); listening = bar - sec['bar'] < sec['listen']
    # ドラム
    for q in range(4):
        if bar in (26, 44) and q >= 2: continue
        if soft and q % 2: continue
        kick.note(b0 + q, 36, 118 if q % 2 == 0 else 108); kick2.note(b0 + q, 36, 105)
    if CH(bar) and not last: kick.note(b0 + 3.5, 36, 84)
    if 17 <= bar < 25 or CH(bar) or 39 <= bar < 43:
        for q in (1, 3):
            if listening: snare.note(b0 + q, 37, 80); continue
            if q == 3 and (last or bar - sec['bar'] == sec['listen'] - 1): continue
            snare.note(b0 + q, 38, 100); clapT.note(b0 + q, 39, 60 if bar < 45 else 80)
    if bar >= 3 and not (bar in (26, 44)):
        for s in range(16):
            if bar < 9 and s % 2: continue
            hat.note(swing(b0 + s / 4), 42, (92 if s % 4 == 2 else 66 if s % 4 == 0 else 42) - (15 if soft else 0), .1)
    if CH(bar) or 21 <= bar < 25:
        for q in range(4): ohat.note(b0 + q + .5, 46, 88, .3)
    if free:
        n = 4 if bar in (25, 43) else 2
        for q in range(n): snare.note(b0 + q, 37 if bar in (25, 43) else 38, 80 + 8 * q)
        if bar in (26, 44): toms.note(b0, 50, 100); toms.note(b0 + .5, 48, 105); toms.note(b0 + 1, 45, 112); toms.note(b0 + 1.5, 41, 120)
    elif last and bar < 60:
        pass
    # ベース
    r = bass_root(bar)
    if CH(bar):
        for q in range(4):
            bass.note(b0 + q, r, 112, .42); bass.note(b0 + q + .5, r + 12, 104, .3)
        nxt = bass_root(bar + 1)
        bass.note(swing(b0 + 3.75), nxt + (-1 if nxt > r else 1), 92, .2)
    elif not (bar in (26, 44)):
        line = [(0, 0, 116, .6), (.75, 0, 84, .2), (1.5, 12, 112, .3), (2, 0, 98, .3), (2.75, 10, 92, .2), (3, 12, 108, .3), (3.5, 7, 96, .3)]
        if bar < 3: line = [(0, 0, 112, .8), (2, 0, 104, .6)]
        elif bar < 5: line = [(0, 0, 114, .6), (1.5, 12, 108, .3), (2, 0, 100, .4), (3.5, 7, 92, .3)]
        elif soft: line = [(0, 0, 106, 1.6), (2.5, 7, 88, .4), (3, 12, 92, .6)]
        for p, iv, v, d in line: bass.note(swing(b0 + p), r + iv, v, d)
    if CH(bar) or 17 <= bar < 25:
        for q in range(4): sub.note(b0 + q, r + (12 if r < 31 else 0), 100, .7)
    # ギターと鍵盤(土台)
    v = voicing(bar)
    if 5 <= bar < 25 or CH(bar) or 39 <= bar < 43:
        for p, vel in [(.5, 84), (.75, 58), (1.5, 88), (2.25, 60), (2.5, 84), (3.5, 86), (3.75, 60)]:
            if 39 <= bar < 43 and p % 1 == .5: continue
            for k in v[-3:]: gtr.note(swing(b0 + p), k + 12, vel, .12)
    # 層 1: 鍵盤とシェイカー
    for s in range(16): shaker.note(swing(b0 + s / 4), 70, 96 if s % 4 == 2 else 62, .1)
    for p, d in ([(0, 1.3), (1.5, .4), (2.5, 1.2)] if not soft else [(0, 3.6)]):
        for k in voicing(bar, 55): ep.note(b0 + p, k, 82, d)
    for p in (.75, 1.25, 2.75, 3.25): clav.note(swing(b0 + p), v[int(p * 4) % len(v)] + 12, 84, .14)
    # 層 2: 弦・ブラスの合いの手・コンガ
    top = voicing(bar, 67)
    for k in (top[0], top[2 % len(top)], top[-1]): strings.note(b0, k + (0 if not CH(bar) else 0), 88 if CH(bar) else 66, 3.9)
    for p, k, vel in [(0, 64, 78), (.75, 63, 90), (1.5, 63, 84), (1.75, 64, 70), (2.5, 62, 88), (3, 64, 76), (3.25, 63, 82), (3.75, 63, 88)]: perc.note(swing(b0 + p), k, vel, .2)
    if CH(bar) and bar % 2 == 0:
        for p in (3.5, 3.75):
            for k in voicing(bar, 60)[:3]: brassC.note(swing(b0 + p), k, 100, .16)
    elif 9 <= bar < 25 and bar % 4 == 0:
        for p in (2, 2.5):
            for k in voicing(bar, 60)[:3]: brassC.note(b0 + p, k, 92, .2)
    # 層 3: 合唱・鐘・もう 1 本のギター
    if not soft:
        for k in top[:3]: choir.note(b0, k, 86, 3.8)
    for s in range(8): bells.note(b0 + s / 2, top[(s * 3) % len(top)] + 12, 62 if s % 2 else 78, .3)
    for p in (0, .75, 1.5, 2, 2.75, 3.5): gtr2.note(swing(b0 + p), v[int(p * 4) % len(v)] + 12, 84, .18)
for b in (1, 9, 17, 27, 35, 45, 53, 61): crash.note(b * 4, 49, 112 if b not in (1, 35) else 80, 3)
for b in (45, 53, 61): crash.note(b * 4, 57, 108, 3)
for t, k, v, d in [(kick, 36, 122, .5), (kick2, 36, 118, .5), (snare, 38, 118, .5), (bass, 31, 118, 3)]: t.note(244, k, v, d)
for k in voicing(61, 55): ep.note(244, k, 100, 5); gtr.note(244, k + 12, 96, 2)
for k in voicing(61, 67): strings.note(244, k, 100, 6); choir.note(244, k, 100, 6)
for i, k in enumerate([79, 83, 86, 91, 95, 98]): bells.note(244 + i * .25, k, 90, 1)


# ---- 遊ぶ人が鳴らす楽器。手本も同じ音を使う ----
def one_shot(parts, dur=1.4, gain=1.0):
    n = int(dur * SR); mix = np.zeros((n, 2))
    for tr, notes in parts:
        t = Track(tr.prog, tr.bank, tr.gain, 0, tr.fx)
        for k, v, d in notes: t.note(0, k, v, d)
        mix += t.render(n)
    fade = np.ones(n); fade[-2000:] = np.linspace(1, 0, 2000)
    m = np.abs(mix).max(1); on = max(0, int(np.argmax(m > m.max() * .08)) - 20)
    mix = np.concatenate([mix[on:], np.zeros((on, 2))]) * fade[:, None]
    return mix / np.abs(mix).max() * gain


shots, chart = {}, []
shots['clap'] = one_shot([(clapT, [(39, 120, .3)]), (clapB, [(39, 110, .3)]), (snare, [(38, 88, .3)])], .6, .80)
shots['ghost'] = one_shot([(agogo, [(37, 96, .1)]), (hat, [(42, 90, .1)])], .25, .34)
shots['snare'] = one_shot([(snare, [(38, 122, .3)]), (toms, [(45, 90, .3)])], .6, .72)
shots['miss'] = one_shot([(perc, [(65, 60, .1)])], .25, .22)


def stab_shot(bar):
    ks = tuple(voicing(bar, 60)); name = 'stab_' + '_'.join(map(str, ks))
    if name not in shots:
        shots[name] = one_shot([(lead, [(k, 118, .55) for k in ks] + [(ks[0] - 12, 112, .55)]), (snare, [(38, 60, .2)]), (kick2, [(36, 100, .2)])], 1.0, .78)
    return name


def ura_shot(bar):
    ks = tuple(voicing(bar, 64)[-3:]); name = 'ura_' + '_'.join(map(str, ks))
    if name not in shots:
        shots[name] = one_shot([(uragtr, [(k, 118, .16) for k in ks]), (agogo, [(67, 100, .2)]), (clapT, [(39, 60, .2)])], .6, .74)
    return name


def hook_shot(k, long):
    name = f"hook_{k}{'l' if long else ''}"
    if name not in shots:
        d = 1.5 if long else .5
        shots[name] = one_shot([(lead, [(k, 118, d)]), (lead2, [(k, 116, d)]), (lead3, [(k, 110, d), (k - 12, 90, d)]), (kick2, [(36, 90, .2)]), (clapT, [(39, 46, .2)])], 1.3 if long else .8, .80)
    return name


demo = np.zeros((N, 2))
for s in SECTIONS:
    if s['pat'] == 'end':
        ks = voicing(61, 60)
        shots['end'] = one_shot([(lead, [(k, 124, 4) for k in ks + [ks[0] + 12]]), (clapT, [(39, 120, .3)]), (crash, [(49, 120, 3)]), (toms, [(41, 120, 1)])], 3.6, .92)
        chart.append(dict(beat=244, shot='end', role='you', pat='end')); continue
    if s['pat'] is None: continue
    for rep in range(s['bars'] // 2):
        b0 = s['bar'] + rep * 2; role = 'listen' if rep * 2 < s['listen'] else 'you'
        for i, p in enumerate(PAT[s['pat']]):
            bar = b0 + int(p // 4); beat = b0 * 4 + p
            if s['pat'] in ('clap', 'tatan'): shot = 'clap'
            elif s['pat'] == 'stab': shot = stab_shot(bar)
            elif s['pat'] == 'ura': shot = ura_shot(bar)
            else: shot = hook_shot(HOOK[(rep % 4) * 9 + i] + (2 if s['bar'] == 53 else 0), i in (4, 8))
            chart.append(dict(beat=beat, shot=shot, role=role, pat=s['pat']))
            if role == 'listen':
                a, t = shots[shot], int(beat * BEAT); e = min(N, t + len(a)); demo[t:e] += a[:e - t] * .85

# ---- 掛け声 ----
VOX = 'http://localhost:50021'


def say(text, speaker, speed=1.0, pitch=0.0, into=1.3):
    q = json.load(urllib.request.urlopen(urllib.request.Request(f'{VOX}/audio_query?speaker={speaker}&text={urllib.parse.quote(text)}', method='POST')))
    q.update(speedScale=speed, pitchScale=pitch, intonationScale=into, prePhonemeLength=0, postPhonemeLength=.05, outputSamplingRate=48000, outputStereo=False)
    raw = urllib.request.urlopen(urllib.request.Request(f'{VOX}/synthesis?speaker={speaker}', json.dumps(q).encode(), {'Content-Type': 'application/json'})).read()
    a, r = sf.read(io.BytesIO(raw)); a = resample_poly(a, SR, r)
    on = int(np.argmax(np.abs(a) > np.abs(a).max() * .06)); a = a[on:]
    st = np.stack([a, a]).astype(np.float32)
    st = Pedalboard([HighpassFilter(160), PeakFilter(3000, 4, 1), Compressor(-20, 4, 3, 80), ROOM])(st, SR).T
    return st / np.abs(st).max()


def fit(text, speaker, beats, **k):
    speed = 1.0
    for _ in range(8):
        a = say(text, speaker, speed, **k); sec = np.count_nonzero(np.abs(a[:, 0]) > .03) and (len(a) - np.argmax(np.abs(a[::-1, 0]) > .03)) / SR
        if sec <= beats * 60 / BPM: return a
        speed *= max(1.08, sec / (beats * 60 / BPM))
    return a


vox = np.zeros((N, 2))
cues = []


def put(beat, a, g, text, who):
    t = int(beat * BEAT); e = min(N, t + len(a)); vox[t:e] += a[:e - t] * g; cues.append(dict(beat=beat, text=text, who=who))


ZUN, MET = 3, 2
kiite, seno = fit('きいて！', ZUN, 1.6), fit('せーの！', ZUN, 1.7)
hey = sum(np.pad(say('ヘイ！', s, 1.25, p)[:9000], ((0, max(0, 9000 - 0)), (0, 0)))[:9000] for s, p in ((ZUN, 0), (MET, 0), (ZUN, .06), (MET, -.05))) / 2.2
for s in SECTIONS:
    b = s['bar'] * 4
    if s['listen']:
        put(b - 2, kiite, .62, 'きいて！', 'z')
        put(b + s['listen'] * 4 - 2, seno, .72, 'せーの！', 'z')
put(25 * 4, fit('じゆうに たたけー！', ZUN, 3.2), .74, 'じゆうに たたけー！', 'z')
put(43 * 4, fit('じゆうに たたけー！', ZUN, 3.2), .80, 'じゆうに たたけー！', 'z')
put(53 * 4 - 2, fit('もういっかい！', MET, 1.8), .66, 'もういっかい！', 'm')
heys = np.zeros((N, 2))
for bar in range(1, 61):
    if CH(bar) and bar % 2 == 0:
        t = int((bar * 4 + 2) * BEAT); heys[t:t + 9000] += hey * .5

# ---- ミックス ----
ALL = [kick, kick2, snare, clapT, clapB, hat, ohat, crash, toms, stick, bass, sub, gtr, shaker, ep, clav, strings, brassC, perc, choir, bells, gtr2]
todo = [t for t in ALL if not t.key(N).exists()]


def job(i): todo[i].render(); return i


if todo:
    with mp.get_context('fork').Pool(5) as pool: pool.map(job, range(len(todo)), 1)
R_ = lambda *ts: sum(t.render() for t in ts)


def presence(a, hold=.12):
    m = np.abs(a).max(1); n = SR // 100
    e = m[:len(m) // n * n].reshape(-1, n).max(1); k = int(hold * 100)
    e = np.array([e[max(0, i - k):i + 3].max() for i in range(len(e))]) > .05
    e = np.convolve(e.astype(float), np.ones(5) / 5, 'same')
    return np.interp(np.arange(len(m)), np.arange(len(e)) * n, e)[:, None]
drums = R_(kick, kick2, snare, clapT, clapB, hat, ohat, crash, toms, stick)
low = R_(bass, sub)
env = np.ones(N)
for t, on, *_ in kick.ev:
    if on:
        n = int(.17 * SR); e = min(N, t + n); env[t:e] = np.minimum(env[t:e], (.55 + .45 * (np.arange(n) / n) ** .6)[:e - t])
duck = env[:, None]
front = np.maximum(presence(demo), presence(vox))
for c in chart:  # 遊ぶ人が叩く拍も、伴奏の和音を少し空ける
    if c['role'] == 'you':
        t = int(c['beat'] * BEAT); w = slice(max(0, t - 200), t + int(.13 * SR)); front[w] = np.maximum(front[w], .55)
soft = 10 ** (-10 * front / 20); softD = 10 ** (-6 * front / 20)
bedB = drums * .70 * softD + low * duck * .90 + R_(gtr) * duck * .62 * soft
l1 = R_(shaker, ep, clav) * duck * .55 * soft
l2 = R_(strings, brassC, perc) * duck * .58 * soft
l3 = ((R_(choir, bells, gtr2) * duck) * .52 + heys * .8) * soft
bed = bedB + l1 + l2 + l3
g = .125 / np.sqrt(np.mean(bed[27 * 4 * BEAT:35 * 4 * BEAT] ** 2))
glue = lambda a, th: Pedalboard([Compressor(th, 2, 12, 120), Limiter(-3.0, 60)])((a * g).T.astype(np.float32), SR).T
demoG, voxG, playG = .74, .92, .74
stems = dict(base=glue(bedB, -16) + demo * demoG + vox * voxG, l1=glue(l1, -20), l2=glue(l2, -20), l3=glue(l3, -20))
total = sum(stems.values())
print('peak full', round(float(np.abs(total).max()), 2))
scale = min(1, .80 / np.abs(stems['base']).max())
for k in stems: stems[k] = stems[k] * scale

# ---- 書き出し。先頭のクリックで、再生側が圧縮形式ごとの前置き無音を測る ----
PRE = SR // 2
click = np.zeros((PRE, 2)); click[4410:4414] = .9


def save(name, a, rate='160k'):
    w = OUT / f'{name}.wav'; sf.write(w, np.concatenate([click, a]).astype(np.float32), SR, subtype='FLOAT')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', w, '-c:a', 'libmp3lame', '-b:a', rate, OUT / f'{name}.mp3'], check=True)


for k, a in stems.items(): save(k, a, '128k' if k == 'base' else '80k')
gap, pos, idx, buf = SR // 20, 0, {}, []
for k, a in shots.items():
    idx[k] = [round(pos / SR, 5), round(len(a) / SR, 5)]; buf += [a, np.zeros((gap, 2))]; pos += len(a) + gap
save('shots', np.concatenate(buf), '128k')
json.dump(dict(playGain=playG, bpm=BPM, bars=BARS, preRoll=PRE / SR, click=.1, sections=SECTIONS, patterns=PAT, notes=chart, voices=cues, shots=idx), open(OUT / 'song.json', 'w'), ensure_ascii=False, indent=1)

# 聴き比べ用: 全部叩いた場合と、叩かなかった場合
play = np.zeros((N, 2))
for c in chart:
    if c['role'] == 'you':
        a, t = shots[c['shot']], int(c['beat'] * BEAT); e = min(N, t + len(a)); play[t:e] += a[:e - t] * playG
tail = lambda a: Limiter(-1.0, 60)(a.T.astype(np.float32), SR).T
sf.write(OUT / 'mix-played.wav', tail(sum(stems.values()) + play), SR); sf.write(OUT / 'mix-silent.wav', tail(sum(stems.values())), SR)
np.savez_compressed(OUT / 'parts.npz', base=stems['base'].mean(1).astype(np.float32), l=(stems['l1'] + stems['l2'] + stems['l3']).mean(1).astype(np.float32), demo=(demo * demoG * scale).mean(1).astype(np.float32), play=play.mean(1).astype(np.float32), vox=(vox * voxG * scale).mean(1).astype(np.float32))
print(len(shots), 'shots;', sum(c['role'] == 'you' for c in chart), 'targets;', N / SR, 'sec')
for f in sorted(OUT.glob('*.mp3')): print(f.name, f.stat().st_size // 1024, 'KB')
