// SPDX-License-Identifier: MIT
export const groups=['coconut-bank','market-mix','island-rush','last-lantern'];
const offer=rng=>({kind:rng(3),value:1+rng(5)});
export function setup(p,rng){
  p.group=true;
  p.scores=Array(p.size).fill(0);
  if(p.game==='coconut-bank')p.pot=0;
  if(p.game==='last-lantern')p.rows=[5+rng(3),7+rng(4),9+rng(5)];
  if(p.game==='market-mix'){
    p.fruit=p.scores.map(()=>[0,0,0]);
    p.offers=p.fruit[0].map(()=>offer(rng));
  }
  if(p.game==='island-rush'){
    p.values=Array.from({length:36},()=>1+rng(9));
    p.land=Array(36).fill(-1);
    [0,35,5,30].slice(0,p.size).forEach((v,i)=>{p.land[v]=i;p.values[v]=0;});
  }
  return p;
}
export function options(p){
  if(p.winner!==null)return [];
  if(p.rows)return p.rows.flatMap((n,i)=>Array.from({length:Math.min(3,n)},(_,j)=>i*3+j));
  if(p.offers)return [0,1,2];
  if(p.land){
    const free=p.land.flatMap((v,i)=>v<0?[i]:[]);
    const coast=free.filter(i=>[i-6,i+6,i%6?i-1:-1,i%6<5?i+1:-1].some(j=>p.land[j]===p.turn));
    return coast.length?coast:free;
  }
  return p.pot?['roll','bank']:['roll'];
}
export function take(p,m,rng,next,best){
  if(!options(p).includes(m))return false;
  const seat=p.turn;
  p.last={seat,event:'take',m};
  if(p.rows){
    const n=m%3+1;
    p.rows[Math.floor(m/3)]-=n;
    p.scores[seat]+=n;
    p.last.note='took '+n+' from row '+(Math.floor(m/3)+1);
    if(!p.rows.some(Boolean))p.winner=seat;
  }else if(p.offers){
    const {kind,value}=p.offers[m];
    const gain=value+(++p.fruit[seat][kind]%3===0?8:0);
    p.scores[seat]+=gain;
    p.last.note='picked '+fruit[kind]+' for '+gain;
    p.offers[m]=offer(rng);
    if(p.fruit.every((basket,i)=>p.out.includes(i)||basket.reduce((a,b)=>a+b)===6))best(p,p.scores);
  }else if(p.land){
    p.land[m]=seat;
    p.scores[seat]+=p.values[m];
    p.last.note='claimed '+p.values[m]+' points';
    if(!p.land.includes(-1))best(p,p.scores);
  }else if(m==='roll'){
    const die=rng(6)+1;
    p.last.die=die;
    p.last.note='rolled '+die+(die===1?' and lost the subtotal':'');
    if(die!==1){p.pot+=die;return true;}
    p.pot=0;
  }else{
    p.scores[seat]+=p.pot;
    p.last.note='banked '+p.pot;
    p.pot=0;
    if(p.scores[seat]>=40)p.winner=seat;
  }
  if(p.winner===null)next(p);
  return true;
}
const fruit=['Pear','Berry','Orange'];
export function groupBot(p,rng){
  const moves=options(p);
  if(p.land)return moves.sort((a,b)=>p.values[b]-p.values[a])[0];
  if(p.offers){
    const worth=i=>p.offers[i].value+(p.fruit[p.turn][p.offers[i].kind]%3===2?8:0);
    return moves.sort((a,b)=>worth(b)-worth(a))[0];
  }
  if(p.rows){
    const count=p.rows.reduce((a,b)=>a+b);
    return moves.find(m=>m%3+1===count)??moves[rng(moves.length)];
  }
  return p.pot>=14||p.scores[p.turn]+p.pot>=40?'bank':'roll';
}
export function groupBoard({v,colors,board,enabled,play,button,add,fx,changed}){
  board.classList.add('groupBoard');
  board.classList.toggle('islands',!!v.land);
  board.style.setProperty('--turn',colors[v.turn]);
  const legal=options(v);
  function action(parent,caption,m){
    const b=button(parent,caption,()=>play(m));
    b.disabled=!enabled||!legal.includes(m);
    if(changed&&m===v.last?.m)fx.pop(b);
    return b;
  }
  if(v.land){
    v.land.forEach((owner,i)=>{
      const b=action(board,v.values[i]||'⚑',i);
      b.ariaLabel='Island '+(i+1)+', '+v.values[i]+' points';
      if(owner>=0){b.style.background=colors[owner];b.style.color='#10142d';b.classList.add('claimed');}
    });
  }else if(v.rows){
    v.rows.forEach((n,i)=>{
      const row=add(board,'strand');
      add(row,'lights','●'.repeat(n)||'—');
      const actions=add(row,'groupButtons');
      add(actions,'',n+' left');
      for(let k=0;k<3;k++)action(actions,'−'+(k+1),i*3+k).ariaLabel='Row '+(i+1)+', take '+(k+1);
    });
  }else if(v.offers){
    add(board,'groupTitle','Pick a fruit');
    const row=add(board,'groupButtons');
    v.offers.forEach(({value,kind},i)=>{
      const b=action(row,fruit[kind]+' +'+value,i);
      b.style.setProperty('--fruit',['#a5f26a','#f86eac','#ffba55'][kind]);
      b.classList.add('produce');
    });
    for(let i=0;i<v.size;i++){
      if(v.out.includes(i))continue;
      const basket=add(board,'basket',v.fruit[i].map((n,j)=>fruit[j]+' '+n).join('   ·   '));
      basket.style.borderColor=colors[i];
    }
  }else{
    add(board,'groupTitle','Bank 40 coconuts');
    const die=add(board,'bigDie',v.last?.die?'⚀⚁⚂⚃⚄⚅'[v.last.die-1]:'⚄');
    if(changed)fx.pop(die);
    add(board,'groupTitle','In hand   +'+v.pot);
    const row=add(board,'groupButtons');
    action(row,'Roll','roll');action(row,'Bank','bank');
  }
}
