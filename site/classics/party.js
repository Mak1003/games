// Shared rules. Online games supply server randomness and send only partyView.
import {groups,setup,take,groupBot} from '../minis/groups.js';
export const partyGames=[...groups,'ludo','snakes-and-ladders','memory-match','crazy-eights'];
export const names=['Red','Green','Gold','Blue'];
// Colours follow players. Track positions are determined by seat, independently.
export function setColour(colours,seat,colour){
  const other=colours.indexOf(colour);
  if(other<0)throw new Error('Unknown player colour');
  [colours[seat],colours[other]]=[colour,colours[seat]];
}
export const jumps={3:22,8:30,20:41,28:55,50:69,58:77,71:92,81:99,
  17:5,34:12,48:26,62:39,74:53,88:67,95:73,98:78};
export const sector=(size,seat)=>size===2?seat*2:seat;
export const track=(size,seat,progress)=>(sector(size,seat)*13+progress)%52;
export const safe=index=>index%13===0||index%13===8;
export const suit=card=>Math.floor(card/13);
export const playable=(p,card)=>card%13===7||card%13===p.top%13||suit(card)===p.suit;
const random=n=>Math.floor(Math.random()*n);
function shuffle(list,rng){
  for(let i=list.length-1;i>0;i--){
    const j=rng(i+1);
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}
export function newParty(game,size,rng=random){
  const p={game,size,colours:[0,1,2,3],turn:0,winner:null,out:[],last:null};
  const seats=fn=>Array.from({length:size},fn);
  if(groups.includes(game))return setup(p,rng);
  switch(game){
    case 'ludo':return {...p,pawns:seats(()=>[-1,-1,-1,-1]),roll:0};
    case 'snakes-and-ladders':return {...p,places:seats(()=>0)};
    case 'memory-match':return {...p,layout:shuffle(Array.from({length:16},(_,i)=>i%8),rng),
      owners:Array(16).fill(null),scores:seats(()=>0),open:[]};
    case 'crazy-eights':{
      const deck=shuffle(Array.from({length:52},(_,i)=>i),rng);
      const top=deck.splice(deck.findIndex(c=>c%13!==7),1)[0];
      return {...p,top,suit:suit(top),hands:seats(()=>deck.splice(-5)),deck,discard:[],passes:0};
    }
    default:return null;
  }
}
export function partyView(p,seat){
  const {layout,hands,deck,discard,...v}=p;
  if(layout)v.faces=layout.map((face,i)=>p.owners[i]!==null||p.open.includes(i)?face:null);
  if(hands){
    v.hand=hands[seat];
    v.counts=hands.map(h=>h.length);
    v.stock=deck.length+discard.length;
  }
  return v;
}
function next(p){
  do { p.turn=(p.turn+1)%p.size; } while(p.out.includes(p.turn));
}
function best(p,points){
  const active=points.map((n,i)=>p.out.includes(i)?-Infinity:n);
  const score=Math.max(...active);
  p.winner=active.indexOf(score)===active.lastIndexOf(score)?active.indexOf(score):-1;
}
export function withdraw(p,seat,rng=random){
  if(p.winner!==null||p.out.includes(seat))return false;
  p.out.push(seat);
  p.last={seat,event:'left'};
  if(p.hands){
    p.deck=shuffle([...p.deck,...p.hands[seat]],rng);
    p.hands[seat]=[];
    p.passes=0;
  }
  if(p.turn===seat){
    if(p.pawns)p.roll=0;
    if(p.pot)p.pot=0;
    if(p.open)p.open=[];
    next(p);
  }
  if(p.out.length===p.size-1)p.winner=p.turn;
  else if(p.fruit&&p.fruit.every((basket,i)=>p.out.includes(i)||basket.reduce((a,b)=>a+b)>=6))best(p,p.scores);
  return true;
}
export function movable(progress,roll){
  return !!roll&&(progress<0?roll===6:progress+roll<=56);
}
function ludo(p,move,rng){
  const seat=p.turn,pawns=p.pawns[seat];
  const automatic=!p.roll;
  if(automatic){
    if(move!=='roll')return false;
    p.roll=1+rng(6);
    const choices=pawns.flatMap((n,i)=>movable(n,p.roll)?[i]:[]);
    if(choices.length!==1){
      p.last={seat,event:choices.length?'roll':'skip',die:p.roll};
      if(!choices.length){
        if(p.roll!==6)next(p);
        p.roll=0;
      }
      return true;
    }
    // Resolve a forced move in the roll itself, including captures and bonuses.
    move=choices[0];
  }
  const die=p.roll;
  if(!Number.isInteger(move)||move<0||move>=4||!movable(pawns[move],die))return false;
  const from=pawns[move],to=from<0?0:from+die;
  pawns[move]=to;
  const index=track(p.size,seat,to);
  let captures=0;
  if(to<=50&&!safe(index))p.pawns.forEach((others,i)=>{
    if(i===seat||p.out.includes(i))return;
    others.forEach((n,j)=>{
      if(n>=0&&n<=50&&track(p.size,i,n)===index){others[j]=-1;captures++;}
    });
  });
  p.last={seat,event:'move',die,from,to,pawn:move,captures,automatic};
  p.roll=0;
  if(pawns.every(n=>n===56))p.winner=seat;
  else if(die!==6&&!captures&&to!==56)next(p);
  return true;
}
function snakes(p,move,rng){
  if(move!=='roll')return false;
  const seat=p.turn,die=1+rng(6),from=p.places[seat];
  const land=from+die>100?from:from+die;
  const to=land===from?from:jumps[land]??land;
  p.places[seat]=to;
  p.last={seat,event:'roll',die,from,land,to};
  if(to===100)p.winner=seat;
  else next(p);
  return true;
}
function memory(p,i){
  if(!Number.isInteger(i)||i<0||i>=16||p.owners[i]!==null)return false;
  if(p.open.length===2)p.open=[];
  if(p.open.includes(i))return false;
  p.open.push(i);
  p.last={seat:p.turn,event:'flip',index:i};
  // The last two unclaimed tiles are a guaranteed pair. Only the first tap matters.
  if(p.open.length===1 && p.owners.filter(owner=>owner===null).length===2){
    p.last.partner=p.owners.findIndex((owner,j)=>owner===null && i!==j);
    p.open.push(p.last.partner);
    p.last.automatic=true;
  }
  if(p.open.length===2){
    const [a,b]=p.open;
    if(p.layout[a]===p.layout[b]){
      p.owners[a]=p.owners[b]=p.turn;
      p.scores[p.turn]++;
      p.open=[];
      p.last.event='pair';
      if(p.owners.every(n=>n!==null))best(p,p.scores);
    }else{
      p.last.event='miss';
      next(p);
    }
  }
  return true;
}
function eights(p,move,rng){
  const seat=p.turn,hand=p.hands[seat];
  if(move==='draw'){
    if(hand.some(c=>playable(p,c)))return false;
    if(!p.deck.length)p.deck=shuffle(p.discard.splice(0),rng);
    if(p.deck.length){
      hand.push(p.deck.pop());
      p.last={seat,event:'draw'};
      p.passes=0;
    }else{
      p.last={seat,event:'pass'};
      if(++p.passes===p.size-p.out.length)best(p,p.hands.map(h=>-h.length));
    }
  }else{
    const card=move?.card;
    if(!hand.includes(card)||!playable(p,card))return false;
    const wild=card%13===7;
    if(wild&&![0,1,2,3].includes(move.suit))return false;
    hand.splice(hand.indexOf(card),1);
    p.discard.push(p.top);
    p.top=card;
    p.suit=wild?move.suit:suit(card);
    p.passes=0;
    p.last={seat,event:'card',card};
    if(!hand.length)p.winner=seat;
  }
  if(p.winner===null)next(p);
  return true;
}
export function advanceParty(p,move,rng=random){
  if(p.winner!==null)return false;
  if(p.group)return take(p,move,rng,next,best);
  switch(p.game){
    case 'ludo':return ludo(p,move,rng);
    case 'snakes-and-ladders':return snakes(p,move,rng);
    case 'memory-match':return memory(p,move);
    case 'crazy-eights':return eights(p,move,rng);
  }
}
// Local opponents see only the same public information as the current player.
export function botMove(v,rng=random){
  if(v.group)return groupBot(v,rng);
  const pick=list=>list[rng(list.length)];
  if(v.pawns&&v.roll){
    const pawns=v.pawns[v.turn];
    const legal=[0,1,2,3].filter(i=>movable(pawns[i],v.roll));
    return legal.find(i=>pawns[i]+v.roll===56)??legal.find(i=>pawns[i]<0)??pick(legal);
  }
  if(v.faces){
    const hidden=v.faces.flatMap((n,i)=>n===null?[i]:[]);
    return pick(hidden.length?hidden:v.open);
  }
  if(v.hand){
    const cards=v.hand.filter(c=>playable(v,c)).sort((a,b)=>Number(a%13===7)-Number(b%13===7));
    if(!cards.length)return 'draw';
    const counts=[0,1,2,3].map(s=>v.hand.filter(c=>suit(c)===s&&c%13!==7).length);
    return {card:cards[0],suit:counts.indexOf(Math.max(...counts))};
  }
  return 'roll';
}
