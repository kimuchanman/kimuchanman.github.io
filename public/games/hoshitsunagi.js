'use strict'
const $ = id => document.getElementById(id)
const names = ['空','桃','金','緑']
const colors = ['#68d5ff','#ff90af','#ffca62','#63e1ae']
const homes = [0,14,224,210]
const shapes = ['111/010','1111','11/11','110/011','100/111','111/101','100/100/111','010/111/010','11/11/10','111','10/11','1'].map(pattern =>
  pattern.split('/').flatMap((row,y)=>[...row].flatMap((v,x)=>v==='1'?[[x,y]]:[])))
function transform(shape,flip=false){
  const points=shape.map(([x,y])=>flip?[-x,y]:[-y,x])
  const left=Math.min(...points.map(p=>p[0])), top=Math.min(...points.map(p=>p[1]))
  return points.map(([x,y])=>[x-left,y-top]).sort(([x,y],[a,b])=>y-b||x-a)
}
const variants=shapes.map(shape=>{
  const unique=new Map()
  for(let i=0;i<8;i++){
    unique.set(JSON.stringify(shape),shape)
    shape=transform(shape)
    if(i===3) shape=transform(shape,true)
  }
  return [...unique.values()]
})
const cells=Array.from({length:225},(_,n)=>{
  const cell=document.createElement('div')
  cell.onclick=()=>{
    if(board[n]>=0&&board[n]!==turn){showHand(board[n]);return}
    if(human()){anchor=n;preview()}
  }
  $('board').append(cell)
  return cell
})
const seats=names.map((name,i)=>{
  const label=document.createElement('label')
  label.style.color=colors[i]
  label.innerHTML=name+'<select><option>人間</option><option>CPU（ふつう）</option><option>CPU（つよい）</option><option>CPU（さいきょう）</option></select>'
  $('seats').append(label)
  return label.lastChild
})
let board,players,turn,round,selected,shape,anchor,last,moves,timer,paused,ended,speed,hintIndex
const current=()=>players[turn]
const human=()=>!ended&&!current().cpu
const at=(x,y)=>x<0||x>=15||y<0||y>=15?-1:y*15+x
function position(piece,n){
  return piece.map(([x,y])=>at(n%15+x-piece[0][0],Math.floor(n/15)+y-piece[0][1]))
}
function legal(points){
  let linked=false
  for(const n of points){
    if(n<0||board[n]!==-1)return false
    const x=n%15,y=Math.floor(n/15)
    const own=(a,b)=>board[at(a,b)]===turn
    if(own(x+1,y)||own(x-1,y)||own(x,y+1)||own(x,y-1))return false
    if(own(x+1,y+1)||own(x-1,y+1)||own(x+1,y-1)||own(x-1,y-1))linked=true
  }
  return current().used.size?linked:points.includes(homes[turn])
}
const placements=variants.map((forms,id)=>{
  const list=[]
  for(const form of forms)for(let n=0;n<225;n++){
    const points=position(form,n)
    if(!points.includes(-1))list.push({id,form,n,points})
  }
  return list
})
function options(player=turn){
  const used=players[player].used
  const state=new Uint8Array(225)
  for(let n=0;n<225;n++){
    if(board[n]!==-1||neighbors[n].edges.some(i=>board[i]===player))state[n]=2
    else if(used.size?neighbors[n].corners.some(i=>board[i]===player):n===homes[player])state[n]=1
  }
  const possible=[]
  placements.forEach((list,id)=>{
    if(used.has(id))return
    for(const move of list){
      let mask=0
      for(const n of move.points){
        mask|=state[n]
        if(mask>=2)break
      }
      if(mask===1)possible.push(move)
    }
  })
  return possible
}
function value(move){
  return move.points.reduce((sum,n)=>sum+1
    -(Math.abs(n%15-7)+Math.abs(Math.floor(n/15)-7))*.035,Math.random()*.8)
}
const neighbors=cells.map((_,n)=>{
  const x=n%15,y=Math.floor(n/15)
  return {
    edges:[at(x-1,y),at(x+1,y),at(x,y-1),at(x,y+1)].filter(i=>i>=0),
    corners:[at(x-1,y-1),at(x+1,y-1),at(x-1,y+1),at(x+1,y+1)].filter(i=>i>=0)
  }
})
function canExtend(n,player){
  return board[n]===-1&&neighbors[n].corners.some(i=>board[i]===player)
    &&!neighbors[n].edges.some(i=>board[i]===player)
}
function strategicValue(move){
  const affected=new Set()
  let blocked=0
  for(const n of move.points){
    affected.add(n)
    for(const i of neighbors[n].edges)affected.add(i)
    for(const i of neighbors[n].corners)affected.add(i)
    for(let p=0;p<4;p++)if(p!==turn&&!players[p].out&&canExtend(n,p))blocked++
  }
  let gain=0
  for(const i of affected)if(canExtend(i,turn))gain--
  for(const n of move.points)board[n]=turn
  for(const i of affected)if(canExtend(i,turn))gain++
  for(const n of move.points)board[n]=-1
  return value(move)+gain*.18+blocked*.55
}
function packingScore(depth,limit){
  if(!depth)return 0
  let best=0
  const candidates=options().sort((a,b)=>b.points.length-a.points.length)
  for(const m of candidates.slice(0,limit)){
    for(const n of m.points)board[n]=turn
    current().used.add(m.id)
    const score=m.points.length+packingScore(depth-1,4)
    current().used.delete(m.id)
    for(const n of m.points)board[n]=-1
    best=Math.max(best,score)
    if(best===depth*5)break
  }
  return best
}
function strongestMove(){
  const pressure=new Float64Array(225)
  for(let i=0;i<4;i++){
    if(i===turn||players[i].out)continue
    const replies=options(i)
    const counts=new Uint16Array(shapes.length)
    for(const m of replies)counts[m.id]++
    for(const m of replies){
      const weight=1/counts[m.id]
      for(const n of m.points)pressure[n]+=weight
    }
  }
  let best,high=-Infinity
  for(const move of moves){
    const {points,id}=move
    const denial=points.reduce((sum,n)=>sum+Math.min(2,pressure[n]),0)
    for(const n of points)board[n]=turn
    current().used.add(id)
    const follow=options()
    const pack=current().used.size>=8?packingScore(3,7):0
    current().used.delete(id)
    for(const n of points)board[n]=-1
    const counts=new Uint16Array(shapes.length)
    for(const m of follow)counts[m.id]++
    let potential=0
    counts.forEach((count,i)=>{
      if(count)potential+=shapes[i].length*(.4+.18*Math.log1p(count))
    })
    const distance=points.reduce((s,n)=>s+Math.abs(n%15-7)+Math.abs(Math.floor(n/15)-7),0)
    const area=new Set(follow.flatMap(m=>m.points)).size
    const rating=potential*.45+points.length*5+denial*.45-distance*.12+area*.32+pack*3+Math.random()*.08
    if(rating>high){best=move;high=rating}
  }
  return best
}
function chooseMove(){
  if(current().cpu===3)return strongestMove()
  if(current().cpu===2){
    const ranked=moves.map(move=>({move,v:strategicValue(move)})).sort((a,b)=>b.v-a.v)
    let best=ranked[0]
    let high=-Infinity
    for(const entry of ranked.slice(0,10)){
      const {move,v}=entry
      for(const n of move.points)board[n]=turn
      current().used.add(move.id)
      const follow=options()
      current().used.delete(move.id)
      for(const n of move.points)board[n]=-1
      const flexibility=new Set(follow.map(m=>m.id)).size
      const rating=v+flexibility*1.4+Math.log1p(follow.length)*1.6
      if(rating>high){high=rating;best=entry}
    }
    return best.move
  }
  let best,high=-Infinity
  for(const move of moves){
    const v=value(move)
    if(v>high){high=v;best=move}
  }
  return best
}
function draw(){
  cells.forEach((cell,n)=>{
    const owner=board[n],home=homes.indexOf(n)
    cell.className='cell'+(owner>=0?' tile':'')+(last.includes(n)?' last':'')
    cell.style.setProperty('--c',colors[owner])
    cell.style.color=owner>=0?'#122037':home>=0?colors[home]:'#ffdf89'
    cell.textContent=home>=0&&owner<0?'◆':''
  })
}
function pieceMarkup(piece,markAnchor=false){
  return '<span class="shape">'+piece.map(([x,y],j)=>
    '<i style="grid-area:'+(y+1)+'/'+(x+1)+';'+(markAnchor&&j===0?'outline:2px solid white':'')+'"></i>').join('')+'</span>'
}
function showHand(i){
  if(drag)return
  const remaining=shapes.filter((_,id)=>!players[i].used.has(id))
  $('handTitle').textContent=names[i]+'の持ち駒　残り'+remaining.length+'個'
  $('hand').style.setProperty('--turn',colors[i])
  $('remaining').innerHTML=remaining.map(piece=>'<div>'+pieceMarkup(piece)+'</div>').join('')
  $('hand').showModal()
  schedule()
}
$('scores').onclick=e=>{
  const card=e.target.closest('[data-player]')
  if(card)showHand(Number(card.dataset.player))
}
$('hand').onclose=schedule
function tray(){
  $('tray').innerHTML=''
  shapes.forEach((base,id)=>{
    const button=document.createElement('button')
    button.disabled=current().used.has(id)||!human()
    button.className=id===selected?'selected':''
    button.setAttribute('aria-label','ピース '+(id+1))
    const piece=id===selected?shape:base
    button.innerHTML=pieceMarkup(piece,true)
    button.onpointerdown=e=>beginDrag(e,id,piece)
    button.onclick=()=>{selected=id;shape=piece;anchor=null;preview()}
    $('tray').append(button)
  })
}
let drag=null
function beginDrag(e,id,piece){
  if(!human()||drag||!e.isPrimary||e.button!==0)return
  const button=e.currentTarget
  const blocks=[...button.querySelectorAll('i')]
  const index=Math.max(0,blocks.indexOf(e.target))
  drag={id,piece,index,pointer:e.pointerId,x:e.clientX,y:e.clientY,button}
  button.setPointerCapture(e.pointerId)
  button.onpointermove=moveDrag
  button.onpointerup=finishDrag
  button.onlostpointercapture=button.onpointercancel=finishDrag
}
function moveDrag(e){
  if(!drag||drag.pointer!==e.pointerId)return
  if(!drag.float){
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return
    selected=drag.id
    shape=drag.piece
    drag.float=drag.button.firstChild.cloneNode(true)
    drag.float.id='floating'
    document.body.append(drag.float)
    drag.button.onclick=null
  }
  const [x,y]=shape[drag.index]
  const rect=cells[0].getBoundingClientRect()
  const step=cells[1].getBoundingClientRect().left-rect.left
  const col=Math.round((e.clientX-rect.left-rect.width/2)/step)
  const row=Math.round((e.clientY-rect.top-rect.height/2)/step)
  const n=at(col-x+shape[0][0],row-y+shape[0][1])
  const inside=at(col,row)>=0&&n>=0
  drag.float.style.display=inside?'none':'grid'
  drag.float.style.left=e.clientX-x*14-6+'px'
  drag.float.style.top=e.clientY-y*14-6+'px'
  anchor=inside?n:null
  preview()
  $('msg').textContent=!inside?'盤面にドラッグ':$('place').disabled?'ここには置けません':'離すと確定　+'+shape.length+'点'
}
function finishDrag(e){
  if(!drag||drag.pointer!==e.pointerId)return
  if(e.type==='pointerup')moveDrag(e)
  const active=drag.float
  drag=null
  if(!active)return
  active.remove()
  if(e.type==='pointerup'&&anchor!==null&&legal(position(shape,anchor)))commit()
  else{anchor=null;preview()}
}
function preview(){
  draw()
  if(!drag?.float)tray()
  $('place').disabled=true
  $('msg').textContent=current().used.size?'角がつながる場所を選択':'自分の◆を覆うようにタップ'
  if(anchor===null)return
  const points=position(shape,anchor), valid=legal(points)
  for(const n of points)if(n>=0){
    cells[n].classList.add(valid?'ghost':'bad')
    if(valid)cells[n].style.color='#101a30'
  }
  $('place').disabled=!valid
  $('msg').textContent=valid?'ここに置くと +'+score(points)+'点':'ここには置けません。向きや位置を変更'
}
const score=points=>points.length
let highlight
function recordMove(points){
  const blocked=points.filter(n=>players.some((p,i)=>i!==turn&&!p.out&&canExtend(n,i))).length
  if(highlight && (blocked<highlight.blocked ||
    (blocked===highlight.blocked && points.length<=highlight.points.length)))return
  const snapshot=board.slice()
  for(const n of points)snapshot[n]=turn
  highlight={turn,round,points,blocked,snapshot}
}
function showHighlight(){
  const {turn,round,points,blocked,snapshot}=highlight
  $('actor').textContent='第'+round+'巡　'+names[turn]+'の一手（白枠）'
  $('actor').style.color=colors[turn]
  $('reason').textContent=blocked
    ? '相手が角でつなげる場所を一度に'+blocked+'マス塞ぎました。'
    : '一手で最多の'+points.length+'マスを取りました。'
  $('replay').replaceChildren(...snapshot.map((owner,n)=>{
    const tile=document.createElement('span')
    tile.style.background=colors[owner]||'#20304b'
    if(points.includes(n))tile.className='pick'
    else if(owner>=0)tile.style.opacity='.55'
    return tile
  }))
}
function commit(){
  const points=position(shape,anchor)
  if(!legal(points))return
  recordMove(points)
  for(const n of points)board[n]=turn
  current().used.add(selected)
  current().score+=score(points)
  last=points
  next()
}
function showMove(move){
  selected=move.id
  shape=move.form
  anchor=move.n
  preview()
}
function schedule(){
  clearTimeout(timer)
  if(paused||ended||human()||document.querySelector('dialog[open]'))return
  timer=setTimeout(()=>{
    if(anchor!==null){commit();return}
    const best=chooseMove()
    showMove(best)
    $('msg').textContent=names[turn]+' が選んだ配置　+'+score(best.points)+'点'
    schedule()
  },(anchor===null?850:650)/speed)
}
let turnOrder,turnIndex
function shuffleSeats(){
  const order=players.map((_,i)=>i)
  for(let i=order.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[order[i],order[j]]=[order[j],order[i]]
  }
  return order
}
function next(){
  do{
    turnIndex=(turnIndex+1)%turnOrder.length
    turn=turnOrder[turnIndex]
    if(turnIndex===0)round++
    if(!current().out){
      moves=options()
      current().out=!moves.length
    }
    ended=players.every(p=>p.out)
  }while(!ended&&current().out)
  document.body.style.setProperty('--turn',colors[turn])
  $('scores').innerHTML=turnOrder.map(i=>{
    const p=players[i]
    return '<button data-player="'+i+'" aria-haspopup="dialog" class="score '+(!ended&&i===turn?'active':'')+'" style="--c:'+colors[i]+'">'+
    '<b>'+names[i]+' '+(['人間','ふつう','つよい','さいきょう'][p.cpu])+'</b><span class="row"><strong>'+p.score+'点</strong><small>'+(p.out?'終了 · ':'')+'残'+(shapes.length-p.used.size)+'</small></span></button>'
  }).join('')
  $('count').textContent=ended?'':'第 '+round+' 巡'
  $('controls').hidden=!human()
  $('watch').hidden=human()||ended
  if(ended){
    draw()
    const order=[0,1,2,3].sort((a,b)=>players[b].score-players[a].score)
    $('winner').textContent=order.filter(i=>players[i].score===players[order[0]].score).map(i=>names[i]).join('・')+' の勝利！'
    $('ranking').innerHTML=order.map(i=>'<p style="color:'+colors[i]+'">'+names[i]+'　'+board.filter(p=>p===i).length+'マス ＝ '+players[i].score+'点</p>').join('')
    $('who').textContent=$('winner').textContent
    $('tray').innerHTML=''
    $('msg').innerHTML='<button onclick="document.getElementById(\'result\').showModal()">結果を見る</button>'
    showHighlight()
    $('result').showModal()
    return
  }
  $('who').textContent=names[turn]+(['',' CPU（ふつう）',' CPU（つよい）',' CPU（さいきょう）'][current().cpu])+' の番'
  hintIndex=0
  selected=moves[0].id
  shape=moves[0].form
  anchor=null
  paused=false
  $('pause').textContent='一時停止'
  preview()
  if(!human())$('msg').textContent='置く場所を考えています…'
  schedule()
}
function start(){
  clearTimeout(timer)
  players=seats.map(s=>({cpu:s.selectedIndex,used:new Set(),score:0,out:false}))
  board=Array(225).fill(-1)
  highlight=null
  last=[]
  turnOrder=shuffleSeats()
  turnIndex=-1
  round=0
  speed=1
  $('speed').textContent='速度 ×1'
  next()
}
$('rotate').onclick=()=>{shape=transform(shape);preview()}
$('flip').onclick=()=>{shape=transform(shape,true);preview()}
$('hint').onclick=()=>{
  const same=moves.filter(m=>m.id===selected)
  showMove(same.length?same[hintIndex++%same.length]:moves[0])
}
$('place').onclick=commit
$('pause').onclick=()=>{
  paused=!paused
  $('pause').textContent=paused?'再開':'一時停止'
  schedule()
}
$('speed').onclick=()=>{
  speed=speed===4?1:speed*2
  $('speed').textContent='速度 ×'+speed
  schedule()
}
function preset(humans){seats.forEach((s,i)=>s.selectedIndex=Number(i>=humans))}
$('local').onclick=()=>preset(4)
$('solo').onclick=()=>preset(1)
$('auto').onclick=()=>preset(0)
$('setup').onclick=()=>{
  seats.forEach((s,i)=>s.selectedIndex=Number(players[i].cpu))
  $('settings').showModal()
  schedule()
}
$('rules').onclick=()=>{$('help').showModal();schedule()}
$('settings').onclose=$('help').onclose=schedule
$('start').onclick=()=>{$('settings').close();start()}
$('again').onclick=()=>{$('result').close();seats.forEach((s,i)=>s.selectedIndex=Number(players[i].cpu));start()}
preset(1)
start()
