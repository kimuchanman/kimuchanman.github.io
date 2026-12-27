"""「うそドボン！」の BGM を演奏して mp3 に書き出す。

python make_bgm.py <出力 mp3> <MuseScore_General.sf3>
必要なものは ../bgm_band.py にある。
"""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from bgm_band import Band

BARS = 32
band = Band(sys.argv[2], bpm=112, bars=BARS, seed=11)

CHORDS = {
    'Dm': (2, [0, 3, 7]), 'Gm6': (7, [0, 3, 7, 9]), 'A7': (9, [0, 4, 7, 10]), 'Bb7': (10, [0, 4, 7, 10]),
    'F': (5, [0, 4, 7]), 'C7': (0, [0, 4, 7, 10]), 'Gm7': (7, [0, 3, 7, 10]), 'E7': (4, [0, 4, 7, 10]),
}
A = ['Dm', 'A7', 'Dm', 'Gm6', 'Dm', 'Bb7', 'A7', 'Dm']
B = ['F', 'C7', 'F', 'A7', 'Gm7', 'Dm', 'E7', 'A7']
FORM = A + A + B + A

# (拍, 音の高さ, 長さ)。忍び足で上がり、区切りの低い 1 音で「ドボン」と落ちる
SNEAK = [(0, 62, .4), (.5, 65, .4), (1, 69, .4), (1.5, 68, .4), (2, 69, .9)]
TUNE_A = [
    SNEAK,
    [(0, 67, .4), (.5, 64, .4), (1, 61, 1.1), (3, 64, .4)],
    [(0, 62, .4), (.5, 65, .4), (1, 69, .4), (1.5, 74, 1.2)],
    [(0, 70, .4), (.5, 67, .4), (1, 64, .4), (1.5, 67, .4), (2, 62, .9)],
    SNEAK,
    [(0, 68, .4), (.5, 65, .4), (1, 62, .4), (1.5, 65, .4), (2, 70, .9)],
    [(0, 69, .4), (.5, 67, .4), (1, 64, .4), (1.5, 61, .4), (2, 64, .4), (2.5, 67, .4), (3, 61, .5)],
    [(0, 62, .5)],
]
TUNE_B = [
    [(0, 72, 1.4), (1.5, 69, .5), (2, 77, 1.6)],
    [(0, 76, .9), (1, 74, .5), (1.5, 70, 1.6)],
    [(0, 69, .9), (1, 72, .5), (1.5, 77, 1.6)],
    [(0, 76, .5), (.5, 73, .5), (1, 69, 2)],
    [(0, 70, .9), (1, 74, .5), (1.5, 77, 1.6)],
    [(0, 77, .5), (.5, 74, .5), (1, 69, 2)],
    [(0, 71, .9), (1, 74, .5), (1.5, 68, 1.6)],
    [(0, 69, .9), (1, 73, .5), (1.5, 76, .5), (2, 79, 1.2)],
]


def voicing(bar, low):
    root, shape = CHORDS[FORM[bar]]
    return sorted(low + (root + i - low) % 12 for i in shape)


bass = band.part(32, -24, 0)
guitar = band.part(26, -29, -.4)
bassoon = band.part(70, -20, -.1)
pizzicato = band.part(45, -19, .25)
vibraphone = band.part(11, -20, .1)
clarinet = band.part(71, -27, .35)
ice = band.part(9, -29, .45)
timpani = band.part(47, -22, 0)
brushes = band.part(40, -33, -.2, bank=128)

for bar in range(BARS):
    section, step = divmod(bar, 8)
    splash = step == 7 and section != 2
    root, shape = CHORDS[FORM[bar]]
    low = 40 + (root - 40) % 12
    fifth = low + shape[2] - (12 if low + shape[2] > 52 else 0)
    for beat, key in ([(0, low)] if splash else [(0, low), (2, fifth)]):
        bass.note(bar, beat, key, 84 if beat == 0 else 72, 1.2)
    for beat in ((1,) if splash else (1, 3)):
        for key in voicing(bar, 53)[-3:]: guitar.note(bar, beat, key, 58, .25)

    lead = [bassoon, pizzicato, vibraphone, bassoon][section]
    drop = 12 if lead is bassoon else 0
    for beat, key, beats in (TUNE_B if section == 2 else TUNE_A)[step]:
        lead.note(bar, beat, key - drop, 86 if beat == 0 else 76, beats)
        if section == 3: pizzicato.note(bar, beat, key, 62, beats)
    if section == 2:
        clarinet.note(bar, 0, voicing(bar, 57)[1], 56, 3.6)
    if section != 2 and step in (1, 3, 5):
        top = voicing(bar, 81)
        for beat, key in ((3, top[-1]), (3.5, top[0])): ice.note(bar, beat, key, 58, .8)

    if splash:
        timpani.note(bar, 2, 38, 104, 1.6)
        bass.note(bar, 2, 38, 88, 1.6)
        for i, key in enumerate((98, 93, 89, 86)): ice.note(bar, 2.75 + i * .25, key, 60 - i * 5, .8)
    else:
        for beat in (0, 1, 1.5, 2, 3, 3.5): brushes.note(bar, beat, 42, 60 if beat % 1 else 48, .2)
        if section:
            for beat in (1, 3): brushes.note(bar, beat, 37, 52, .2)

band.save(sys.argv[1])
