import {position,playTurn,legal,choose,scores,sides,isBox,owner} from './strategy.js';

export function arena({id,online,bot,human,lockSides,grid,tools,status,reply,fx}){
  const dots=id==='dots-and-boxes', check=id==='checkers', five=id==='gomoku';
  const names=sides[id];
  const computerTurn=()=>bot&&p.turn!==human;
  let p=online.state?.strategy??position(id), selected=null, last=null;
  const n=p.size;
  const mini=p.points!=null;
  const helpText={
    'hex-current':'Mint links left to right · Violet links top to bottom',
    'poison-line':'Avoid three of your own in a row',
    'pocket-squares':'Own the four corners of an upright square',
    'circuit-clash':'Close adjacent switches · Last move wins',
    crossfire:'Flip neighbouring tiles · Most tiles wins',
    'row-raiders':'Take a number in the last row or column',
    'gravity-trios':'Choose a column · Each triple scores',
    'knight-lock':'Jump in an L · Last move wins'
  };
  const labels={checkers:'Pieces',reversi:'Discs',gomoku:'Stones','dots-and-boxes':'Boxes'};
  const tally=document.createElement('div');
  tally.className='tally';
  tally.setAttribute('aria-label',labels[id]??(id==='poison-line'?'Stones':'Score'));
  for(let i=0;i<2;i++){
    const box=document.createElement('div');
    box.className='side s'+i;
    box.innerHTML='<span></span>'+names[i]+'<strong></strong>';
    tally.append(box);
  }
  if(!online.active||online.seated)tools.append(tally);
  const cells=grid(n,n,pick);
  if(dots)cells.forEach((b,i)=>{
    if(i%2===0){
      const square=document.createElement('span');
      square.setAttribute('aria-hidden','true');
      b.replaceWith(square);cells[i]=square;
      return;
    }
    b.tabIndex=0;
    b.onfocus=null;
    b.onkeydown=e=>{
      const offsets={ArrowUp:[-9,-1],ArrowDown:[9,1],ArrowLeft:[-1,-9],ArrowRight:[1,9]};
      if(!Object.hasOwn(offsets,e.key))return;
      e.preventDefault();
      const [d,s]=offsets[e.key];
      const dest=[i+d+s,i+d-s,i+2*d].find(j=>j>=0&&j<81&&Math.abs(j%9-i%9)<=2);
      if(dest!==undefined)cells[dest].focus();
    };
  });
  function paint(move,before){
    const moves=legal(p),available=new Set(moves);
    const pieces=new Set(check?moves.map(v=>Math.floor(v/64)):[]);
    const forcing=check&&moves.some(v=>Math.abs(Math.floor(v/64)-v%64)>9);
    const totals=scores(p), win=p.winner!==null;
    const playing=online.active?online.seat===p.turn:!computerTurn();
    if(mini){
      cells[0].parentNode.classList.add('miniDuel');
      cells[0].parentNode.classList.toggle('hexField',id==='hex-current');
    }
    if(p.chain!==null)selected=p.chain;
    else if(playing&&pieces.size===1)selected=[...pieces][0];
    [...tally.children].forEach((side,i)=>{
      side.classList.toggle('activeSide',win?p.winner===i:i===p.turn);
      const value=side.querySelector('strong');
      if(before&&Number(value.textContent)!==totals[i])fx.pop(value);
      value.textContent=totals[i];
    });
    cells.forEach((b,i)=>{
      const value=p.cells[i],side=owner(value);
      const dest=check && selected!==null && available.has(selected*64+i);
      const row=Math.floor(i/n),col=i%n;
      const cls=[side<0?'vacant':'s'+side];
      const old=before?.[i];
      if(i===last)cls.push('latest');
      if(dots){
        cls.push(i%2?row%2?'vertical':'horizontal':isBox(i)?'box':'dot');
        if(i%2)b.ariaLabel=(row%2?'Vertical':'Horizontal')+' edge at dot '+(Math.floor(row/2)+1)+', '+(Math.floor(col/2)+1)+(value?', '+names[side]:', free');
      }else{
        if((row+col)%2)cls.push('dark');
        if(selected===i)cls.push('selected');
        if(playing && (dest||(!five&&!check&&available.has(i))))cls.push('target');
        if(playing && pieces.has(i))cls.push('movable');
        if(p.line.includes(i))cls.push('winning');
        b.ariaLabel='Row '+(row+1)+', column '+(col+1)+', '+(value?names[side]+(value>2?' king':''):'empty')+
          (cls.includes('target')?', legal move':cls.includes('movable')?', can move':'');
        if(mini){
          if(id==='hex-current')b.style.setProperty('--shift',(row-3)*52+'%');
          if(i===p.last)cls.push('latest');
          if(!value&&!available.has(i))cls.push('blocked');
          if(!value&&p.values)b.ariaLabel+=', value '+p.values[i];
          if(value){
            const chip=document.createElement('span');
            chip.className='stone';
            chip.textContent=id==='knight-lock'&&i===p.last?'♞':p.values?.[i]??'';
            b.replaceChildren(chip);
          }else b.textContent=p.values?.[i]??'';
        }else if(!value)b.replaceChildren();
        else if(!b.firstChild||old!==undefined&&old!==value){
          const chip=document.createElement('span');
          chip.className='stone';
          if(value>2)chip.innerHTML='<svg viewBox="0 0 36 36" aria-hidden="true"><path fill="#ffe46c" stroke="#612024" d="M5 10l7 6 6-10 6 10 7-6-3 13H8zM9 25h18v3H9z"/></svg>';
          b.replaceChildren(chip);
        }
      }
      b.className=cls.join(' ');
      if(!before||old===value||!value)return;
      if(dots){
        if(i%2)fx.draw(b,row%2);
        else {fx.pop(b);fx.burst(b,side?'#ff5bac':'#38f4ff');}
      }else if(check){
        if(p.followUps?.length){
          const path=[cells[Math.floor(move/64)],cells[move%64],...p.followUps.map(m=>cells[m%64])];
          fx.jumps(path,b.firstChild);
        }else fx.glide(cells[Math.floor(move/64)],b,b.firstChild,Math.abs(Math.floor(move/64)-i)>9);
      }else if(old)fx.flip(b.firstChild,Math.hypot(col-move%n,row-Math.floor(move/n)));
      else {fx.pop(b.firstChild);fx.burst(b,side?'#94ffe1':'#ffd686',8);}
    });
    const count=totals.join(' – ');
    const extra=last!==null && p.turn===owner(p.cells[last]);
    const help=mini?helpText[id]:check?p.chain!==null?'Continue the jump':forcing?'Capture required':selected!==null?'Choose a landing square':'Select a highlighted piece':
      dots?extra?'Box captured · Play again':'Connect two neighboring dots':
      five?'Line up five stones in any direction':extra?'Opponent has no move · Play again':'Place a disc on a marked square';
    const detail=mini?['crossfire','row-raiders','gravity-trios'].includes(id)?'Final score · '+count:helpText[id]:check?(p.winner===-1?'80 quiet moves':'No legal moves left'):five?(p.line.length?'Five in a row':'Board full'):'Final score · '+count;
    status(win?p.winner===-1?'Draw':names[p.winner]+' wins':computerTurn()?'Thinking…':names[p.turn]+' to move',win?detail:help,win);
  }
  function update(move,remote=false){
    const before=p.cells.slice();
    if(remote)p=online.state.strategy;
    else {
      const manual=!computerTurn();
      if(!playTurn(p,move))return;
      if(manual)lockSides();
    }
    selected=null;
    const final=p.followUps?.at(-1)??move;
    last=check?final%64:final;
    paint(move,before);
    playComputer();
  }
  function playComputer(){
    if(computerTurn()&&p.winner===null)reply(()=>update(choose(p)));
  }
  function pick(i){
    let move=i;
    if(id==='gravity-trios')move=legal(p).find(m=>m%n===i%n);
    if(check){
      const options=legal(p);
      if(options.some(v=>Math.floor(v/64)===i)){
        selected=selected===i?null:i;
        paint();return;
      }
      if(selected===null)return;
      move=selected*64+i;
    }
    if(!legal(p).includes(move))return;
    if(online.active)online.move(move);
    else update(move);
  }
  paint();
  playComputer();
  return move=>update(move,true);
}
