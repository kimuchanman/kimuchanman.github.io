import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../public/games/mayutsuba.html', import.meta.url), 'utf8');
const source = id => html.split(`<script id="${id}">`)[1].split('</script>')[0];
const { S, story } = runInNewContext(source('sim') + source('story') + '\n({ S:OdekoSim, story:Story })');
const deck = Object.entries(S.DECK).flatMap(([k, n]) => Array(n).fill(k)).sort();
const paceOrder = ['snap','normal','long'];

test('かぜ → かれは → ばいばいの順で計算し、合計が負でも倍にする', () => {
  const q = S.resolve(['wind', 'double', 'wither', 'n-4'], 'n18');
  assert.deepEqual(Array.from(q.steps, step => step.kind), ['wind', 'wither', 'double']);
  assert.equal(q.steps[1].from, 18);
  assert.equal(q.total, -8);
  assert.equal(S.resolve(['n-4', 'n-9', 'wither']).total, -13);
  assert.equal(S.resolve(['wind', 'n12', 'n-4'], 'double').total, 16);
  assert.equal(S.resolve(['wind', 'n12', 'n12', 'double'], 'wither').total, 24);
});

function preset(keys, draw) {
  const state = S.deal(S.create());
  state.players.forEach((p, i) => { p.card = keys[i] });
  state.deck = deck.slice();
  for (const key of keys.concat(draw)) state.deck.splice(state.deck.indexOf(key), 1);
  state.deck.push(draw);
  return state;
}

test('宣言の着地、自分の葉っぱ、左からの加算、判定、種明かしの順に進む', () => {
  const s = preset(['n12', 'n9', 'n-4', 'n0'], 'n6');
  S.bid(s, 17);
  const result = S.call(s);
  const cues = story.opening(result);
  assert.deepEqual([...new Set(cues.map(c => c.step))], ['shout','duel','own','count','judge','loser','secret']);
  assert.deepEqual(Array.from(cues.slice(0,7), c => c.action), ['shout','bubbles','flyBid','landBid','back','flip','wonder']);
  assert.ok(cues.slice(0,9).every(c => !('total' in c)));
  assert.deepEqual(Array.from(cues.filter(c => c.action === 'fly'), c => [c.seat,c.value]), [[0,12],[1,9],[2,-4],[3,0]]);
  assert.deepEqual(Array.from(cues.filter(c => c.action === 'land'), c => c.total), [12,21,17,result.total]);
  assert.deepEqual(Array.from(cues.slice(-6), c => c.action), ['compare','verdict','lose','comment','comment','comment']);
  assert.equal(cues.filter(c => c.step !== 'secret').reduce((ms,c) => ms + c.ms, 0), 15300);
});

test('特殊な葉っぱの全組み合わせと、かぜの引き先ごとに途中の加算と最終値が一致する', () => {
  const specials = Object.keys(story.special);
  for (let mask = 1; mask < 2 ** specials.length; mask++) {
    const hand = specials.filter((key,i) => mask & (1 << i));
    const draws = hand.includes('wind') ? Object.keys(S.DECK).filter(k => !hand.includes(k)) : ['n1'];
    for (const draw of draws) {
      for (const numbers of [['n9','n9','n-4'], ['n-4','n0',draw === 'n-9' ? 'n0' : 'n-9']]) {
        const keys = [...hand, ...numbers].slice(0,4);
        const s = preset(keys, draw);
        S.bid(s, 9);
        const result = S.call(s);
        const cues = story.opening(result);
        assert.deepEqual([...new Set(cues.map(c => c.step))], ['shout','duel','own','count','special','judge','loser','secret']);
        assert.deepEqual(Array.from(cues.filter(c => c.action === 'later'), c => keys[c.seat]), hand);
        const cards = keys.slice();
        const expected = ['wind','moon','wither','double'].filter(k => hand.includes(k) || result.drawn === k);
        assert.deepEqual(Array.from(cues.filter(c => c.action === 'explain'), c => c.kind), expected);
        let total = 0;
        for (const cue of cues) {
          if (cue.action === 'fly') {
            assert.equal(S.TYPE[keys[cue.seat]].kind, 'num');
            total += cue.value;
          }
          if (cue.action === 'apply') {
            assert.equal(cards[cue.seat], cue.kind);
            if (cue.kind === 'wind') cards[cue.seat] = draw;
            if (cue.kind === 'wither') {
              const max = Math.max(0, ...cards.map(k => S.TYPE[k].value));
              assert.equal(cue.target, max ? cards.indexOf('n' + max) : undefined);
              if (max) cards[cue.target] = 'n0';
            }
            total = cards.reduce((n,k) => n + S.TYPE[k].value, 0) * (cue.kind === 'double' ? 2 : 1);
          }
          if ('total' in cue) assert.equal(cue.total, total);
        }
        assert.equal(total, result.total);
        assert.equal(cues.find(c => c.action === 'compare').total, result.total);
      }
    }
  }
});

test('脱落した席を飛ばし、かぜで引いた最大の数字にかれはを適用する', () => {
  const s = preset(['wither','n4','wind','n-9'], 'n18');
  s.players[1].lives = 0;
  s.turn = 0;
  S.bid(s, 1);
  const cues = story.opening(S.call(s));
  assert.deepEqual(Array.from(cues.filter(c => ['light','later'].includes(c.action)), c => c.seat), [0,2,3]);
  assert.deepEqual(Array.from(cues.filter(c => c.action === 'apply'), c => [c.seat,c.target,c.total]), [[2,undefined,9],[0,2,-9]]);
});

test('宣言が合計と同じなら疑った人が負け、次の親になる', () => {
  const s = preset(['n9', 'n1', 'n3', 'n5'], 'n6');
  S.bid(s, 18);
  const caller = s.turn;
  assert.equal(S.call(s).loser, caller);
  assert.equal(s.players[caller].lives, 2);
  assert.equal(S.deal(s).turn, caller);
});

test('自分の葉っぱだけを入れ替えても、各席の入力と判断、気持ち、間、画面の合計は変わらない', () => {
  for (let seat = 0; seat < 4; seat++) {
    const s = S.deal(S.create({ seed: 3 }));
    S.bid(s, 12);
    const capture = () => {
      const v = S.viewFor(s, seat);
      assert.equal(Object.hasOwn(v.seen, seat), false);
      assert.equal(Object.keys(v.seen).length, 3);
      const move = seat ? story.plan(v, S.random(50), 3, s.round) : S.decide(v, S.CAST.neko, S.random(50));
      return [v, move, v.seats.map(i => story.visible(v, i))];
    };
    const before = capture();
    const other = s.deck.indexOf('n18');
    [s.players[seat].card, s.deck[other]] = [s.deck[other], s.players[seat].card];
    assert.deepEqual(capture(), before);
  }
  const view = S.viewFor(preset(['n18','n6','n9','wither'], 'n2'), 0);
  assert.equal(story.visible(view).sum, 15);
  assert.equal(story.visible(view, 1).sum, 9);
  assert.deepEqual([...story.visible(view, 1).extras], ['かれは']);
});

test('はったりを優先し、宣言とまゆつばで迷いの境目を分ける', () => {
  for (const persona of Object.values(S.CAST)) {
    const bid = persona.nerve - .22, call = persona.nerve + .17;
    const feel = (type, over, bluff=false) => story.feeling({type,over,bluff}, persona);
    assert.equal(feel('bid',0,true), 'bluff');
    assert.equal(feel('bid',1,true), 'bluff');
    assert.equal(feel('bid',bid), 'sure');
    assert.equal(feel('bid',bid + .0001), 'torn');
    assert.equal(feel('call',call - .0001), 'torn');
    assert.equal(feel('call',call), 'sure');
  }
});

test('動物と気持ちごとに4000回、間の割合と待ち時間を確認する', () => {
  const rand = S.random(41);
  const range = {snap:[450,750], normal:[1700,2700], long:[3900,5400]};
  for (const id of Object.keys(S.CAST)) {
    for (const mind of ['sure','torn','bluff']) {
      const counts = {snap:0, normal:0, long:0};
      for (let i = 0; i < 4000; i++) {
        const result = story.tempo(id, mind, rand);
        assert.equal(result.mind, mind);
        const [from,to] = range[result.pace];
        assert.ok(result.ms >= from && result.ms < to);
        counts[result.pace]++;
      }
      paceOrder.forEach((pace,i) => {
        assert.ok(Math.abs(counts[pace]/4000 - story.tempos[id][mind][i]) <= .04, [id,mind,pace].join(' '));
      });
    }
  }
});

test('親の宣言から間を決めても、判断と次の乱数は変わらない', () => {
  const s = S.deal(S.create({seed:3}));
  const rand = S.random(7), original = S.random(7);
  for (const n of [0,10,50]) {
    if (n) S.bid(s,n);
    for (const seat of [1,2,3]) {
      const view = S.viewFor(s,seat), persona = S.CAST[view.cast[seat]];
      const {id,pace,mind,ms,...move} = story.plan(view,rand,3,s.round);
      const expected = S.decide(view,persona,original);
      assert.deepEqual(move,{...expected});
      assert.equal(id,view.cast[seat]);
      assert.equal(mind,story.feeling(expected,persona));
      assert.ok(paceOrder.includes(pace) && ms > 0);
      assert.equal(rand(),original());
    }
  }
});

function checkDeck(s) {
  const hand = s.phase === 'bid' ? s.players.map(p => p.card).filter(Boolean) : [];
  assert.deepEqual([...s.deck, ...s.discard, ...hand].sort(), deck);
}
test('つきよは直接配られても、かぜで引いても次の回に全て混ぜ直す', () => {
  for (const [key, draw] of [['moon', 'n4'], ['wind', 'moon']]) {
    const s = preset([key, 'n6', 'n1', 'n2'], draw);
    checkDeck(s);
    S.bid(s, 4);
    S.call(s);
    checkDeck(s);
    assert.equal(s.reshuffle, true);
    S.deal(s);
    assert.equal(s.discard.length, 0);
    assert.equal(s.deck.length, deck.length - 4);
    checkDeck(s);
  }
});

test('種明かしは記録したはったり、疑った確率、うその顔を区別する', () => {
  for (const key of Object.keys(S.DECK)) {
    for (const face of ['big','small','odd','calm']) {
      for (const decision of [undefined,{ type:'bid', n:15, bluff:false },{ type:'bid', n:20, bluff:true },{ type:'call', over:.715 }]) {
        const text = story.secret(key, face, decision);
        assert.equal(text.includes('はったり'), !!decision?.bluff);
        assert.equal(text.includes('顔はうそだよ'), face !== 'calm' && face !== S.mood(key));
        if (decision?.bluff) assert.match(text, /20/);
        if (decision?.type === 'call' && face === 'calm') assert.match(text, /72%/);
      }
    }
  }
});

function checkSecret(id, mind, pace, face) {
  const decision = {id, mind, pace, type:'bid', n:199, bluff:mind === 'bluff'};
  const line = story.secret('n9', face, decision);
  assert.ok(line.length <= 26, line);
  assert.equal(line.includes('はったり'), decision.bluff, line);
  assert.equal(/ふり|余裕/.test(line), id === 'kitsune' && mind === 'sure' && pace === 'long', line);
  assert.equal(line.includes('迷'), mind === 'torn' && pace !== 'normal', line);
  assert.equal(line.includes('顔はうそ'), face === 'small' || face === 'odd', line);
  if (pace === 'long' && mind === 'sure' && id !== 'kitsune') assert.match(line, /ゆっくり/);
  if (pace === 'long' && decision.bluff) assert.match(line, /どきどき/);
  if (pace === 'snap' && decision.bluff) assert.match(line, /即答/);
  if (decision.bluff) return;

  const over = mind === 'sure' ? 1 : S.CAST[id].nerve;
  const call = story.secret('n9', face, {id,mind,pace,type:'call',over});
  assert.ok(call.length <= 26 && call.includes(Math.round(over * 100) + '%'), call);
  assert.doesNotMatch(call, /はったり/);
  if (mind === 'torn') assert.doesNotMatch(call, /ふり|余裕/);
  if (mind === 'sure') assert.doesNotMatch(call, /迷/);
  if (pace === 'snap') assert.match(call, /即答|勢い/);
  if (pace === 'long') assert.match(call, /ふり|ゆっくり|迷った/);
}

test('全動物・気持ち・間・顔の種明かしを記録と照合し、26字に収める', () => {
  for (const id of Object.keys(S.CAST)) {
    for (const mind of ['sure','torn','bluff']) {
      for (const pace of paceOrder) {
        for (const face of ['big','small','odd','calm']) {
          checkSecret(id, mind, pace, face);
        }
      }
    }
  }
});

test('自分より後に宣言が続いた回数と自分の的中だけを集計する', () => {
  const bids = [{seat:0,n:4},{seat:2,n:5},{seat:0,n:6},{seat:1,n:7},{seat:0,n:8}];
  assert.equal(story.tally(bids, {total:4,caller:1,over:true}).bluffs, 1);
  assert.equal(story.tally(bids, {total:4,caller:1,over:true}).hits, 0);
  assert.equal(story.tally(bids.slice(0,4), {total:4,caller:0,over:true}).hits, 1);
  assert.equal(story.tally(bids.slice(0,4), {total:7,caller:0,over:false}).hits, 0);
});

function infer(v, tells, history) {
  const own = S.belief(v, 0);
  let prev = 0;
  for (const {seat, n} of v.bids) {
    const jump = n - prev;
    prev = n;
    if (!seat) continue;
    const other = v.seats.filter(i => i && i !== seat).map(i => v.seen[i]);
    for (const x of own) {
      const guess = S.resolve([...other, x.key], 'n4').total + 3;
      x.p *= jump >= 3 ? .12 + Math.exp(-Math.abs(guess - 2 - n) / 5) : .3 + 1 / (1 + Math.exp((n - guess) / 3));
    }
  }
  for (const [seat, face] of Object.entries(tells)) {
    const p = S.CAST[v.cast[seat]];
    for (const x of own) {
      const real = S.mood(x.key);
      const honest = real === 'mid' ? 'calm' : real;
      const lie = real === 'big' ? {small:1} : real === 'small' ? {big:1} : {big:.5, small:.5};
      x.p *= (face === 'calm' ? 1 - p.show : 0) + p.show * ((face === honest ? p.tell : 0) + (1 - p.tell) * (lie[face] || 0)) + .01;
    }
  }
  if (history) v.bids.forEach(({seat, n}, index) => {
    if (!seat) return;
    const id = v.cast[seat], persona = S.CAST[id];
    const bids = v.bids.slice(0,index), last = bids.at(-1)?.n;
    const pace = paceOrder.indexOf(history[index]);
    const seen = {...v.seen};
    delete seen[seat];
    for (const x of own) {
      const view = {...v, seat, bids, seen:{...seen, 0:x.key}};
      const dist = S.totals(view, S.belief(view, persona.trust));
      const over = last ? 1 - S.atLeast(dist,last) : 0;
      const mind = story.feeling({type:'bid',over,bluff:S.atLeast(dist,n) < .4}, persona);
      x.p *= story.tempos[id][mind][pace] * .85 + .05;
    }
  });
  const sum = own.reduce((a, x) => a + x.p, 0);
  return own.map(x => ({key:x.key, p:x.p / sum}));
}

function human(style, v, tells, rand, paces) {
  const last = v.bids.at(-1)?.n ?? 0;
  if (style === 'いつも+1') return {type:'bid', n:last + 1};
  if (style === 'でたらめ') return last && rand() < .3 ? {type:'call'} : {type:'bid', n:last + 1 + Math.floor(rand() * 8)};
  const dist = S.totals(v, style === '確率だけ' ? S.belief(v, 0) : infer(v, tells, paces));
  if (last && S.atLeast(dist, last) < .5) return {type:'call'};
  return {type:'bid', n:last ? last + 1 : Math.max(1, Math.round(S.highest(dist, .7) * .7))};
}

function match(style, index) {
  const cast = Object.keys(S.CAST).filter((_, i) => i !== [3,2,0,1][index % 4]);
  const seed = index * 7919 + 13;
  const s = S.create({seed, cast}), rand = S.random(index + 5);
  const persona = seat => S.CAST[s.players[seat].id];
  while (s.phase !== 'over') {
    S.deal(s);
    assert.ok(s.round < s.players.length * S.LIVES);
    if (style === '推理') checkDeck(s);
    const tells = {}, paces = style === '推理と間' ? [] : null;
    for (const seat of S.alive(s).slice(1)) tells[seat] = S.reaction(S.viewFor(s, seat), persona(seat), s.rand);
    while (s.phase === 'bid') {
      assert.ok(s.players[s.turn].lives > 0);
      const v = S.viewFor(s, s.turn);
      const d = s.turn ? story.plan(v, s.rand, seed, s.round) : human(style, v, tells, rand, paces);
      if (d.type === 'call') {
        S.call(s);
        if (style === '推理') checkDeck(s);
      } else {
        assert.ok(d.n > S.lastBid(s) && s.bids.length < 199);
        paces?.push(d.pace);
        S.bid(s, d.n);
      }
    }
  }
  return s.players[0].lives > 0;
}
test('各戦法で300試合を完走し、確率だけ、顔と宣言、さらに間も読む順に優勝が増える', t => {
  const rates = {};
  for (const style of ['推理と間','推理','確率だけ','いつも+1','でたらめ']) {
    let wins = 0;
    for (let i = 0; i < 300; i++) wins += match(style, i);
    rates[style] = wins / 300;
    t.diagnostic(style + 'の優勝 ' + wins + '/300');
  }
  assert.ok(rates['推理と間'] > rates['推理']);
  assert.ok(rates['推理'] > rates['確率だけ']);
  assert.ok(rates['いつも+1'] < .1);
  assert.ok(rates['でたらめ'] < .1);
});
