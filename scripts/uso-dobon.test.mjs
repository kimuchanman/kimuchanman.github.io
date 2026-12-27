import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../public/games/uso-dobon.html', import.meta.url), 'utf8');
const source = id => html.split(`<script id="${id}">`)[1].split('</script>')[0];
const {S,story}=runInNewContext(source('sim')+source('story')+'\n({S:Sim,story:Story})');
const fixed=()=>0;
const start=()=>S.create(fixed);
function challenge(die=1,claim=4,s=start()) {
  return S.vote(S.declare({...s,die},claim,.9),true);
}
function trust(s,n) {
  let t=S.declare(s,n,.9);
  while(t.phase==='vote') t=S.vote(t,false);
  return t;
}
test('4人が手前に1個ずつ、手持ちは6個。6面のうち×は2面',()=>{
  const s=start();
  assert.equal(s.players.length,4);
  assert.ok(s.players.every(p=>p.pos===0 && p.stock===6));
  const dice=Array.from({length:6},(_,i)=>S.create(()=>(i+.5)/6).die);
  assert.deepEqual(dice,[1,2,3,4,'×','×']);
  for(const n of [0,5,1.2,'×']) assert.throws(()=>S.declare(s,n,.2));
});
test('順番に信じる。最初の疑いで締め切り、うそなら疑った人が進む',()=>{
  const s=S.declare({...start(),die:'×'},3,.9);
  assert.deepEqual([...s.queue],[1,2,3]);
  const t=S.vote(S.vote(s,false),true);
  assert.equal(t.caller,2);
  assert.throws(()=>S.vote(t,true));
  const r=S.settle(t,fixed);
  assert.equal(r.players[2].pos,3);
  assert.equal(r.players[2].found,1);
  assert.equal(r.players[0].caught,1);
  assert.equal(r.players[0].stock,5);
  assert.equal(r.players[0].pos,0);
  assert.equal(r.turn,1);
  assert.equal(s.players[0].stock,6);
});
test('本当なら疑った人が落ちる。振った人が進む',()=>{
  const s=S.settle(challenge(4,4),fixed);
  assert.equal(s.players[0].pos,4);
  assert.equal(s.players[0].honest,1);
  assert.equal(s.players[1].fallen,1);
  assert.equal(s.players[1].stock,5);
  assert.equal(s.players[1].pos,0);
});
test('全員が信じると目を公開せず進む。うそは種明かしだけで数える',()=>{
  const s=trust(start(),4);
  assert.equal(S.outcome(s).exposed,false);
  const t=S.settle(s,fixed);
  assert.equal(t.players[0].pos,4);
  assert.equal(t.players[0].caught,0);
  assert.equal(t.lies[0],1);
  assert.ok(!('lies' in S.view(t,1)));
});
test('宣言した数だけ進み、手番と判定順は同じ向きに一周する',()=>{
  for(const n of [1,2,3,4]) {
    let s=S.settle(challenge('×',n),fixed);
    assert.equal(s.players[1].pos,n);
    assert.deepEqual([...s.queue],[2,3,0]);
    for(const seat of [1,2,3]) {
      assert.equal(s.turn,seat);
      s=S.settle(trust(s,n),fixed);
      assert.equal(s.players[seat].pos,seat===1?2*n:n);
    }
    assert.equal(s.turn,0);
  }
});
test('8でまだ橋、9以上で上陸。得点は全員の上陸順で加算、3個目で即勝利',()=>{
  const s=start();
  s.players[0].pos=4;
  const t=S.settle(trust(s,4),fixed);
  assert.equal(t.players[0].pos,8);
  assert.equal(S.nextPoints(t.players),1);
  t.players[1].pos=8;
  const u=S.settle(trust(t,3),fixed);
  assert.equal(u.players[1].points,1);
  assert.equal(S.nextPoints(u.players),2);
  assert.equal(u.players[1].pos,0);
  assert.equal(u.players[1].stock,5);
  Object.assign(u.players[2],{pos:8,stock:4,landed:2,points:5});
  const end=S.settle(trust(u,4),fixed);
  assert.equal(end.phase,'end');
  assert.equal(end.players[2].points,9);
  assert.deepEqual([...end.winners],[2]);
});
function retire(p,landed=0,points=0) {
  Object.assign(p,{stock:0,pos:null,landed,points,fallen:7-landed});
}
test('駒切れは両方の番を飛ばし、残り1人で終了。渡った数より数字の合計を優先',()=>{
  const s=start();
  retire(s.players[1],2,3);
  retire(s.players[3],1,4);
  const t=S.settle(trust(s,1),fixed);
  assert.equal(t.turn,2);
  assert.deepEqual([...t.queue],[0]);
  Object.assign(t.players[0],{stock:0,fallen:5,landed:1,points:3});
  const end=S.settle(S.vote(S.declare(t,t.die,.9),true),fixed);
  assert.equal(end.phase,'end');
  assert.deepEqual([...end.winners],[3]);
});
test('同時に最後の2個が上陸と落下。数字の合計で決め、同点は同時優勝',()=>{
  const s=start();
  retire(s.players[2],1,1);
  retire(s.players[3]);
  Object.assign(s.players[0],{stock:0,fallen:6});
  Object.assign(s.players[1],{stock:0,pos:5,fallen:6});
  const end=S.settle(challenge(1,4,s),fixed);
  assert.ok(end.players.every(p=>!S.left(p)));
  assert.deepEqual([...end.winners],[1]);
  retire(s.players[2]);
  assert.deepEqual([...S.winners(s.players.map(p=>({...p,stock:0,pos:null})))],[0,1,2,3]);
});
test('表情と公開情報を固定すると、隠れた目や未公開のうそは判定に影響しない',()=>{
  const t=S.settle(trust(start(),4),fixed);
  const s=S.declare(t,3,.99);
  assert.equal(S.view(s,1).die,s.die);
  for(const seat of s.queue) {
    const seen=S.view(s,seat);
    assert.equal(seen.die,null);
    for(const die of ['×',1,2,3,4]) {
      const v=S.view({...s,die,lies:[2,4,5,6]},seat);
      assert.deepEqual(v,seen);
      assert.deepEqual(S.consider(v,.42),S.consider(seen,.42));
    }
  }
});
test('アクションの前に間を置き、公開、判定、ドボン、移動、上陸の順に見せる',()=>{
  const s=start();
  s.players[1].pos=6;
  const called=challenge('×',3,s);
  const cues=story.resolve(called);
  assert.deepEqual(Array.from(cues,c=>c.step),['wait','reveal','judge','splash','move','land']);
  assert.ok(cues.every(c=>c.ms>=1000));
  assert.match(cues[1].line,/×/);
  assert.equal(cues[3].actor,0);
  assert.equal(cues[4].actor,1);
  assert.match(cues[5].detail,/＋1点/);
  const safe=story.resolve(trust({...s,die:'×'},4));
  assert.deepEqual(Array.from(safe,c=>c.step),['safe','move']);
  assert.ok(safe.every(c=>!(c.line+c.detail).includes('×')));
});
test('通常の間を取り、早送りでも出た目と落ちる人を各600ms以上見せる',()=>{
  const vote=S.declare(start(),2,.8);
  const [wait,reveal,judge]=story.resolve(S.vote(vote,true));
  const say=story.announced(vote), trust=story.decision(S.vote(vote,false),1);
  assert.deepEqual([say,trust,wait,reveal,judge].map(c=>story.duration(c,false)),[1400,1000,1600,2000,1900]);
  for(const c of [reveal,judge]) {
    assert.ok(story.duration(c,true)>=600);
    assert.ok(story.duration(c,true)<story.duration(c,false));
  }
});
test('3匹とも癖が出るのはうそのときに多く、本当でも出る。考える間にも差がある',()=>{
  const s=start();
  const counts=new Set();
  for(const turn of [1,2,3]) {
    const actor={...s,turn,die:2};
    const frequency=n=>Array.from({length:100},(_,k)=>S.declare(actor,n,k/100)).filter(t=>t.tell).length;
    const lie=frequency(1);
    assert.ok(frequency(2)>0 && frequency(2)<lie && lie<100);
    actor.players[turn].caught++;
    assert.ok(frequency(1)<lie && frequency(1)>frequency(2));
    counts.add(lie);
    assert.ok(story.planning(S.declare(actor,1,0)).ms>story.planning(S.declare(actor,1,.99)).ms);
  }
  assert.equal(counts.size,3);
});
test('疑う前に宣言、残数、位置、公開記録を表示して目は伏せる',()=>{
  const s=S.settle(trust(start(),1),fixed);
  Object.assign(s.players[1],{pos:5,caught:2,honest:1});
  const vote=S.declare({...s,die:'×'},3,.8);
  const cue=story.ask(vote,true);
  assert.match(cue.line,/シロクマ「3/);
  assert.match(cue.detail,/残り7個.*5マス目.*うそ2回.*本当1回/);
  assert.doesNotMatch(cue.line+cue.detail+cue.hint,/×/);
});
function readOpponent(v) {
  const me=v.players[0], other=v.players[v.turn];
  const chance=Math.max(.03,Math.min(.97,S.suspicion(v)+(v.tell ? .21 : -.16)));
  const gain=v.claim+other.pos*.36+(me.pos+v.claim>=9?3:0)+(other.pos+v.claim>=9?2:0);
  const loss=3+me.pos+4/S.left(me);
  return chance*gain>(1-chance)*loss+.35*(v.queue.length-1);
}
function humanClaim(strategy,v,rand) {
  if(strategy==='正直') return v.die==='×'?1:v.die;
  if(strategy==='毎回4') return 4;
  const bid=S.bid(v,rand);
  return strategy==='読み合い' && v.die!=='×' ? v.die : bid;
}
function humanCall(strategy,v,rand) {
  if(strategy==='疑わない') return false;
  if(strategy==='読み合い') return readOpponent(v);
  return S.consider(v,rand()).doubt;
}
function simulate(strategy,count) {
  const stats=Array.from({length:4},()=>({rolls:0,lies:0,votes:0,calls:0,bluffs:0,fours:0}));
  const wins=[0,0,0,0];
  let total=0,longest=0,firstCalls=0,repeatCalls=0;
  for(let seed=1;seed<=count;seed++) {
    const rand=S.random(Math.imul(seed,2654435761));
    let s=S.create(rand);
    while(s.phase!=='end') {
      if(s.round>120) assert.fail('手番が進みすぎた '+seed);
      const v=S.view(s,s.turn), st=stats[s.turn];
      const n=s.turn ? S.bid(v,rand) : humanClaim(strategy,v,rand);
      st.rolls++;
      if(n===4) st.fours++;
      if(n!==s.die) {
        st.lies++;
        if(s.die!=='×') st.bluffs++;
      }
      s=S.declare(s,n,rand());
      while(s.phase==='vote') {
        const seat=s.queue[0], record=stats[seat];
        const voter=S.view(s,seat);
        const call=seat ? S.consider(voter,rand()).doubt : humanCall(strategy,voter,rand);
        record.votes++;
        if(call) record.calls++;
        s=S.vote(s,call);
      }
      if(!s.turn && s.caller!==null) {
        if(v.players[0].bids[3]===0) firstCalls++;
        else repeatCalls++;
      }
      s=S.settle(s,rand);
      for(const p of s.players) {
        if(p.stock<0 || p.pos>8 || S.left(p)+p.landed+p.fallen!==7) assert.fail('駒の数が違う '+seed);
      }
    }
    for(const i of s.winners) wins[i]+=1/s.winners.length;
    total+=s.round;
    longest=Math.max(longest,s.round);
  }
  const pct=(x,y)=>(100*x/y).toFixed(1)+'%';
  console.log(strategy,count+'試合 勝率',wins.map((w,i)=>story.names[i]+pct(w,count)).join(' '),'平均',(total/count).toFixed(1),'手 最長',longest,'手');
  if(strategy==='毎回4') {
    console.log('4を疑われた率 初回',pct(firstCalls,count),'2回目以降',pct(repeatCalls,stats[0].rolls-count),'うそ率',pct(stats[0].lies,stats[0].rolls));
  }
  return {rates:wins.map(n=>n/count),stats:stats.slice(1).map(p=>({
    lie:p.lies/p.rolls,call:p.calls/p.votes,four:p.fours/p.rolls,bluffs:p.bluffs
  }))};
}
for(const strategy of ['正直','毎回4','疑わない','読み合い']) {
  test(strategy+'で2,000試合の勝率、性格の差、駒数、終了を確認',()=>{
    const {rates,stats}=simulate(strategy,2000);
    console.log('うそ率／疑う率／4の宣言率',stats.map((p,i)=>story.names[i+1]+' '+[p.lie,p.call,p.four].map(x=>Math.round(x*100)+'%').join('/')).join(' '));
    assert.ok(strategy==='読み合い' ? rates[0]>.30 : rates[0]<=.35);
    assert.ok(rates.slice(1).every(rate=>rate>=.12));
    const [bear,walrus,seal]=stats;
    assert.ok(walrus.lie>bear.lie+.1 && walrus.four>bear.four+.05);
    assert.ok(seal.call>bear.call+.1);
    assert.ok(stats.every(p=>p.bluffs>0));
  });
}
