import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL('../public/games/' + path, import.meta.url), 'utf8');
const html = read('pitatto.html');
const song = JSON.parse(read('pitatto/song.json'));
const source = html.match(/<script id="sim">([\s\S]*?)<\/script>/)[1];
const { create, simulate } = runInNewContext(source + '\nPitattoSim');
const targets = song.notes.filter(n => n.role === 'you');
const ms = 60000 / song.bpm;
const introEnd = 36 * ms;
const hits = counts => counts.perfect + counts.close;
const final = game => game.state(game.duration);
const median = array => {
  const sorted = array.toSorted((a,b) => a-b);
  return (sorted[99] + sorted[100]) / 2;
};

test('全ての的をちょうど押すと、全てピタッで対応する楽器が鳴る', () => {
  const played = [];
  const game = simulate(song, {}, hit => played.push(hit.shot));
  assert.deepEqual(played, targets.map(n => n.shot));
  assert.equal(final(game).counts.perfect, targets.length);
  assert.equal(game.result().score, 1);
  assert.equal(game.result().grade, 'ピタッ！');
  assert.equal(game.result().averageMs, 0);
});

test('遅れ40ms、標準偏差45msで200通りを演奏する', t => {
  const rates = [], changes = [[], [], []];
  let good = 0, first = 0, chorus = 0;
  for (let seed=1; seed<=200; seed++) {
    const game = simulate(song, { seed, jitterMs:45, lagMs:40 });
    const { counts } = final(game);
    assert.equal(hits(counts) + counts.miss, targets.length);
    rates.push(hits(counts) / targets.length);
    if (game.result().grade !== 'もういっかい') good++;
    if (game.state(introEnd).stage >= 1) first++;
    if (game.state(108*ms).stage >= 2) chorus++;
    changes.forEach((list, index) => {
      const change = game.stages.find(s => s.stage === index+1);
      assert.equal(change.beat%4, 0);
      list.push(change.beat/4);
    });
  }
  t.diagnostic('成功率中央値 ' + (median(rates)*100).toFixed(2) + '%、段が上がる小節の中央値 ' +
    changes.map(median).join(' → ') + '、いいかんじ以上 ' + good + '/200、8小節後の段1以上 ' +
    first + '/200、サビの段2以上 ' + chorus + '/200');
  assert.ok(median(rates) > .95);
  assert.ok(good > 190 && first > 190 && chorus > 190);
});

test('最初の手拍子で音の遅れを測り、残りの的に補正を適用する', t => {
  for (const lagMs of [0,120,200,280]) {
    const options = { jitterMs:25, lagMs, seed:1 };
    const start = simulate(song, {...options, until:introEnd}).state(introEnd);
    const end = final(simulate(song, options));
    const rate = (hits(end.counts)-hits(start.counts)) / targets.filter(n => n.beat>=36).length;
    t.diagnostic(lagMs + 'ms → ' + start.offsetMs.toFixed(1) + 'ms、以降の成功率 ' + (rate*100).toFixed(2) + '%');
    assert.ok(Math.abs(start.offsetMs - lagMs) <= 20);
    assert.ok(rate >= .97);
  }
});

test('手本の4回でも測り直す。散らばりが大きければ待ち、確定後は1回最大5msで追う', () => {
  const game = create(song, -110);
  const offsets = [-90, 330, -100, 320, 280, 280, 280];
  offsets.forEach((delta,i) => {
    assert.notEqual(game.press((5+2*i)*ms+delta).shot, 'miss');
    if (i<4) assert.equal(game.measured, false);
  });
  assert.ok(game.measured);
  assert.equal(game.state(17*ms).offsetMs, 280);
  assert.equal(game.state(17*ms).counts.empty, 0);
  let before = 280;
  for (let beat=19; beat<=35; beat+=2) {
    game.press(beat*ms+370);
    const after = game.state(beat*ms).offsetMs;
    assert.ok(Math.abs(after-before)<=5 && after<=350);
    before = after;
  }
  assert.ok(before>280);
  const saved = create(song,350);
  for (const beat of [5,7,9,11]) assert.equal(saved.press(beat*ms-120).shot, 'ghost');
  assert.equal(saved.state(12*ms).offsetMs, -120);
  assert.equal(saved.press(13*ms-120).kind, 'perfect');
});

test('判定幅の境界、音量、同じ的への連打を区別する', () => {
  for (const delta of [-115,-75,75,115]) {
    const game = create(song);
    const hit = game.press(45*ms+delta);
    assert.equal(hit.kind, Math.abs(delta)===75 ? 'perfect' : 'close');
    assert.equal(hit.gain, Math.abs(delta)===75 ? 1 : .8);
    assert.equal(game.result().averageMs, delta);
    game.press(45*ms+delta+1);
    assert.equal(hits(final(game).counts), 1);
  }
  const game = create(song);
  assert.equal(game.press(45*ms+116).shot, 'miss');
  assert.equal(game.press(46*ms+70).shot, 'ghost');
  assert.equal(game.press(46.5*ms+71).shot, 'miss');
});

test('判定幅が重なるときは近い的から1回だけ取る', () => {
  const game = create({...song,bpm:150});
  const at = 118.5*game.ms;
  assert.equal(game.press(at+105).shot, 'hook_69l');
  assert.equal(game.press(at+106).shot, 'hook_67');
  assert.equal(game.press(at+112).shot, 'miss');
  assert.equal(hits(final(game).counts), 2);
});

test('伴奏は次の小節で増え、上がった直後の取りこぼしでは下がらない', () => {
  const game = simulate(song, {until:26*ms});
  assert.equal(game.state(27*ms).stage, 0);
  assert.equal(game.state(28*ms).stage, 1);
  game.advance(32*ms);
  assert.ok(game.state(32*ms).nori<11);
  assert.equal(game.state(32*ms).stage, 1);
  game.advance(52*ms);
  assert.equal(game.state(52*ms).stage, 0);
});

test('譜面にない8分の拍を加えても取りこぼしと空振りが増えない', () => {
  const game = create(song);
  for (const note of targets) {
    if (note.beat===45) assert.equal(game.press(44.5*ms).shot, 'ghost');
    game.press(note.beat*ms);
  }
  game.advance(game.duration);
  const { counts } = final(game);
  assert.equal(counts.perfect, targets.length);
  assert.equal(counts.groove, 1);
  assert.equal(counts.empty + counts.miss, 0);
});

test('手本と自由区間で外しても減点せず、自由区間は16分の拍で楽器を鳴らす', () => {
  const game = create(song);
  game.advance(37*ms);
  assert.equal(game.press(37*ms).shot, 'ghost');
  assert.equal(game.press(37.25*ms).shot, 'miss');
  game.advance(100*ms);
  const before = game.result().score;
  assert.equal(game.press(101*ms).shot, 'clap');
  assert.equal(game.press(101.25*ms).shot, 'snare');
  assert.ok(game.state(102*ms).nori>0);
  assert.equal(game.result().score, before);
  assert.equal(final(game).counts.empty, 0);
});

test('毎秒9回の連打ではもういっかい', () => {
  const game = create(song);
  for (let time=0; time<game.duration; time+=1000/9) game.press(time);
  game.advance(game.duration);
  assert.ok(final(game).counts.empty>0);
  assert.equal(game.result().grade, 'もういっかい');
});

test('何も押さなくても全曲が進み、取りこぼしを全て数える', () => {
  const game = simulate(song, {input:'none'});
  assert.equal(final(game).counts.miss, targets.length);
  assert.equal(game.result().grade, 'もういっかい');
  assert.equal(game.result().averageMs, null);
  assert.equal(final(game).stage, 0);
});

test('途中で4拍戻して叩き直しても、成功も失敗も補正も重複しない', () => {
  const time = 121.8*ms;
  const game = simulate(song, {until:time});
  const before = game.state(time);
  assert.equal(game.rewind(time), 117*ms);
  for (let beat=117; beat<121.8; beat+=.25) game.press(beat*ms);
  assert.deepEqual(game.state(time), before);
  for (const n of targets.filter(n => n.beat*ms>time)) game.press(n.beat*ms);
  game.advance(game.duration);
  assert.equal(final(game).counts.perfect,targets.length);
  assert.equal(game.result().score, 1);
});

test('描画に現在の拍、区間、段、鳴った音だけを渡す', () => {
  const game = create(song);
  for (let beat=0; beat<song.bars*4; beat+=.125) {
    if (targets.some(n => n.beat===beat)) game.press(beat*ms);
    const frame = game.frame(beat);
    assert.deepEqual(Object.keys(frame).sort(), ['beat','demo','input','section','stage']);
    assert.equal(frame.beat,beat);
    assert.deepEqual(Object.keys(frame.section).sort(), ['name','pat','role']);
    if (frame.demo) {
      assert.deepEqual(Object.keys(frame.demo).sort(), ['age','shot']);
      assert.ok(frame.demo.age>=0 && frame.demo.age<240);
    }
    if (frame.input) {
      assert.deepEqual(Object.keys(frame.input).sort(), ['age','kind','shot']);
      assert.ok(frame.input.age>=0 && frame.input.age<240);
    }
    assert.doesNotMatch(JSON.stringify(frame), /\[/);
  }
  assert.match(html,/concert\(innerWidth,innerHeight,game\.frame\(beat\)\)/);
});

test('譜面は8分の格子にあり、各区間で手本と同じ型を繰り返す', () => {
  assert.equal(song.bars,64);
  assert.equal(song.bpm,126);
  for (const shot of ['miss','ghost','snare','clap']) assert.ok(song.shots[shot]);
  let previous = -1;
  for (const note of song.notes) {
    assert.ok(note.beat>previous && note.beat<song.bars*4);
    assert.equal(note.beat%.5,0);
    const [start,duration] = song.shots[note.shot];
    assert.ok(start>=0 && duration>0);
    previous = note.beat;
  }
  let bar = 1;
  for (const section of song.sections) {
    assert.equal(section.bar,bar);
    bar += section.bars;
    const start = section.bar*4;
    const notes = song.notes.filter(n => n.beat>=start && n.beat<bar*4);
    if (!section.pat) { assert.equal(notes.length,0); continue; }
    if (section.pat==='end') { assert.deepEqual(notes.map(n=>n.beat),[244]); continue; }
    const pattern = song.patterns[section.pat];
    for (let i=0; i<section.bars; i+=2) {
      const at = start+i*4;
      const phrase = notes.filter(n => n.beat>=at && n.beat<at+8);
      assert.deepEqual(phrase.map(n => n.beat-at), pattern);
      for (const n of phrase) {
        assert.equal(n.pat,section.pat);
        assert.equal(n.role,i<section.listen ? 'listen' : 'you');
      }
    }
  }
  assert.equal(bar,song.bars);
});
