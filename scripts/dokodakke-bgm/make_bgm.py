"""「どこだっけ？」の BGM を演奏して mp3 に書き出す。

python make_bgm.py <出力 mp3> <MuseScore_General.sf3>
必要なものは ../bgm_band.py にある。
"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from bgm_band import Band

BARS = 32
band = Band(sys.argv[2], bpm=104, bars=BARS, seed=7)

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


guitar = band.part(24, -26, -.35)
bass = band.part(32, -25, 0)
pizzicato = band.part(45, -18, .3)
clarinet = band.part(71, -20, .1)
ocarina = band.part(79, -20, -.1)
marimba = band.part(12, -26, .35)
bells = band.part(9, -29, .45)
percussion = band.part(0, -34, -.2, bank=128)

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

band.save(sys.argv[1])
