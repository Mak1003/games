import {advanceParty,botMove,jumps,movable,names as labels,setColour,newParty,partyView,playable,safe,sector,suit,track} from './party.js';

const palette=['#ff536b','#27d79e','#ffcb42','#509aff'];
const suits=['♠','♥','♣','♦'],suitNames=['Spades','Hearts','Clubs','Diamonds'];
const rank=c=>['A',2,3,4,5,6,7,8,9,10,'J','Q','K'][c%13];
const faces=['★','♥','☀','♞','⚡','♫','◆','☂'];
function add(parent,cls,text=''){
  const el=document.createElement('div');
  el.className=cls;
  el.textContent=text;
  parent.append(el);
  return el;
}
function svg(board,content){
  board.innerHTML=`<svg aria-hidden="true" viewBox="0 0 600 600">${content}</svg>`;
}
function rotate([x,y],i){
  while(i-->0)[x,y]=[14-y,x];
  return [x,y];
}
const path=Array.from({length:4},(_,i)=>[
  [1,6],[2,6],[3,6],[4,6],[5,6],[6,5],[6,4],[6,3],[6,2],[6,1],[6,0],[7,0],[8,0]
].map(a=>rotate(a,i))).flat();
function yard(i,k){
  return rotate([1.42+k%2*2.16,1.42+Math.floor(k/2)*2.16],i);
}
function position(size,seat,n,k){
  const corner=sector(size,seat);
  const a=n<0?yard(corner,k):n<=50?path[track(size,seat,n)]:rotate([n-50,7],corner);
  return a.map(v=>v*40+20);
}
function ludoMap(size,colors){
  let s='<rect width="600" height="600" fill="#e8ebff"/>';
  const corners=size===2?[colors[0],colors[2],colors[1],colors[3]]:colors;
  for(let i=0;i<4;i++){
    const c=corners[i];
    s+=`<g transform="rotate(${90*i} 300 300)" opacity="${(size===2&&i%2||size===3&&i===3) ? .45 : 1}">
      <rect width="240" height="240" rx="9" fill="${c}"/>
      <rect x="28" y="28" width="184" height="184" rx="29" fill="white" opacity=".87"/>
      <path d="M240 240L300 300 240 360Z" fill="${c}"/>`;
    for(let k=0;k<4;k++){
      const [x,y]=yard(0,k);
      s+=`<circle cx="${x*40+20}" cy="${y*40+20}" r="31" fill="${c}" stroke="white" stroke-width="4"/>`;
    }
    for(let n=1;n<=5;n++)
      s+=`<rect x="${40*n+1}" y="281" width="38" height="38" rx="5" fill="${c}"/>`;
    s+='</g>';
  }
  path.forEach(([x,y],i)=>{
    s+=`<g transform="translate(${40*x} ${40*y})">
      <rect x="1" y="1" width="38" height="38" rx="5" fill="${i%13?'#fff':corners[i/13]}"/>
      ${safe(i)?'<text x="20" y="29" fill="#312950" font-size="26" text-anchor="middle">★</text>':''}</g>`;
  });
  return s+'<circle cx="300" cy="300" r="21" fill="#231e4c"/><path fill="#ffe569" d="M287 293l8 5 5-9 5 9 8-5-3 15h-20z"/>';
}
function square(n){
  const row=Math.floor((n-1)/10),col=(n-1)%10;
  return [30+(row%2?9-col:col)*60,570-row*60];
}
function snakeMap(){
  let s='<rect width="600" height="600" fill="#142747"/>';
  for(let n=1;n<=100;n++){
    const [x,y]=square(n);
    s+=`<rect x="${x-29}" y="${y-29}" width="58" height="58" rx="8" fill="${n===100?'#ffdd53':n%2?'#d5edff':'#a6d4f2'}"/>`;
  }
  for(const [n,end] of Object.entries(jumps)){
    const [x,y]=square(+n),[X,Y]=square(end);
    const dx=X-x,dy=Y-y,len=Math.hypot(dx,dy),r=Math.round(len/18);
    s+=`<g transform="translate(${x+5} ${y+6}) rotate(${Math.atan2(dy,dx)*180/Math.PI})">`;
    if(end>n){
      for(let j=0;j<=r;j++)s+=`<path d="M${j*len/r} -9v18" stroke="#0d7557" stroke-width="5"/>`;
      s+=`<path d="M-4 -9h${len+8} M-4 9h${len+8}" stroke="#01865e" stroke-width="6"/>`;
    }else{
      const d=`M0 0 C${len*.4} -54 ${len*.6} 54 ${len} 0`;
      s+=`<path d="${d}" fill="none" stroke="#c22554" stroke-width="14"/>
      <path d="${d}" fill="none" stroke="#ff8c73" stroke-width="7" stroke-dasharray="4 11"/>
      <ellipse rx="15" ry="13" fill="#d92a58"/>`;
      for(const yy of [-6,6])s+=`<circle cx="-5" cy="${yy}" r="4" fill="white"/><circle cx="-6" cy="${yy}" r="2"/>`;
    }
    s+='</g>';
  }
  for(let n=1;n<=100;n++){
    const [x,y]=square(n);
    s+=`<text x="${x-25}" y="${y-8}" fill="#102442" stroke="#def4ff" stroke-width="4" paint-order="stroke" font-size="19" font-weight="bold">${n}</text>`;
  }
  return s;
}
const snakesArt=snakeMap();
function note(v,names){
  const m=v.last;
  if(!m)return v.pawns?'Roll a six to leave the yard.':v.places?'Roll to race to 100.':v.faces?'Flip two cards to find a pair.':'Match the rank or suit. Eights are wild.';
  const who=names[m.seat];
  if(m.event==='left')return who+' left the round.'+(v.roll?' Move '+v.roll+' spaces.':'');
  if(v.pawns){
    if(v.roll)return 'Rolled '+v.roll+' · Choose a glowing pawn';
    if(m.event==='skip')return who+' rolled '+m.die+' · No move';
    if(m.to===56)return who+' brought pawn '+(m.pawn+1)+' home! Roll again.';
    if(m.captures)return who+' captured '+m.captures+' · Roll again';
    return who+' rolled '+m.die+' · Pawn '+(m.pawn+1)+' moved'+(m.die===6?' · Roll again':'');
  }
  if(v.places)return who+' rolled '+m.die+' · '+(m.from===m.to?'Overshot 100':m.land<m.to?'Climbed to '+m.to:m.land>m.to?'Slid to '+m.to:'Square '+m.to);
  if(v.faces)return {pair:'Pair found! Pick again.',flip:'Choose a second card.',miss:'No pair · Pick any unclaimed card.'}[m.event];
  return who+({card:' played '+rank(m.card)+suits[suit(m.card)],draw:' drew a card',pass:' passed'}[m.event]);
}
function animatePath(el,steps){
  if(steps.length<2||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const [X,Y]=steps.at(-1),frames=[];
  steps.forEach(([x,y],i)=>{
    if(i){
      const [a,b]=steps[i-1];
      frames.push({transform:`translate(${((x+a)/2-X)/6}cqw,${((y+b)/2-Y-18)/6}cqw) scale(1.2)`});
    }
    frames.push({transform:`translate(${(x-X)/6}cqw,${(y-Y)/6}cqw)`});
  });
  el.animate(frames,{duration:Math.min(1000,210*steps.length),easing:'ease-in-out'});
}

// In shared-screen play, choosing a colour swaps it with its current owner.
// Online, an unselected preference means any available colour.
function colourPicker(tools,count,prefs,remote,redraw){
  const picker=add(tools,'ludoColours');
  const updates=[];
  for(let seat=0;seat<count;seat++){
    const row=add(picker,'colourRow');
    const title=count===1?'Your colour':'Player '+(seat+1);
    row.setAttribute('role','group');
    row.setAttribute('aria-label',title);
    add(row,'colourTitle',title);
    const value=add(row,'colourValue');
    const update=()=>{
      const current=remote?prefs.online:prefs.local[seat];
      value.textContent=labels[current]??'Any';
      value.style.color=palette[current]??'';
      row.querySelectorAll('button').forEach((b,i)=>{
        b.setAttribute('aria-pressed',String(i===current));
        b.textContent=i===current?'✓':'';
      });
    };
    palette.forEach((tone,i)=>{
      const b=document.createElement('button');
      b.type='button';
      b.ariaLabel=labels[i];
      b.style.setProperty('--tone',tone);
      b.onclick=()=>{
        if(remote)prefs.online=prefs.online===i?undefined:i;
        else setColour(prefs.local,seat,i);
        for(const refresh of updates)refresh();
        redraw?.();
      };
      row.append(b);
    });
    updates.push(update);
    update();
  }
  return picker;
}
export function partyBoard({id,size,online,bot,board,tools,status,fx,button,delay,prefs}){
  if(online.active&&!online.state?.party){
    if(id==='ludo'&&!online.seated)colourPicker(tools,1,prefs,true);
    return;
  }
  const local=online.active?null:newParty(id,size);
  let picker;
  if(local?.pawns){
    local.colours=prefs.local;
    picker=colourPicker(tools,bot?1:size,prefs,false,()=>paint());
  }
  let names=labels,colors=palette;
  const pass=local&&!bot&&local.hands;
  const controls=add(tools,'partyActions');
  const roster=add(tools,'roster');
  tools.prepend(controls,roster);
  const mine=()=>online.active?online.seat:bot?0:local.turn;
  let curtain=!!pass,v,enabled;
  function play(move){
    if(!enabled)return;
    if(!local)return online.move(move);
    if(!advanceParty(local,move))return;
    curtain=!!pass&&local.winner===null;
    paint(true);
  }
  function token(seat,k,coords,legal,steps){
    const t=button(board,String(k+1),()=>play(k));
    t.className='pawn';
    t.ariaLabel=names[seat]+' pawn '+(k+1);
    t.disabled=!legal;
    t.style.setProperty('--tone',colors[seat]);
    t.style.left=coords[0]/6+'%';
    t.style.top=coords[1]/6+'%';
    if(steps.length)animatePath(t,steps);
  }
  function race(changed){
    const m=v.last,die=v.roll||m?.die||1;
    svg(board,v.pawns?ludoMap(v.size,colors):snakesArt);
    const row=add(controls,'diceRow');
    const cube=add(row,'cube');
    for(let n=0;n<9;n++)add(cube,[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]][die].includes(n)?'pip':'');
    if(changed&&m.die&&(m.event!=='move'||m.automatic))cube.classList.add('rolling');
    if(!v.roll){
      const roll=button(row,'Roll dice',()=>play('roll'));
      roll.id='rollDice';
      roll.className='primary';
      roll.disabled=!enabled;
    }
    if(v.pawns){
      const stacks=new Map();
      v.pawns.forEach((pawns,i)=>pawns.forEach((n,k)=>{
        if(v.out.includes(i))return;
        const pos=position(v.size,i,n,k);
        const key=pos.join(',');
        if(!stacks.has(key))stacks.set(key,[]);
        stacks.get(key).push({pos,i,k,n});
      }));
      for(const stack of stacks.values())stack.forEach(({pos,i,k,n},j)=>{
        if(stack.length>1){
          const angle=2*Math.PI*j/stack.length;
          pos[0]+=Math.cos(angle)*10;pos[1]+=Math.sin(angle)*10;
        }
        const steps=[];
        if(changed&&m.seat===i&&m.pawn===k)
          for(let x=m.from;x<=n;x++)steps.push(position(v.size,i,x,k));
        token(i,k,pos,enabled&&i===v.turn&&movable(n,v.roll),steps);
      });
      if(v.roll){
        const picks=add(row,'picks');
        v.pawns[v.turn].forEach((n,k)=>{
          const b=button(picks,String(k+1),()=>play(k));
          b.ariaLabel='Move pawn '+(k+1);
          b.disabled=!enabled||!movable(n,v.roll);
        });
      }
    }else v.places.forEach((n,i)=>{
      if(v.out.includes(i))return;
      const coord=x=>{
        if(!x)return [-22,570];
        const [a,b]=square(x);
        const group=v.places.flatMap((val,j)=>val===x&&!v.out.includes(j)?[j]:[]);
        const j=group.indexOf(i);
        return group.length<=1?[a+4,b+4]:[a+(j%2?13:-13),b+(j>=2?13:-13)];
      };
      const steps=[];
      if(changed&&m.seat===i&&m.die){
        for(let x=m.from;x<=m.land;x++)steps.push(coord(x));
        if(m.land!==m.to)steps.push(coord(n));
      }
      if(n)token(i,i,coord(n),false,steps);
    });
  }
  function memory(changed){
    v.faces.forEach((face,i)=>{
      const owner=v.owners[i],up=face!==null;
      const b=button(board,up?faces[face]:'✦',()=>play(i));
      b.className='tile'+(up?' face':'')+(owner!==null?' claimed':'');
      b.ariaLabel='Card '+(i+1)+(up?' · '+faces[face]:' · Hidden')+(owner!==null?' · '+names[owner]:'');
      b.disabled=!enabled||owner!==null||(v.open.length===1&&v.open[0]===i);
      if(up)b.style.setProperty('--tone',colors[owner??face%4]);
      if(changed&&v.last.index===i){
        fx.flip(b,0);
        if(owner!==null)fx.burst(b,colors[owner]);
      }
    });
  }
  function eights(changed){
    const pile=add(board,'pile');
    const draw=button(pile,v.stock?'Draw':'Pass',()=>play('draw'));
    draw.className='stock';
    draw.disabled=!enabled||v.hand.some(c=>playable(v,c));
    const top=add(pile,'cardFace s'+suit(v.top),rank(v.top)+suits[suit(v.top)]);
    if(changed&&v.last.event==='card')fx.pop(top);
    add(board,'activeSuit','Active suit   '+suits[v.suit]+' '+suitNames[v.suit]);
    if(curtain){
      const b=button(board,'Show '+names[v.turn]+'’s hand',()=>{curtain=false;paint(false);});
      b.className='reveal';
      return;
    }
    const cards=add(board,'hand');
    for(const card of v.hand){
      const b=button(cards,rank(card)+suits[suit(card)],()=>{
        if(card%13!==7)return play({card});
        const choices=add(board,'suitPicker');
        add(choices,'','Pick a suit');
        suits.forEach((mark,i)=>{
          const pick=button(choices,mark,()=>play({card,suit:i}));
          pick.ariaLabel=suitNames[i];
          pick.className='s'+i;
        });
        button(choices,'Cancel',()=>{choices.remove();b.focus();});
        choices.querySelector('button').focus();
      });
      b.ariaLabel=rank(card)+' of '+suitNames[suit(card)];
      b.className='cardFace s'+suit(card);
      b.disabled=!enabled||!playable(v,card);
    }
  }
  function paint(changed=false){
    v=local?partyView(local,mine()):online.state.party;
    if(v.colours){
      names=v.colours.map(i=>labels[i]);
      colors=v.colours.map(i=>palette[i]);
      if(v.last&&picker){picker.remove();picker=null;}
    }
    const done=v.winner!==null;
    enabled=!done&&!curtain&&v.turn===mine();
    const wasFocused=board.contains(document.activeElement)||controls.contains(document.activeElement);
    board.replaceChildren();controls.replaceChildren();roster.replaceChildren();
    const title=done?v.winner<0?'Draw':names[v.winner]+' wins!':curtain?'Pass to '+names[v.turn]:names[v.turn]+'’s turn';
    const detail=done?v.out.length?'Start a new room to play again.':local?'Play another round?':'Vote for a rematch to rotate seats.':note(v,names);
    for(let i=0;i<v.size;i++){
      const score=v.pawns?v.pawns[i].filter(n=>n===56).length+'/4 home':v.places?'Sq. '+v.places[i]:v.faces?v.scores[i]+' pts':v.counts[i]+' cards';
      const label=names[i]+((bot||!local)&&mine()===i?' · You':'');
      const entry=add(roster,i===(done?v.winner:v.turn)?'current':'',label);
      entry.style.setProperty('--tone',colors[i]);
      add(entry,'',v.out.includes(i)?'Out':score);
    }
    if(v.faces)memory(changed);
    else if(v.hand)eights(changed);
    else race(changed);
    status(title,detail,done);
    if(wasFocused)(controls.querySelector('button:enabled')||board.querySelector('button:enabled'))?.focus({preventScroll:true});
    if(local&&bot&&!done&&v.turn!==0){
      delay(()=>{advanceParty(local,botMove(partyView(local,local.turn)));paint(true);},v.open?.length===2?1550:950);
    }
  }
  paint();
  return ()=>paint(true);
}
