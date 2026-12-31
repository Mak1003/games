// Deterministic, shared rules. Only the server's position is used for room moves.
// Empty squares are 0, sides are 1/2 and crowned checkers are 3/4.
import {duels, openDuel, choices, playDuel, pickDuel} from '../minis/duels.js';
export const games=[...duels,'checkers','reversi','gomoku','dots-and-boxes'];
export const sides={
  ...Object.fromEntries(duels.map(id=>[id,['Mint','Violet']])),
  chess:['White','Black'],'four-in-a-row':['Gold','Coral'],
  sudoku:['Mint','Violet'],minesweeper:['Mint','Violet'],
  checkers:['Ruby','Ice'],reversi:['Ink','Pearl'],gomoku:['Amber','Jade'],'dots-and-boxes':['Cyan','Pink']
};
export const owner=value=>value?(value-1)%2:-1;
const range=n=>Array.from({length:n},(_,i)=>i);
const axes=[[1,0],[0,1],[1,1],[1,-1]];
const directions=axes.flatMap(([x,y])=>[[x,y],[-x,-y]]);
const index=(x,y,n)=>x>=0&&y>=0&&x<n&&y<n?y*n+x:-1;
const step=(i,[x,y],n,d=1)=>index(i%n+x*d,Math.floor(i/n)+y*d,n);
export function position(id) {
  if(duels.includes(id))return openDuel(id);
  if(!games.includes(id))return null;
  const size=id==='gomoku'?11:id==='dots-and-boxes'?9:8;
  const cells=Array(size*size).fill(0);
  if(id==='checkers')cells.forEach((_,i)=>{
    const y=Math.floor(i/8);
    if((i+y)%2)cells[i]=y<3?2:y>4?1:0;
  });
  if(id==='reversi'){
    cells[27]=cells[36]=2;
    cells[28]=cells[35]=1;
  }
  return {id,size,cells,turn:0,winner:null,chain:null,quiet:0,line:[]};
}
export function scores(p){
  if(p.points)return p.points;
  const result=[0,0];
  p.cells.forEach((v,i)=>{
    if(v && (p.id!=='dots-and-boxes'||isBox(i)))result[owner(v)]++;
  });
  return result;
}
function compare(p){
  const [a,b]=scores(p);
  p.winner=a===b?-1:a>b?0:1;
}
function jumps({cells,chain,turn}){
  const steps=[],captures=[];
  cells.forEach((v,i)=>{
    if(owner(v)!==turn || (chain!==null&&i!==chain))return;
    for(const dir of directions){
      if(!dir[0]||!dir[1]||(v<=2 && dir[1]!== (turn?1:-1)))continue;
      const mid=step(i,dir,8),to=step(i,dir,8,2);
      if(cells[mid]===0 && chain===null)steps.push(i*64+mid);
      if(owner(cells[mid])===1-turn && cells[to]===0)captures.push(i*64+to);
    }
  });
  return captures.length?captures:steps;
}
function flips({cells,turn},i){
  const flipped=[];
  for(const dir of directions){
    let j=step(i,dir,8);
    const row=[];
    while(cells[j]===2-turn){row.push(j);j=step(j,dir,8);}
    if(cells[j]===1+turn)flipped.push(...row);
  }
  return flipped;
}
export const isBox=i=>i%9%2===1 && Math.floor(i/9)%2===1;
const boxes=i=>[i-1,i+1,i-9,i+9].filter(j=>j>=0&&j<81&&isBox(j));
const filled=(cells,j)=>[j-1,j+1,j-9,j+9].filter(i=>cells[i]).length;
export function legal(p){
  if(p.points)return choices(p);
  if(p.winner!==null)return [];
  if(p.id==='checkers')return jumps(p);
  return range(p.cells.length).filter(i=>!p.cells[i] &&
    (p.id==='reversi'?flips(p,i).length:p.id==='dots-and-boxes'?i%2:true));
}
function line(p,i,dir,side){
  const result=[i];
  for(const d of [-1,1]){
    for(let j=step(i,dir,p.size,d);p.cells[j]===side+1;j=step(j,dir,p.size,d)){
      if(d===1)result.push(j);else result.unshift(j);
    }
  }
  return result;
}
// Checkers encodes source * 64 + destination. Other moves are a single index.
export function advance(p,m){
  if(p.points)return playDuel(p,m);
  if(!Number.isInteger(m)||!legal(p).includes(m))return false;
  const {cells,turn,id}=p;
  if(id==='checkers'){
    const from=Math.floor(m/64),to=m%64;
    const capture=Math.abs(to-from)>9;
    const crown=cells[from]<=2 && (to<8||to>=56);
    cells[to]=cells[from]+(crown?2:0);
    cells[from]=0;
    p.chain=null;
    p.quiet=capture||crown?0:p.quiet+1;
    if(capture){
      cells[(to+from)/2]=0;
      if(!crown){
        p.chain=to;
        if(jumps(p).length)return true;
        p.chain=null;
      }
    }
    p.turn=1-turn;
    if(!jumps(p).length)p.winner=turn;
    else if(p.quiet>=80)p.winner=-1;
  }else if(id==='reversi'){
    for(const j of flips(p,m))cells[j]=turn+1;
    cells[m]=turn+1;
    p.turn=1-turn;
    if(!legal(p).length){
      p.turn=turn;
      if(!legal(p).length)compare(p);
    }
  }else if(id==='gomoku'){
    cells[m]=turn+1;
    p.line=axes.map(d=>line(p,m,d,turn)).find(row=>row.length>=5)||[];
    if(p.line.length)p.winner=turn;
    else if(cells.every(Boolean))p.winner=-1;
    p.turn=1-turn;
  }else{
    cells[m]=turn+1;
    const made=boxes(m).filter(j=>filled(cells,j)===4);
    for(const j of made)cells[j]=turn+1;
    if(!made.length)p.turn=1-turn;
    if(!legal(p).length)compare(p);
  }
  return true;
}

// Finish forced continuations of the same turn, never a new player's opening.
// Keep the path so a complete jump sequence can animate as one player action.
export function playTurn(p,move){
  const side=p.turn;
  if(!advance(p,move))return false;
  p.followUps=[];
  while(p.winner===null && p.turn===side){
    const options=legal(p);
    if(options.length!==1)break;
    advance(p,options[0]);
    p.followUps.push(options[0]);
  }
  return true;
}

// A local opponent. No random choices enter the shared room position.
export function choose(p){
  if(p.points)return pickDuel(p);
  function value(m){
    if(p.id==='dots-and-boxes'){
      return boxes(m).reduce((s,j)=>s+[0,1,-10,100][filled(p.cells,j)],0);
    }
    if(p.id==='reversi'){
      const corner=[0,7,56,63].includes(m);
      const danger=[1,6,8,9,14,15,48,49,54,55,57,62].includes(m);
      return flips(p,m).length+(corner?100:danger?-10:0);
    }
    if(p.id==='gomoku'){
      const heat=side=>axes.reduce((v,d)=>{
        const n=line(p,m,d,side).length;
        return v+(n>=5?100000:10**n);
      },0);
      return heat(p.turn)+.9*heat(1-p.turn)-Math.hypot(m%11-5,Math.floor(m/11)-5);
    }
    const next={...p,cells:p.cells.slice()};
    advance(next,m);
    if(next.winner===p.turn)return 100;
    const risk=next.turn!==p.turn && legal(next).some(v=>Math.abs(Math.floor(v/64)-v%64)>9);
    return (next.chain!==null?8:0)+(next.cells[m%64]>2?4:0)-(risk?6:0);
  }
  return legal(p).map(m=>({m,v:value(m)+Math.random()})).sort((a,b)=>b.v-a.v)[0]?.m;
}
