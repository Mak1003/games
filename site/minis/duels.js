// SPDX-License-Identifier: MIT
// Shared, deterministic move validation for the browser and room server.
export const duels=['hex-current','poison-line','pocket-squares','circuit-clash',
  'crossfire','row-raiders','gravity-trios','knight-lock'];

const range=n=>Array.from({length:n},(_,i)=>i);
const axes=[[1,0],[0,1],[1,1],[1,-1]];
const orth=[[0,1],[0,-1],[1,0],[-1,0]];
const hex=orth.concat([[1,-1],[-1,1]]);
const index=(n,x,y)=>x>=0&&y>=0&&x<n&&y<n?y*n+x:-1;
const walk=(n,i,[x,y],d=1)=>index(n,i%n+x*d,Math.floor(i/n)+y*d);
const nearby=(n,i,dirs=orth)=>dirs.map(d=>walk(n,i,d)).filter(v=>v>=0);
export function openDuel(id){
  const size=id==='hex-current'?7:id==='poison-line'?5:6;
  const cells=Array(size*size).fill(0);
  return {id,size,cells,turn:0,winner:null,line:[],chain:null,points:[0,0],last:-1,
    values:id==='row-raiders'?cells.map((_,i)=>1+(i*17+Math.floor(i/size)*4+i*i*2)%9):null};
}
export function choices(p){
  const {size:n,cells,last,id}=p;
  if(p.winner!==null)return [];
  return range(cells.length).filter(i=>{
    if(cells[i])return false;
    if(id==='gravity-trios')return i+n>=cells.length||cells[i+n]!==0;
    if(last===-1)return true;
    const dx=Math.abs(i%n-last%n),dy=Math.abs(Math.floor(i/n)-Math.floor(last/n));
    if(id==='knight-lock')return dx*dy===2;
    if(id==='row-raiders')return dx*dy===0;
    if(id==='circuit-clash')return nearby(n,i).every(j=>!cells[j]);
    return true;
  });
}
function bridge(p,side){
  const {size:n,cells}=p;
  const lane=i=>side?Math.floor(i/n):i%n;
  const queue=range(n*n).filter(i=>lane(i)===0&&cells[i]===side+1);
  const parent=new Map(queue.map(i=>[i,-1]));
  for(let i of queue){
    if(lane(i)===n-1){
      const line=[];
      for(;i!==-1;i=parent.get(i))line.push(i);
      return line;
    }
    for(const j of nearby(n,i,hex))if(cells[j]===side+1&&!parent.has(j)){
      parent.set(j,i);queue.push(j);
    }
  }
  return [];
}
function square(p,m){
  const {cells,size:n}=p;
  for(let d=1;d<n;d++)for(const x of [-d,d])for(const y of [-d,d]){
    const corner=[m,walk(n,m,[x,0]),walk(n,m,[0,y]),walk(n,m,[x,y])];
    if(corner.every(j=>cells[j]===cells[m]))return corner;
  }
  return [];
}
function triples(p,m){
  const list=[];
  for(const dir of axes)for(let d=-2;d<=0;d++){
    const row=[0,1,2].map(k=>walk(p.size,m,dir,d+k));
    if(row.every(i=>p.cells[i]===p.cells[m]))list.push(row);
  }
  return list;
}
export function playDuel(p,m){
  if(!Number.isInteger(m)||!choices(p).includes(m))return false;
  const {cells,id,turn:t,size:n,points}=p;
  p.last=m;cells[m]=t+1;
  if(id==='hex-current')p.line=bridge(p,t);
  if(id==='pocket-squares')p.line=square(p,m);
  if(id==='crossfire')for(const i of nearby(n,m))if(cells[i])cells[i]=t+1;
  if(id==='row-raiders')points[t]+=p.values[m];
  if(id==='poison-line'||id==='gravity-trios'){
    const lines=triples(p,m);
    p.line=lines.flat();
    points[t]+=id==='gravity-trios'?lines.length:1;
  }else if(!p.values)for(const i of [0,1])points[i]=cells.filter(k=>k===i+1).length;
  p.turn=1-t;
  if(p.line.length&&id!=='gravity-trios')p.winner=id==='poison-line'?1-t:t;
  else if(!choices(p).length){
    if(id==='knight-lock'||id==='circuit-clash')p.winner=t;
    else if(['gravity-trios','crossfire','row-raiders'].includes(id))
      p.winner=points[0]===points[1]?-1:points[0]>points[1]?0:1;
    else p.winner=-1;
  }
  return true;
}
// Evaluate one reply and favour moves that do not give away an immediate win.
export function pickDuel(p){
  const trial=(p,m)=>{
    const next={...p,cells:[...p.cells],points:[...p.points]};
    playDuel(next,m);
    return next;
  };
  const value=q=>q.winner!==null?q.winner===-1?0:q.winner===p.turn?10000:-10000:
    q.points[p.turn]-q.points[1-p.turn];
  let score=-Infinity,best;
  for(const m of choices(p)){
    const q=trial(p,m);
    let v=q.winner!==null?value(q):Math.min(...choices(q).map(j=>value(trial(q,j))));
    if(p.id==='hex-current')v+=nearby(p.size,m,hex).filter(i=>p.cells[i]===p.turn+1).length*.1;
    v+=Math.random()*.06;
    if(v>score){score=v;best=m;}
  }
  return best;
}
