import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const html = readFileSync(new URL('../public/games/pitatto.html', import.meta.url), 'utf8');
const simScript = html.match(/<script id="sim">([\s\S]*?)<\/script>/);
assert.ok(simScript);
const context = vm.createContext({});
vm.runInContext(simScript[1], context, { filename: 'pitatto-sim.js' });
const sim = context.PitattoSim;
const cat = sim.games.find(game => game.id === 'cat');
const length = game => sim.seconds(game, game.length);

function play(game, inputs) {
  const state = sim.create(game);
  for (const input of inputs) sim[input.kind](state, input.time);
  sim.advance(state, length(game));
  return sim.result(state);
}

test('mail chart is on the quarter-beat grid and teaches every cue with the same timing', () => {
  assert.ok(length(cat) >= 55 && length(cat) <= 65);
  assert.equal(cat.bpm, 126);
  const patterns = {
    letter: [[0], [1]],
    express: [[0, .5], [1, 1.5]],
    triple: [[0, .5, 1], [1, 1.5, 2]],
    parcel: [[0, 1, 2], [3]],
  };
  assert.deepEqual(new Set(cat.practice.flatMap(p => p.cues.map(c => c.kind))), new Set(Object.keys(patterns)));
  for (const chart of [cat, ...cat.practice]) {
    for (const target of chart.targets) {
      const cues = chart.cues.filter(c => c.start === target.start);
      assert.ok(cues.length && cues.every(c => c.kind === target.pattern) && cues[target.index].beat < target.beat);
      assert.equal(target.kind, 'tap');
    }
    for (const cue of chart.cues) {
      const [signals, hits] = patterns[cue.kind];
      const offsets = items => Array.from(items.filter(t => t.start === cue.start), t => t.beat - cue.start);
      assert.deepEqual(offsets(chart.cues), signals);
      assert.deepEqual(offsets(chart.targets), hits);
    }
  }
});

const yukiri = sim.games.find(game => game.id === 'yukiri');
const yamabiko = sim.games.find(game => game.id === 'yamabiko');
const penguin = sim.games.find(game => game.id === 'penguin');
const zenbu = sim.games.find(game => game.id === 'zenbu');

test('mail keeps the beat between deliveries except for breaks and drum rolls', () => {
  const duration = length(cat);
  const rate = cat.targets.length / duration;
  assert.ok(rate >= 1.7 && rate <= 2.2, rate);
  const times = [0, ...cat.targets.map(t => sim.seconds(cat, t.beat)), duration];
  const gaps = times.slice(1).map((time, i) => time - times[i]);
  const waiting = gaps.filter(gap => gap >= 1.2).reduce((sum, gap) => sum + gap, 0);
  assert.ok(waiting / duration <= .15, waiting);
  const choruses = cat.sections.filter(section => section.name === 'chorus');
  assert.equal(choruses[1].bpm, 138);
  assert.equal(cat.targets.at(-1).beat, cat.length - 4);
  for (const [i, name] of ['letter', 'express', 'triple', 'parcel'].entries()) {
    const first = cat.cues.find(cue => cue.kind === name).start;
    assert.ok(first >= i * 16 && first < (i + 1) * 16);
  }
  for (const [index, target] of cat.targets.entries()) {
    if (!index || target.pattern === 'parcel') continue;
    const prev = cat.targets[index - 1];
    if (prev.pattern !== 'parcel') assert.ok(target.beat - prev.beat < 4);
  }
});

test('noodles switch on the bar after four calls and land after one silent drum beat', () => {
  assert.equal(yukiri.bpm, 138);
  assert.ok(yukiri.targets.length >= 80 && yukiri.targets.length <= 110);
  const patterns = {
    front4: [[0, 1, 2, 3], [.5, 1.5, 2.5, 3.5]],
    front3: [[0, 1, 2], [.5, 1.5, 2.5]],
    back4: [[0, 1, 2, 3], [.75, 1.75, 2.75, 3.75]],
    back3: [[0, 1, 2], [.75, 1.75, 2.75]],
    ura: [[0, 1, 2, 3], [4.5, 5.5, 6.5, 7.5]],
    omote: [[0, 1, 2, 3], [4, 5, 6, 7]],
    big: [[0, 1, 2], [4]],
  };
  for (const chart of [yukiri, ...yukiri.practice]) {
    let offbeat = false;
    for (const t of chart.targets) {
      assert.ok(chart.models.includes(t.beat));
      const cues = chart.cues.filter(q => q.start === t.start && q.kind === t.pattern);
      const hits = chart.targets.filter(other => other.start === t.start);
      const [signals, answers] = patterns[t.pattern];
      assert.deepEqual(Array.from(cues, q => q.beat - t.start), signals);
      assert.deepEqual(Array.from(hits, q => q.beat - t.start), answers);
      if (!t.index && ['ura', 'omote'].includes(t.pattern)) {
        assert.equal(t.start % 4, 0);
        assert.equal(Math.floor(t.beat / 4) * 4 - t.start, 4);
        assert.equal(t.pattern, offbeat ? 'omote' : 'ura');
        offbeat = !offbeat;
      }
      if (t.pattern === 'big') {
        assert.ok(!chart.targets.some(other => other.beat >= t.start && other.beat < t.beat));
        offbeat = false;
      }
      assert.equal(t.beat % 1, offbeat ? .5 : 0);
    }
  }
  assert.ok(yukiri.targets.some(t => t.pattern === 'ura'));
  assert.ok(yukiri.targets.some(t => t.pattern === 'omote'));
  assert.equal(yukiri.targets.at(-1).pattern, 'big');
});

test('mountain answers every call with the same pitches, rests and rhythm', () => {
  assert.equal(yamabiko.bpm, 100);
  assert.ok(yamabiko.phrases.some(p => p.reply - p.start === 8));
  assert.ok(yamabiko.phrases.some(p => p.singer === 1));
  assert.ok(yamabiko.targets.at(-1).final);
  for (const chart of [yamabiko, ...yamabiko.practice, zenbu, ...zenbu.practice]) {
    let end = 0;
    for (const phrase of chart.phrases) {
      const span = phrase.reply - phrase.start;
      assert.ok([4, 8].includes(span));
      assert.equal(phrase.end - phrase.reply, span);
      assert.ok(phrase.start >= end);
      end = phrase.end;
      const cues = chart.cues.filter(q => q.beat >= phrase.start && q.beat < end);
      const targets = chart.targets.filter(t => t.beat >= phrase.start && t.beat < end);
      assert.ok(cues.length && cues.every(q => q.beat < phrase.reply));
      assert.deepEqual(Array.from(cues, q => [q.beat + span, q.note, q.duration, q.vowel]),
        Array.from(targets, t => [t.beat, t.note, t.duration, t.vowel]));
    }
  }
});

test('orange hats always call for one bar and blue hats for two, including the medley', () => {
  const practiced = new Set(yamabiko.practice.flatMap(chart => chart.phrases.map(p => p.singer)));
  assert.deepEqual(practiced, new Set([0, 1]));
  for (const chart of [yamabiko, ...yamabiko.practice, zenbu, ...zenbu.practice]) {
    for (const phrase of chart.phrases) {
      assert.equal(phrase.reply - phrase.start, [4, 8][phrase.singer]);
      const calls = chart.cues.filter(c => c.start === phrase.start);
      assert.ok(calls.length && calls.every(c => c.singer === phrase.singer));
    }
  }
});

test('flags give two beats of notice and require a two or four beat hold', () => {
  assert.equal(penguin.bpm, 128);
  assert.equal(penguin.targets.at(-1).span, 4);
  for (const chart of [penguin, ...penguin.practice, zenbu, ...zenbu.practice]) {
    const notes = chart.targets.filter(t => t.kind !== 'tap');
    for (let i = 0; i < notes.length; i += 2) {
      const hold = notes[i], release = notes[i + 1];
      assert.equal(hold.kind, 'hold');
      assert.equal(release.kind, 'release');
      assert.equal(hold.start, release.start);
      assert.equal(hold.pattern, release.pattern);
      const span = { white: 2, red: 4 }[hold.pattern];
      assert.equal(hold.span, span);
      assert.equal(release.span, span);
      assert.equal(hold.beat - hold.start, 2);
      assert.equal(release.beat - hold.beat, span);
      const cues = chart.cues.filter(c => c.start === hold.start);
      assert.deepEqual(Array.from(cues, c => [c.beat, c.kind]),
        [[hold.start, hold.pattern], [hold.start + 1, hold.pattern]]);
      if (i) assert.ok(cues[0].beat >= notes[i - 1].beat);
    }
  }
});

test('rocket choruses chain short holds every four beats into a long launch', () => {
  const holds = penguin.targets.filter(t => t.kind === 'hold');
  assert.ok(holds.length >= 22 && holds.length <= 26);
  for (const [i, section] of penguin.sections.entries()) {
    if (['intro', 'break'].includes(section.name)) continue;
    const end = penguin.sections[i + 1]?.beat ?? penguin.length;
    const launches = holds.filter(t => t.start >= section.beat && t.start < end);
    let released = section.beat;
    for (const t of launches) {
      assert.ok(t.start - released <= 4);
      if (section.name === 'chorus') {
        assert.equal(t.start, released);
        assert.equal(t.span, t === launches.at(-1) ? 4 : 2);
      }
      released = t.beat + t.span;
    }
    assert.ok(end - released >= 0 && end - released <= 4);
  }
});

test('count-in ends on the first playable bar, within two seconds of the first hit', () => {
  for (const game of sim.games) {
    for (const chart of [game, { ...game, ...game.practice[0], sections: [] }]) {
      const { start, down } = sim.countIn(chart);
      assert.equal(down % 4, 0);
      assert.equal(down - start, 4);
      assert.ok(chart.cues[0].beat >= start);
      const first = chart.targets[0].beat;
      assert.ok(first >= down && first < down + 4);
      assert.ok(sim.seconds(chart, first) - sim.seconds(chart, down) <= 2);
    }
  }
});

test('presses before the first cue leave a perfect run intact', () => {
  for (const game of sim.games) {
    const state = sim.create(game);
    const first = sim.seconds(game, game.cues[0].beat);
    for (const time of [-.1, first - .001]) {
      assert.equal(sim.button(state, 'press', 'Space', time).length, 0);
      sim.button(state, 'release', 'Space', time + .0005);
    }
    for (const input of sim.perfectInputs(game)) sim.button(state, input.kind, 'Space', input.time);
    assert.ok(sim.result(state).all);
    assert.equal(sim.press(sim.create(game), first)[0].type, 'empty');
  }
});

test('invalid stored fields fall back independently and correction stays within 400 ms', () => {
  for (const data of [null, { best: null, played: null, offset: 'x' }, { offset: NaN }, { offset: Infinity }]) {
    const settings = sim.normalizeSettings(data);
    assert.equal(settings.offset, 0);
    assert.deepEqual(Object.keys(settings.best), []);
    assert.deepEqual(Object.keys(settings.played), []);
  }
  const settings = sim.normalizeSettings({
    offset: 510, muted: 'false', reduced: true, played: { cat: true, zenbu: 'yes' },
    best: { cat: 0, yukiri: -1, yamabiko: 3, penguin: 1.5, zenbu: 4 },
  });
  assert.deepEqual({ ...settings.best }, { cat: 0, yamabiko: 3 });
  assert.deepEqual({ ...settings.played }, { cat: true });
  assert.equal(settings.reduced, true);
  assert.equal(settings.muted, false);
  assert.equal(settings.offset, 400);
  assert.equal(sim.normalizeSettings({ offset: -501 }).offset, -400);
});

test('the medley accelerates and every cue, judgment window and hold fits its scene', () => {
  assert.deepEqual(Array.from(zenbu.sections, s => s.bpm ?? zenbu.bpm), [124, 132, 144]);
  assert.deepEqual(Array.from(zenbu.parts, p => (p.end - p.beat) / 4), [8,8,8,4,4,4,4,2,2,2,2,2]);
  assert.equal(zenbu.parts.at(-1).scene, 'all');
  assert.equal(zenbu.targets.filter(t => t.scene === 'all').length, 1);
  for (let b = 0; b <= zenbu.length; b += .25) {
    assert.ok(Math.abs(sim.beats(zenbu, sim.seconds(zenbu, b)) - b) < 1e-9);
  }
  for (const chart of [zenbu, ...zenbu.practice]) {
    const game = { bpm: zenbu.bpm, ...chart };
    let previousEnd = 0;
    for (const part of chart.parts) {
      assert.equal(part.beat, previousEnd);
      previousEnd = part.end;
      const inside = t => t.beat >= part.beat && t.beat < part.end;
      const cues = chart.cues.filter(inside);
      const targets = chart.targets.filter(inside);
      assert.ok(cues.length && targets.length);
      assert.ok(cues[0].beat < part.beat + 4);
      assert.ok([...cues, ...targets].every(t => t.scene === part.scene && t.bpm === part.bpm));
      assert.ok(Math.abs(sim.seconds(game, part.end) - sim.seconds(game, part.beat)
        - (part.end - part.beat) * 60 / part.bpm) < 1e-8);
      if (part.scene === 'yukiri') {
        assert.deepEqual(Array.from(cues.filter(c => c.kind === 'demo'), c => c.beat - part.beat), [0,1,2,3]);
        assert.ok(targets[0].beat >= part.beat + 4);
      }
      let holding = false;
      for (const t of targets) {
        assert.ok(sim.seconds(game, t.beat) - sim.seconds(game, part.beat) > .140);
        assert.ok(sim.seconds(game, part.end - .68) - sim.seconds(game, t.beat) > .140);
        const signals = cues.filter(c => c.start === t.start && c.kind === t.pattern);
        assert.ok(signals.length && signals[0].beat < t.beat);
        if (['ura','omote'].includes(t.pattern)) {
          assert.deepEqual(Array.from(signals, c => c.beat - t.start), [0,1,2,3]);
          assert.equal(Math.floor(t.beat / 4) * 4 - signals[0].beat, 4);
        }
        assert.equal(holding, t.kind === 'release');
        holding = t.kind === 'hold';
      }
      assert.equal(holding, false);
    }
    assert.equal(previousEnd, game.length);
  }
});

for (const game of sim.games) {
  test(game.title + ' has a timed cue for every target in practice and performance', () => {
    const [min, max] = game === zenbu ? [80, 95] : game === yamabiko ? [60, 75] : [55, 65];
    assert.ok(length(game) >= min && length(game) <= max);
    const taught = new Set(game.practice.flatMap(chart => chart.cues.map(c => c.kind)));
    for (const chart of [game, ...game.practice]) {
      for (const list of [chart.cues, chart.targets]) {
        let previous = -1;
        for (const item of list) {
          assert.ok(Number.isInteger(item.beat * 4));
          assert.ok(item.beat > previous && item.beat < chart.length);
          previous = item.beat;
        }
      }
      for (const target of chart.targets) {
        assert.ok(taught.has(target.pattern), target.pattern);
        assert.ok(chart.cues.some(c => c.kind === target.pattern && c.start === target.start && c.beat < target.beat));
      }
    }
  });

  test(game.title + ' rewards perfect input and rejects silence and mashing', () => {
    const full = play(game, sim.perfectInputs(game));
    assert.equal(full.badge, 'ぜんぶピタッ！');
    assert.equal(full.grade, 'ピタッ！');
    assert.equal(full.rate, 1);
    assert.equal(full.perfect, game.targets.length);
    const silence = play(game, []);
    assert.equal(silence.grade, 'もういっちょ');
    assert.equal(silence.miss, game.targets.length);
    const mash = [];
    for (let t = 0; t < length(game); t += .08) {
      mash.push({ time: t, kind: 'press' }, { time: t + .04, kind: 'release' });
    }
    assert.equal(play(game, mash).grade, 'もういっちょ');
  });

  test(game.title + ' uses the same judgment windows on the actual chart', () => {
    for (const chart of [game, ...game.practice.map(p => ({ ...p, bpm: game.bpm }))]) {
      const full = play(chart, sim.perfectInputs(chart));
      assert.equal(full.perfect, chart.targets.length);
      assert.ok(full.all);
    }
    for (const sign of [-1, 1]) {
      for (const ms of [74, 75, 76, 139, 140, 141]) {
        const state = sim.create(game);
        const event = sim.press(state, state.targets[0].time + sign * ms / 1000).at(-1);
        assert.equal(event.type, ms <= 75 ? 'perfect' : ms <= 140 ? 'close' : 'empty');
        if (event.type === 'close') assert.equal(event.direction, sign < 0 ? 'early' : 'late');
      }
    }
  });
}

test('early or missing releases cannot launch later but the next flag still works', () => {
  for (const game of [penguin, zenbu]) {
    for (const early of [true, false]) {
      const state = sim.create(game);
      const [press, release, next, launch] = state.targets.filter(t => t.kind !== 'tap');
      sim.button(state, 'press', 0, press.time);
      if (early) sim.button(state, 'release', 0, release.time - .141);
      sim.advance(state, release.time + .141);
      assert.equal(release.judgment, 'miss');
      assert.equal(state.holding, null);
      assert.equal(sim.button(state, 'release', 0, release.time + .15).length, 0);
      sim.button(state, 'press', 0, next.time);
      sim.button(state, 'release', 0, launch.time);
      assert.equal(next.judgment, 'perfect');
      assert.equal(launch.judgment, 'perfect');
    }
  }
});

const taps = beats => ({ bpm: 60, length: 5, targets: beats.map(beat => ({ beat, kind: 'tap' })) });

test('the 75 ms and 140 ms windows are inclusive on both sides', () => {
  for (const sign of [-1, 1]) {
    for (const ms of [74, 75, 76, 139, 140, 141]) {
      const state = sim.create(taps([1]));
      const event = sim.press(state, 1 + sign * ms / 1000).at(-1);
      assert.equal(event.type, ms <= 75 ? 'perfect' : ms <= 140 ? 'close' : 'empty');
      if (event.type === 'close') assert.equal(event.direction, sign < 0 ? 'early' : 'late');
      if (ms === 141) {
        assert.equal(state.counts.miss, sign > 0 ? 1 : 0);
        sim.advance(state, 1.2);
        assert.equal(state.counts.miss, 1);
      }
    }
  }
});

test('a press chooses only the closest unjudged target', () => {
  const state = sim.create(taps([1, 1.1]));
  assert.equal(sim.press(state, 1.08)[0].target.beat, 1.1);
  assert.equal(sim.press(state, 1.09)[0].target.beat, 1);
  assert.equal(sim.press(state, 1.1)[0].type, 'empty');
  assert.equal(sim.advance(state, 2).length, 0);
});

test('hold and release require one uninterrupted press', () => {
  const game = { bpm: 60, length: 4, targets: [{ beat: 1, kind: 'hold' }, { beat: 3, kind: 'release' }] };
  assert.ok(play(game, sim.perfectInputs(game)).all);
  const press = { kind: 'press', time: 1 };
  const release = time => ({ kind: 'release', time });
  assert.equal(play(game, [press, release(2.9)]).close, 1);
  assert.equal(play(game, [press, release(3.1)]).close, 1);
  assert.equal(play(game, [press, release(2), release(3)]).miss, 1);
  assert.equal(play(game, [press]).miss, 1);
  assert.equal(play(game, [release(3)]).miss, 2);
  assert.equal(play(game, []).miss, 2);
});

test('overlapping fingers can tap independently and blur clears pressed buttons', () => {
  const state = sim.create(taps([1, 2, 3]));
  assert.equal(sim.button(state, 'press', 0, 1)[0].type, 'perfect');
  assert.equal(sim.button(state, 'press', 0, 1.9).length, 0);
  assert.equal(sim.button(state, 'press', 1, 2)[0].type, 'perfect');
  sim.pause(state);
  assert.equal(state.buttons.size, 0);
  assert.equal(sim.button(state, 'press', 0, 3)[0].type, 'perfect');
  assert.ok(sim.result(state).all);
});

test('only the key that began a hold can release it, once', () => {
  const game = { bpm: 60, targets: [{ beat: 1, kind: 'hold' }, { beat: 3, kind: 'release' }] };
  const state = sim.create(game);
  sim.button(state, 'press', 'KeyJ', 1);
  assert.equal(sim.button(state, 'press', 'KeyF', 1.5).length, 0);
  assert.equal(sim.button(state, 'release', 'KeyF', 2).length, 0);
  sim.button(state, 'press', 3, 2.5);
  assert.equal(sim.button(state, 'release', 'KeyJ', 3)[0].type, 'perfect');
  assert.equal(sim.button(state, 'release', 'KeyJ', 3).length, 0);
  assert.equal(sim.button(state, 'release', 3, 3.1).length, 0);
  assert.ok(sim.result(state).all);
  const early = sim.create(game);
  sim.button(early, 'press', 0, 1);
  assert.equal(sim.button(early, 'release', 0, 2)[0].type, 'miss');
});

test('pausing cancels only the active release and removes it from the score denominator', () => {
  const state = sim.create({ bpm: 60, targets: [
    { beat: 1, kind: 'hold' }, { beat: 3, kind: 'release' },
    { beat: 4, kind: 'hold' }, { beat: 5, kind: 'release' },
  ] });
  sim.button(state, 'press', 0, 1);
  sim.pause(state);
  sim.pause(state);
  assert.equal(state.holding, null);
  assert.equal(state.buttons.size, 0);
  assert.equal(sim.button(state, 'release', 0, 3).length, 0);
  sim.button(state, 'press', 0, 4);
  sim.button(state, 'release', 0, 5);
  sim.advance(state, 6);
  const result = sim.result(state);
  assert.equal(result.perfect, 3);
  assert.equal(result.miss, 0);
  assert.equal(result.rate, 1);
  assert.ok(result.all);
});

test('tempo changes preserve time in both directions including the boundaries', () => {
  const game = { bpm: 120, sections: [{ beat: 0 }, { beat: 8, bpm: 90 }, { beat: 14, bpm: 150 }] };
  assert.equal(sim.seconds(game, 8), 4);
  assert.equal(sim.seconds(game, 14), 8);
  assert.equal(sim.seconds(game, 19), 10);
  for (let beat = -1; beat < 30; beat += .125) {
    assert.ok(Math.abs(beat - sim.beats(game, sim.seconds(game, beat))) < 1e-9);
  }
});

test('groove changes only on a downbeat and survives an isolated failure', () => {
  const state = sim.create(taps(Array.from({ length: 50 }, (_, i) => i)));
  for (let i = 0; i < 4; i++) sim.press(state, i);
  assert.equal(state.layers, 0);
  assert.equal(sim.stageAt(state, 4), 1);
  sim.advance(state, 4.2);
  assert.equal(state.streak, 0);
  assert.equal(state.layers, 1);
  assert.equal(sim.stageAt(state, 8), 1);
  sim.advance(state, 5.2);
  assert.equal(sim.stageAt(state, 8), 0);
  assert.ok(state.changes.every(c => c.beat % 4 === 0));
  const close = sim.create(state.game);
  sim.press(close, .1);
  const perfect = sim.create(state.game);
  sim.press(perfect, 0);
  assert.ok(close.nori > 0 && close.nori < perfect.nori);
});

function simulatedRuns(delay, deviation) {
  let seed = 556475;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const lag = () => delay + deviation * Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
  const grades = [0, 0, 0];
  let hits = 0, early = 0;
  for (let trial = 0; trial < 200; trial++) {
    const state = sim.create(cat);
    const times = state.targets.map(t => t.time + lag()).sort((a, b) => a - b);
    for (const time of times) {
      const before = state.autoOffset;
      sim.press(state, time);
      assert.ok(Math.abs(state.autoOffset) <= 80 && Math.abs(state.autoOffset - before) <= 4 + 1e-9);
      assert.ok(state.nori >= 0 && state.nori <= 100);
    }
    sim.advance(state, length(cat));
    const result = sim.result(state);
    hits += result.perfect + result.close;
    grades[result.rank]++;
    if (sim.stageAt(state, sim.seconds(cat, 8)) >= 1) early++;
    for (const [i, fraction] of [.10, .45, .65].entries()) {
      assert.ok(state.changes.some(c => c.stage === i + 1 && c.time <= length(cat) * fraction));
    }
  }
  return { hits, grades, early };
}

test('200 beginner runs mostly earn いいかんじ and bring in the first layer by beat eight', () => {
  const { hits, grades, early } = simulatedRuns(.040, .045);
  assert.ok(hits / (200 * cat.targets.length) >= .95);
  assert.ok(early / 200 >= .95);
  assert.ok((grades[1] + grades[2]) / 200 >= .95);
  assert.ok(grades[1] / 200 > .5);
});

test('experienced players almost always earn ピタッ！', () => {
  const { grades } = simulatedRuns(.005, .022);
  assert.ok(grades[2] / 200 >= .95);
});

test('both choruses leave the final beat of the buildup silent', () => {
  for (const { beat } of cat.sections.filter(s => s.name === 'chorus')) {
    assert.ok(![...cat.targets, ...cat.cues].some(t => t.beat >= beat - 1 && t.beat < beat));
  }
});

test('auto correction uses recent successes and never shifts the manual calibration', () => {
  assert.equal(sim.autoCorrection([120, 110, -1, -2], 0), 0);
  assert.equal(sim.autoCorrection([90, 90, -5, 90, 90], 0), -4);
  assert.equal(sim.autoCorrection([...Array(50).fill(70), ...Array(15).fill(-120)], 78), 80);
  assert.equal(sim.autoCorrection(Array(15).fill(120), -78), -80);
  const state = sim.create(cat);
  for (const t of state.targets.slice(0, 20)) sim.press(state, t.time + .06);
  const before = state.autoOffset;
  sim.advance(state, state.targets[23].time);
  assert.equal(state.autoOffset, before);
  assert.ok(before < -50);
  const next = state.targets[24];
  sim.advance(state, next.time + .16);
  assert.equal(sim.press(state, next.time + .16).at(-1).type, 'close');
});

test('one-second calibration accepts up to 400 ms on either side without wrapping a 310 ms delay', () => {
  for (const ms of [-400, -310, 0, 310, 400]) {
    const values = [];
    for (let index = 0; index < 8; index++) {
      const tap = sim.calibrationTap(index + ms / 1000, index - 1);
      assert.equal(tap.index, index);
      values.push(tap.offset);
    }
    assert.ok(sim.calibrate(values).offset === -ms);
  }
  assert.equal(sim.calibrationTap(.401, -1), null);
  assert.equal(sim.calibrationTap(.599, 0), null);
  assert.equal(sim.calibrationTap(1.05, 1), null);
});

test('calibration discards outliers, requires eight taps and compensates in the opposite direction', () => {
  const values = [29, 35, -159, 33, 32, 31, 32, 35];
  assert.equal(sim.calibrate(values).count, 7);
  assert.equal(sim.calibrate(values).offset, null);
  assert.equal(sim.calibrate([...values, 28]).offset, -32);
  const inputs = sim.perfectInputs(cat);
  const shifted = delay => play(cat, inputs.map((e, i) => ({ ...e, time: e.time + delay(i) })));
  assert.equal(shifted(() => .032).correction, 0);
  assert.equal(shifted(() => -.025).correction, 0);
  assert.equal(shifted(() => .112).correction, -32);
  assert.equal(shifted(() => -.105).correction, 25);
  assert.equal(shifted(() => .024).correction, 0);
  assert.equal(shifted(i => i % 4 < 2 ? .105 : -.025).correction, 0);
});

test('grade thresholds include partial credit and subtract empty presses', () => {
  const game = taps(Array.from({ length: 20 }, (_, i) => (i + 1) * .22));
  const presses = sim.perfectInputs(game).filter(input => input.kind === 'press');
  const empty = { kind: 'press', time: 0 };
  const hits = n => presses.slice(0, n);
  assert.equal(play(game, hits(18)).grade, 'いいかんじ');
  const boundary = hits(20).map((input, i) => ({ ...input, time: input.time + (i < 2 ? .08 : 0) }));
  assert.equal(play(game, boundary).rate, .95);
  assert.equal(play(game, boundary).grade, 'ピタッ！');
  assert.equal(play(game, [empty, ...boundary]).grade, 'いいかんじ');
  assert.equal(play(game, hits(12)).grade, 'いいかんじ');
  assert.equal(play(game, [empty, ...hits(12)]).grade, 'もういっちょ');
  const close = hits(2).map(input => ({ ...input, time: input.time + .08 }));
  assert.equal(play(game, [...close, ...hits(14).slice(2)]).rate, .65);
  assert.equal(play(game, [empty, ...presses]).all, false);
});
