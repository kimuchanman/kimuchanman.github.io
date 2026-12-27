import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../public/games/dokodakke.html', import.meta.url), 'utf8');
const source = id => html.split(`<script id="${id}">`)[1].split('</script>')[0];
const { S, story } = runInNewContext(source('sim') + source('story') + '\n({ S:Sim, story:Story })');
const numeric = (a,b)=>a-b;
const deck = Array.from({length:36}, (_,i)=>Math.floor(i/3)+1);
const values = s => [
  ...s.dens.flat(), ...s.field.filter(Boolean), ...s.open.map(o=>o.value),
  ...s.groups.flatMap(g=>g.flatMap(n=>[n,n,n]))
].sort(numeric);

test('1〜12が3つずつ。4席に昇順で7つずつ、原っぱに8つ。先手もseedで決まる', () => {
  const starters=new Set();
  for (let seed=1; seed<=50; seed++) {
    const s=S.create(seed);
    starters.add(s.turn);
    assert.deepEqual(s,S.create(seed));
    assert.deepEqual(values(s),deck);
    assert.equal(s.dens.length,4);
    assert.equal(s.field.length,8);
    for (const d of s.dens) {
      assert.equal(d.length,7);
      assert.deepEqual([...d],[...d].sort(numeric));
    }
  }
  assert.equal(starters.size,4);
});

test('同じ端は次の実を掘る。外れたら全ての位置と残数が戻り、手番が移る', () => {
  for (const place of [0,1,6,7]) {
    const s=S.create(123);
    const den=s.dens[place>>1];
    let t=S.dig(S.dig(s,{place}),{place});
    assert.deepEqual(Array.from(t.open,o=>o.value),place%2?[den[6],den[5]]:[den[0],den[1]]);
    if (t.phase==='dig') t=S.dig(t,{place:8+t.field.findIndex(n=>n!==t.open[0].value)});
    const next=S.settle(t);
    assert.deepEqual(next.dens,s.dens);
    assert.deepEqual(next.left,s.left);
    assert.deepEqual(next.field,s.field);
    assert.equal(next.turn,(s.turn+1)%4);
    assert.equal(next.open.length,0);
  }
  const s=S.dig(S.create(10),{place:11});
  assert.throws(()=>S.dig(s,{place:11}));
  const t=S.settle(S.dig(s,{place:8+s.field.findIndex(n=>n && n!==s.open[0].value)}));
  assert.deepEqual(t.field,S.create(10).field);
});

test('7の1組、2組の合計の一の位が7、3組のどれかで勝つ',()=>{
  const pairs=[];
  for (let a=1;a<=12;a++) for (let b=a+1;b<=12;b++) if (a!==7 && b!==7 && S.wins([a,b])) {
    assert.equal(S.wins([b,a]),true);
    pairs.push(a+'+'+b);
  }
  assert.deepEqual(pairs,['1+6','2+5','3+4','5+12','6+11','8+9']);
  for (let n=1;n<=12;n++) {
    assert.equal(S.wins([n]),n===7);
    if (n!==7) assert.equal(S.wins([n,7]),true);
  }
  assert.equal(S.wins([]),false);
  assert.equal(S.wins([1,12,3]),true);
  assert.deepEqual([...S.partners([[5],[],[],[]],0)],[2,7,12]);
  assert.deepEqual([...S.partners([[5],[2],[],[]],0)],[7,12]);
  assert.deepEqual([...S.partners([[10],[],[],[]],0)],[7]);
  assert.equal(story.ending({winner:0,groups:[[4,7]]}).reason,'7 の組をそろえた！');
  assert.deepEqual([...S.partners([[],[1,3],[],[]],1)],[]);
  assert.equal(story.ending({winner:0,groups:[[5,12]]}).reason,'5 と 12 を足して 17！');
  for (const [groups,won] of [[[1],false],[[5],true],[[1,8],true]]) {
    let s=S.create(17);
    s.groups[s.turn]=[...groups];
    s.field.splice(0,3,12,12,12);
    const seat=s.turn;
    for (const place of [8,9,10]) s=S.dig(s,{place});
    assert.equal(s.phase,'match');
    const next=S.settle(s);
    assert.deepEqual([...next.groups[seat]],[...groups,12]);
    assert.equal(next.winner,won?seat:null);
    assert.ok(next.field.slice(0,3).every(n=>n===null));
  }
});

test('他席と原っぱの伏せた実を変えても、公開した実が同じなら判断・記憶・間・声は同じ',()=>{
  for (let seed=1;seed<=60;seed++) {
    let a=S.create(seed);
    a.turn=seed%3+1;
    const b=S.create(seed);
    b.turn=a.turn;
    for (const s of [a,b]) {
      s.memory[s.turn]={0:2,29:6,31:4,34:9};
    }
    [b.dens[0],b.dens[1+a.turn%3]]=[b.dens[1+a.turn%3],b.dens[0]];
    b.field.splice(2,6,...b.field.slice(2).reverse());
    const next=s=>{
      const t=S.dig(S.dig(s,{place:8}),{place:9});
      if (t.phase!=='miss') return;
      const u=S.settle(t);
      return {...u,turn:s.turn};
    };
    const x=next(a),y=next(b);
    if (!x) continue;
    assert.deepEqual(x.memory,y.memory);
    for (const [p,q] of [[x,y],[S.dig(x,{place:8}),S.dig(y,{place:8})]]) {
      assert.deepEqual(S.view(p),S.view(q));
      const move=S.decide(S.view(p)), other=S.decide(S.view(q));
      assert.deepEqual(move,other);
      assert.deepEqual(story.plan(p.turn,move,p.open.length),story.plan(q.turn,other,q.open.length));
    }
  }
});

test('公開した原っぱの位置だけを覚え、隣への取り違えと忘却を記録する',()=>{
  const s=S.create(1);
  s.profiles[1]={...S.animals[1],forget:0,swap:1};
  s.profiles[2]={...S.animals[2],forget:1,swap:0};
  const miss=(state,a,b)=>S.settle(S.dig(S.dig(state,{place:a}),{place:b}));
  const t=miss(s,9,14);
  assert.equal(t.memory[1][29],s.field[1]);
  assert.equal(Object.keys(t.memory[1]).length,2);
  assert.equal(Object.keys(t.memory[2]).length,0);
  const next=miss(t,14,15);
  assert.equal(next.memory[1][29],undefined);
  assert.equal(next.memory[1][28]??next.memory[1][30],s.field[1]);
  assert.equal(next.records[1].mixed,1);
  assert.match(story.secret(next,1),/隣と混同 1回/);
  assert.equal(next.memory[0][29],s.field[1]);
});

test('3つ目の予告は長く、早送りでも数字を600ms以上見せる',()=>{
  const move={place:4,mind:'guess',bluff:true};
  const plan=n=>story.plan(2,move,n).at(-1);
  assert.ok(plan(2).ms>plan(1).ms && plan(2).min>plan(1).min);
  assert.equal(story.plan(2,move,0)[0].mood,'sure');
  assert.equal(plan(0).line,'キツネが 自分の「小さい実」を掘るよ');
  assert.equal(story.plan(1,{...move,place:7},0).at(-1).line,'リスが ウサギの「大きい実」を掘るよ');
  assert.equal(story.plan(3,{...move,place:12},0).at(-1).line,'ウサギが 原っぱの「か」を掘るよ');
  const s=S.dig(S.create(7),move);
  const cues=story.reveal(s);
  assert.deepEqual(Array.from(cues,c=>c.step),['lift','number','react']);
  assert.ok(cues[1].min>=600);
});

function play(seed,profile) {
  let s=S.create(seed,profile);
  while (s.winner===null) {
    assert.ok(s.turns<300,`seed=${seed}`);
    s=s.phase==='dig' ? S.dig(s,S.decide(S.view(s))) : S.settle(s);
    const total=s.dens.reduce((n,d)=>n+d.length,0)+s.field.filter(Boolean).length
      +s.open.length+s.groups.reduce((n,g)=>n+3*g.length,0);
    assert.equal(total,36);
  }
  assert.ok(S.wins(s.groups[s.winner]));
  assert.deepEqual(values(s),deck);
  return s;
}

test('1000試合ずつ全手で36個を維持。記憶がいいほど勝率が上がる',()=>{
  function series(name,profile) {
    const wins=[0,0,0,0], turns=[];
    for (let seed=1;seed<=1000;seed++) {
      const s=play(seed,profile);
      wins[s.winner]++;
      turns.push(s.turns);
    }
    turns.sort(numeric);
    const median=(turns[499]+turns[500])/2;
    console.log(`${name} 1000試合 手番中央値 ${median} 最大 ${turns.at(-1)} 勝率 `+
      wins.map((n,i)=>story.names[i]+' '+n/10+'%').join(' / '));
    assert.ok(median>=12 && median<=40);
    return wins;
  }
  const [,squirrel,fox,rabbit]=series('人もキツネと同じ記憶',S.animals[2]);
  assert.ok(squirrel>fox && fox>rabbit);
  const [none]=series('人は記憶なし',S.novice);
  const [all]=series('人は完全な記憶',S.perfect);
  assert.ok(all>none+150);
});

test('種明かしは実際に覚えて当てた回数、取り違え、顔が逆だった回数だけを伝える',()=>{
  let s=S.create(27);
  const facts=s.records.map(()=>[0,0,0]);
  while (s.winner===null) {
    if (s.phase==='dig') {
      const move=S.decide(S.view(s));
      const t=S.dig(s,move);
      if (move.recall && t.open.at(-1).value===move.value) facts[s.turn][0]++;
      if (!s.open.length) for (let i=1;i<=3;i++) {
        if (t.tells[i].jump!==t.dens[i].includes(t.open[0].value)) facts[i][2]++;
      }
      s=t;
    } else s=S.settle(s);
  }
  for (let i=1;i<=3;i++) {
    const [hits,,lies]=facts[i];
    const swaps=s.records[i].mixed;
    assert.equal(story.secret(s,i),`覚えて正解 ${hits}回・隣と混同 ${swaps}回・顔が逆 ${lies}回`);
  }
});
