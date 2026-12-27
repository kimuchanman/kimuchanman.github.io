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

test('5人は昇順に6つずつと原っぱ6か所。全席が先手になる',()=>{
  const starters=new Set();
  for (let seed=1;seed<=50;seed++) {
    const s=S.create(seed,S.perfect,5);
    starters.add(s.turn);
    assert.deepEqual(values(s),deck);
    assert.equal(s.dens.length,5);
    assert.equal(s.field.length,6);
    for (const d of s.dens) {
      assert.equal(d.length,6);
      assert.deepEqual([...d],[...d].sort(numeric));
    }
  }
  assert.equal(starters.size,5);
});

test('5人の各席の両端と原っぱを掘り、外れた実を同じ位置へ戻す',()=>{
  const s=S.create(123,S.perfect,5);
  s.turn=4;
  for (let place=0;place<16;place++) {
    const t=S.dig(s,{place});
    const expected=place<10 ? s.dens[place>>1].at(place%2 ? -1 : 0) : s.field[place-10];
    assert.equal(t.open[0].value,expected);
    assert.equal(t.open[0].id,place<10 ? (place>>1)*6+(place%2 ? 5 : 0) : 30+place-10);
    if (place>=10) assert.throws(()=>S.dig(t,{place}));
    const other=t.field.findIndex(n=>n && n!==expected);
    const next=S.settle(S.dig(t,{place:10+other}));
    assert.deepEqual(next.dens,s.dens);
    assert.deepEqual(next.left,s.left);
    assert.deepEqual(next.field,s.field);
    assert.equal(next.turn,0);
    assert.equal(next.open.length,0);
  }
  assert.throws(()=>S.dig(s,{place:16}));
  assert.equal(story.where(8,s.board),'クマの小さい実');
  assert.equal(story.where(10,s.board),'原っぱの「あ」');
  assert.equal(story.plan(4,{place:9,mind:'sure'},0,s.board)[1].line,'クマが 自分の「大きい実」を掘るよ');
  assert.equal(story.reveal(S.dig(s,{place:15}))[0].line,'クマが 原っぱの「き」を掘るよ');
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

for (const players of [4,5]) test(`${players}人で他席と原っぱの伏せた実を変えても、公開した実が同じなら判断・記憶・間・声は同じ`,()=>{
  const {firstField,fieldOffset}=S.layout(players);
  const tested=new Set();
  for (let seed=1;seed<=60;seed++) {
    const a=S.create(seed,S.perfect,players);
    a.turn=seed%(players-1)+1;
    const b=S.create(seed,S.perfect,players);
    b.turn=a.turn;
    for (const s of [a,b]) {
      s.memory[s.turn]={0:2,[fieldOffset+1]:6,[fieldOffset+3]:4,34:9};
    }
    const otherSeat=1+a.turn%(players-1);
    [b.dens[0],b.dens[otherSeat]]=[b.dens[otherSeat],b.dens[0]];
    b.field.splice(2,b.field.length-2,...b.field.slice(2).reverse());
    const next=s=>{
      const t=S.dig(S.dig(s,{place:firstField}),{place:firstField+1});
      if (t.phase!=='miss') return;
      const u=S.settle(t);
      return {...u,turn:s.turn};
    };
    const x=next(a),y=next(b);
    if (!x) continue;
    tested.add(a.turn);
    assert.deepEqual(x.memory,y.memory);
    for (const [p,q] of [[x,y],[S.dig(x,{place:firstField}),S.dig(y,{place:firstField})]]) {
      assert.deepEqual(S.view(p),S.view(q));
      const move=S.decide(S.view(p)), other=S.decide(S.view(q));
      assert.deepEqual(move,other);
      assert.deepEqual(story.plan(p.turn,move,p.open.length,p.board),story.plan(q.turn,other,q.open.length,q.board));
    }
  }
  assert.equal(tested.size,players-1);
});

test('5人の原っぱで取り違えるのは同じ行の隣だけ。行末と次の行頭は入れ替わらない',()=>{
  for (const [id,neighbor] of [[32,31],[33,34]]) {
    const seen=new Set();
    for (let seed=1;seed<=30;seed++) {
      const s=S.create(seed,S.perfect,5);
      s.profiles[4]={...S.animals[4],forget:0,swap:1};
      s.memory[4][id]=s.field[id-30];
      const t=S.dig(S.dig(s,{place:0}),{place:1});
      const next=S.settle(t);
      const [remembered]=Object.keys(next.memory[4]).map(Number).filter(n=>n>=30);
      seen.add(remembered);
      assert.equal(next.records[4].mixed,Number(remembered===neighbor));
    }
    assert.deepEqual(seen,new Set([id,neighbor]));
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
  assert.equal(story.secret(next,1)[1],1);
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

function play(seed,profile,players) {
  let s=S.create(seed,profile,players);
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

function series(name,profile,players=4) {
  const wins=Array(players).fill(0), turns=[];
  let early=0;
  for (let seed=1;seed<=1000;seed++) {
    const s=play(seed,profile,players);
    wins[s.winner]++;
    if (s.groups[s.winner].length<3) early++;
    turns.push(s.turns);
  }
  turns.sort(numeric);
  const median=(turns[499]+turns[500])/2;
  console.log(`${players}人 ${name} 1000試合 手番中央値 ${median} 最大 ${turns.at(-1)} 3組未満 ${early/10}% 勝率 `+
    wins.map((n,i)=>story.names[i]+' '+n/10+'%').join(' / '));
  assert.ok(median>=12 && median<=40);
  return wins;
}

test('1000試合ずつ全手で36個を維持。記憶がいいほど勝率が上がる',()=>{
  const [,squirrel,fox,rabbit]=series('人もキツネと同じ記憶',S.animals[2]);
  assert.ok(squirrel>fox && fox>rabbit);
  const [none]=series('人は記憶なし',S.novice);
  const [all]=series('人は完全な記憶',S.perfect);
  assert.ok(all>none+150);
});

test('5人で1000試合とも勝者が決まり、記憶がいい順に勝率が高い',()=>{
  const [human,squirrel,fox,rabbit,bear]=series('人は完全な記憶',S.perfect,5);
  assert.ok(human>squirrel && squirrel>fox && fox>bear && bear>rabbit);
});

test('覚えている実のすぐ奥が一番有望なら、手前の実から掘る',()=>{
  const s=S.create(50);
  s.turn=1;
  s.memory[1]={20:11,27:11};
  const move=S.decide(S.view(s));
  assert.equal(move.value,11);
  assert.equal(S.dig(s,move).open[0].value,11);
});

for (const players of [4,5]) test(`${players}人で2個わかっている数字は、先に3個目の予想を掘る。当たれば残りを、外れたら出た数字を追う`,()=>{
  const seen={hit:0,chase:0};
  for (let seed=1;seed<=400;seed++) {
    const s=S.create(seed,S.perfect,players);
    const {fieldOffset,denSize}=s.board;
    s.turn=1;
    const [n]=s.field;
    const pair=s.field.flatMap((value,i)=>value===n ? [i] : []);
    const own=s.dens[1], trio=own.some((value,i)=>value===own[i+2]);
    if (pair.length!==2 || own.includes(n) || trio) continue;
    s.memory[1]={[fieldOffset+pair[0]]:n,[fieldOffset+pair[1]]:n};
    const move=S.decide(S.view(s));
    assert.equal(move.value,undefined,`seed=${seed}`);

    let t=S.dig(s,move);
    const got=t.open[0].value;
    if (got===n) {
      t=S.dig(t,S.decide(S.view(t)));
      t=S.dig(t,S.decide(S.view(t)));
      assert.equal(t.phase,'match');
      seen.hit++;
      continue;
    }
    const twins=t.dens.flatMap((den,i)=>i===1 ? [] : [[den[0],t.left[i]],[den.at(-1),t.left[i]+den.length-1]]
      .filter(([value])=>value===got).map(([,at])=>i*denSize+at));
    if (twins.length!==2) continue;
    for (const id of twins) t.memory[1][id]=got;
    t=S.dig(t,S.decide(S.view(t)));
    t=S.dig(t,S.decide(S.view(t)));
    assert.equal(t.phase,'match');
    seen.chase++;
  }
  console.log(`${players}人 予想が当たった ${seen.hit} 外れて別の数字を追った ${seen.chase}`);
  assert.ok(seen.hit>=5 && seen.chase>=1);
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
    assert.deepEqual([...story.secret(s,i)],[hits,swaps,lies]);
  }
});

test('最後の全公開は配ったときの36個と残りの実に一致し、探していた実の場所を正しく示す',()=>{
  const kinds={two:0,one:0,none:0};
  for (const players of [4,5]) for (let seed=1;seed<=150;seed++) {
    const first=S.create(seed,S.animals[2],players);
    const {denSize,fieldOffset}=first.board;
    const dealt=[...first.dens.flat(),...first.field];
    let s=first;
    const misses=[];
    while (s.winner===null) {
      if (s.phase==='dig') s=S.dig(s,S.decide(S.view(s)));
      else {
        if (s.phase==='miss' && !s.turn) misses.push({value:s.open[0].value,ids:s.open.slice(0,-1).map(o=>o.id)});
        s=S.settle(s);
      }
    }
    assert.deepEqual(JSON.parse(JSON.stringify(s.chases)),JSON.parse(JSON.stringify(misses)));
    const {dens,field}=story.buried(s);
    const all=[...dens.flat(),...field];
    assert.deepEqual(all.map(n=>n.id),dealt.map((_,i)=>i));
    assert.deepEqual(all.map(n=>n.value),dealt);
    dens.forEach((d,i)=>assert.deepEqual(Array.from(d.filter(n=>!n.gone),n=>n.value),[...s.dens[i]]));
    assert.deepEqual(Array.from(field,n=>n.gone?null:n.value),[...s.field]);

    const cues=story.finale(s), found=story.sought(s);
    assert.deepEqual(Array.from(cues.filter(c=>c.step==='unearth'),c=>c.area),Array.from({length:players},(_,i)=>i));
    if (!found) {
      assert.equal(cues.at(-1).step,'unearth');
      kinds.none++;
      continue;
    }
    assert.equal(cues.at(-1).step,'sought');
    for (const id of found.ids) {
      assert.equal(all[id].value,found.value);
      assert.equal(all[id].gone,false);
      assert.ok(id>=denSize);
      const place=id>=fieldOffset ? '「'+story.signs[id-fieldOffset]+'」' : story.names[Math.floor(id/denSize)]+'の巣穴';
      assert.ok(found.line.includes(place));
    }
    const chased=misses.filter(m=>m.value===found.value && !found.ids.some(id=>m.ids.includes(id)));
    assert.ok(chased.length);
    kinds[chased.some(m=>m.ids.length===2)?'two':'one']++;
  }
  console.log('最後に光らせる実',JSON.stringify(kinds));
  assert.ok(Object.values(kinds).every(n=>n>=20));
});
