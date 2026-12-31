// Only the selected game's library is loaded.
const board=$('#board'), tools=$('#tools'), reset=$('#reset');
let online, applyRemote, fx, colourPicker;
const prefs={local:[0,1,2,3],online:undefined};
const human=()=>prefs.local[0];
function chooseSides(){
  if(online.seated)return;
  const count=online.active||bot?1:2;
  colourPicker(tools,$('#table').dataset.title,count,prefs,online.active,online.active?null:(seat,i)=>{
    restart();
    tools.querySelectorAll('.colourRow')[seat].querySelectorAll('button')[i].focus({preventScroll:true});
  });
}
function lockSides(){
  tools.querySelector('.colourPicker')?.remove();
}
let bot=true, locked=false, over=false, start, shortcut, pending;
function status(title,detail,done=false){
  if(done&&!over&&!['Mine hit','Room closed','Draw'].includes(title))fx.burst(board,'#baff55',52,150);
  over=done;
  $('#turn').textContent=title;
  $('#detail').textContent=detail;
  $('#table').classList.toggle('finished',over);
}
function button(parent,name,action){
  const b=document.createElement('button');
  b.textContent=name;
  b.onclick=action;
  parent.append(b);
  return b;
}
function restart(){
  clearTimeout(pending);
  locked=over=false;
  for(const el of document.querySelectorAll('#table .sparkles'))el.remove();
  shortcut=null;
  board.replaceChildren();
  tools.replaceChildren();
  start();
  if(!online.active||online.seated)fx.opening(board);
}
function choices(labels,initial,select){
  const row=document.createElement('div');
  row.className='choices';
  tools.append(row);
  labels.forEach((label,i)=>{
    const b=button(row,label,()=>{
      [...row.children].forEach(item=>item.setAttribute('aria-pressed',item===b));
      select(i);
    });
    b.setAttribute('aria-pressed',i===initial);
  });
}
function opponent(){
  const active=online.active;
  if(active)bot=false;
  reset.hidden=active;
  if(online.seated)return;
  choices(['Computer','2 players','Online'],active?2:bot?0:1,i=>{
    if(i===(active?2:bot?0:1))return;
    bot=i===0;
    online.setActive(i===2);
    restart();
  });
  chooseSides();
}
function reply(action){
  locked=true;
  pending=setTimeout(()=>{locked=false;action()},460);
}
function grid(width,height,play){
  board.style.setProperty('--cols',width);
  const cells=Array.from({length:width*height},(_,i)=>{
    const b=button(board,'',()=>{if(!over&&!locked&&(!online?.active||online.canMove()))play(i)});
    b.tabIndex=i?-1:0;
    b.onfocus=()=>cells.forEach(c=>c.tabIndex=c===b?0:-1);
    b.onkeydown=e=>{
      const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-width,ArrowDown:width}[e.key];
      if(!step)return;
      e.preventDefault();
      if(Math.abs(step)===1&&Math.floor(i/width)!==Math.floor((i+step)/width))return;
      cells[i+step]?.focus();
    };
    return b;
  });
  return cells;
}
document.addEventListener('keydown',e=>{
  if(!shortcut||locked||over||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.target.closest('input,textarea,select,dialog')||$('#content').hidden)return;
  if(shortcut(e.key))e.preventDefault();
});
const chessmen={
  p:['pawn','M14 32Q20 26 20 21A8 8 0 1 1 28 21Q28 26 34 32Z'],
  r:['rook','M14 32L16 18L11 14V6H17V11H21V6H27V11H31V6H37V14L32 18L34 32ZM16 18H32'],
  b:['bishop','M14 32L18 26Q8 18 22 9A3 3 0 1 1 26 9Q40 18 30 26L34 32ZM18 26H30M31 13L24 21'],
  n:['knight','M13 32Q25 24 22 18L12 25L7 21L14 11L14 5L21 9Q39 7 35 32ZM17 15L18 15M24 12Q31 15 31 26'],
  q:['queen','M14 32L8 12L18 21L24 7L30 21L40 12L34 32ZM14 27H34M6 10A2 2 0 1 0 10 10A2 2 0 1 0 6 10M22 6A2 2 0 1 0 26 6A2 2 0 1 0 22 6M38 10A2 2 0 1 0 42 10A2 2 0 1 0 38 10'],
  k:['king','M14 32L10 21Q8 10 21 16L24 19L27 16Q40 10 38 21L34 32ZM24 4V19M19 9H29M13 27H35']
};
function chess(Chess){
  opponent();
  const game=new Chess();
  const myColour=human()?'b':'w';
  const computerTurn=()=>bot&&game.turn()!==myColour;
  const squares=Array.from({length:64},(_,i)=>'abcdefgh'[i%8]+(8-Math.floor(i/8)));
  if(online.seat===1 || (bot&&human()===1))squares.reverse();
  const cells=grid(8,8,select);
  let from,legal=[],last;
  function paint(){
    cells.forEach((b,i)=>{
      const square=squares[i], p=game.get(square);
      b.dataset.square=square;
      b.className=[
        (Math.floor(i/8)+i)%2?'dark':'',
        last&&[last.from,last.to].includes(square)?'last':'',
        from===square?'picked':'',legal.some(m=>m.to===square)?'legal':'',
        p?.type==='k'&&p.color===game.turn()&&game.isCheck()?'check':''
      ].join(' ');
      b.innerHTML=p?'<svg class="'+p.color+'" viewBox="0 0 48 48" aria-hidden="true"><path d="'+chessmen[p.type][1]+' M13 32H35L37 36H11ZM11 36H37L39 41H9Z"/></svg>':'';
      b.ariaLabel=square+(p?(p.color==='w'?' white ':' black ')+chessmen[p.type][0]:' empty');
    });
    const white=game.turn()==='w',mate=game.isCheckmate(),end=game.isGameOver();
    status(mate?(white?'Black':'White')+' wins':end?'Draw':computerTurn()?'Thinking…':(white?'White':'Black')+' to move',
      mate?'Checkmate':end?(game.isStalemate()?'Stalemate':'Game drawn'):
      (game.isCheck()?'Check · ':'')+(last?'Last move '+last.san:'Choose a piece to begin'),end);
  }
  applyRemote=str=>move({from:str.slice(0,2),to:str.slice(2,4),promotion:str[4]},true);
  function move(m,remote=false){
    if(online.active&&!remote)return online.move(m.from+m.to+(m.promotion||''));
    if(!remote&&!computerTurn())lockSides();
    last=game.move(m);
    legal=[];from=null;paint();beep(over?880:last.captured?350:530);
    const target=cells[squares.indexOf(last.to)];
    fx.glide(cells[squares.indexOf(last.from)],target,target.firstChild,last.piece==='n');
    if(last.captured)fx.burst(target,'#ffc95c',14,140);
    playComputer();
  }
  function playComputer(){
    if(!over&&computerTurn())reply(()=>{
      const value={p:1,n:3,b:3,r:5,q:9,k:0};
      const options=game.moves({verbose:true}).map(choice=>{
        game.move(choice);
        const unsafe=game.isAttacked(choice.to,myColour);
        game.undo();
        const score=(value[choice.captured]||0)+(choice.promotion?value[choice.promotion]-1:0)
          +(choice.san.includes('#')?100:choice.san.includes('+')?.5:0)
          -(unsafe?value[choice.promotion||choice.piece]:0)+Math.random();
        return {choice,score};
      });
      move(options.sort((a,b)=>b.score-a.score)[0].choice);
    });
  }
  function select(i){
    const square=squares[i],moves=legal.filter(m=>m.to===square);
    if(moves.length===1)return move(moves[0]);
    if(moves.length){
      locked=true;
      status('Promote pawn','Choose a piece');
      const row=document.createElement('div');
      row.className='promote';
      tools.append(row);
      moves.forEach(m=>button(row,chessmen[m.promotion][0],()=>{
        locked=false;row.remove();move(m);cells[i].focus({preventScroll:true});
      }));
      row.firstChild.focus();
      return;
    }
    from=from!==square&&game.get(square)?.color===game.turn()?square:null;
    legal=from?game.moves({square:from,verbose:true}):[];
    paint();
  }
  paint();
  playComputer();
}
function four(Game){
  opponent();
  const game=new Game();
  const myColour=human()?'red':'yellow';
  const computerTurn=()=>bot&&game.currentTurn!==myColour;
  const cols=grid(7,1,drop);
  cols.forEach((b,i)=>b.innerHTML='<i></i>'.repeat(6)+'<span>'+(i+1)+'</span>');
  function paint(result,column){
    const gold=game.currentTurn==='yellow',win=result?.status==='win',draw=result?.status==='draw';
    const player=gold?'Gold':'Coral';
    status(win?player+' wins':draw?'Draw':computerTurn()?'Thinking…':player+' to move',win?'Four in a row':draw?'Board full':'Pick a column to drop a disc',win||draw);
    cols.forEach((b,c)=>{
      const names=[];
      game.currentBoard.forEach((row,r)=>{
        const disc=b.children[r],token=row[c];
        disc.className=token===1?'gold':token===2?'coral':'';
        if(token)names.unshift(disc.className);
        if(c===column&&token&&(!r||!game.currentBoard[r-1][c])){
          disc.style.setProperty('--fall',-110*(r+1)+'%');
          disc.classList.add('drop');
          fx.burst(disc,token===1?'#ffda50':'#ff6285',10,260);
        }
        if(result?.winLine.some(p=>p.column===c&&p.row===r))disc.classList.add('line');
      });
      b.ariaLabel='Column '+(c+1)+(names.length?', bottom up '+names.join(', '):', empty');
    });
  }
  applyRemote=col=>drop(col,true);
  function drop(col,remote=false){
    if(online.active&&!remote){
      if(!game.currentBoard[0][col])online.move(col);
      return;
    }
    const manual=!remote&&!computerTurn();
    const result=game.playMove(col);
    if(result.status==='invalid')return;
    if(manual)lockSides();
    paint(result,col);beep(over?880:350+col*40);
    playComputer();
  }
  function playComputer(){
    if(!over&&computerTurn())reply(()=>{
      const available=[3,2,4,1,5,0,6].filter(c=>!game.currentBoard[0][c]);
      for(const color of [game.currentTurn,myColour]){
        const best=available.find(c=>{
          const trial=new Game();
          trial.currentBoard=game.currentBoard.map(row=>row.slice());
          trial.currentTurn=color;
          return trial.playMove(c).status==='win';
        });
        if(best!==undefined)return drop(best);
      }
      drop(available[0]);
    });
  }
  shortcut=key=>{if(/^[1-7]$/.test(key)){cols[key-1].click();return true}};
  paint();
  playComputer();
}
const row=i=>Math.floor(i/9), col=i=>i%9, box=i=>Math.floor(row(i)/3)*3+Math.floor(col(i)/3);
const related=(i,j)=>row(i)===row(j)||col(i)===col(j)||box(i)===box(j);
const label=i=>'Row '+(row(i)+1)+', column '+(col(i)+1)+', ';
// Online puzzle turns are resolved on the server. Neither the solution nor
// hidden mines are sent to either player while a round is in progress.
function puzzleDuel(isSudoku) {
  reset.hidden=online.active;
  if (!online.seated) {
    choices(['Solo','Online'],Number(online.active),i=>{
      if (Boolean(i)===online.active) return;
      online.setActive(Boolean(i));
      restart();
    });
    if (!online.active) return false;
    chooseSides();
  }
  const names=['Mint','Violet'];
  let selected=null;
  const cells=grid(9,9,i=>{
    if (online.state.puzzle.cells[i]!==null) return;
    if (!isSudoku) return online.move({cell:i});
    selected=i;
    paint();
  });
  function fill(digit) {
    if (selected!==null && online.canMove()) online.move({cell:selected,digit});
  }
  if (isSudoku && online.seated) {
    const pad=document.createElement('div');
    pad.className='digits';
    tools.append(pad);
    for (let i=1;i<=9;i++) button(pad,i,()=>fill(i));
    shortcut=k=>{if (/^[1-9]$/.test(k)) {fill(+k);return true;}};
  }
  function paint() {
    const game=online.state;
    const last=game?.moves.at(-1);
    const owners=new Map();
    if (isSudoku) game?.moves.forEach((m,i)=>{if(m.points)owners.set(m.cell,i%2);});
    cells.forEach((b,i)=>{
      const n=game?.puzzle.cells[i]??null;
      b.textContent=n===-1?'✹':n||'';
      b.ariaLabel=label(i)+(n===-1?'mine':n===null?'hidden':n||'clear');
      b.className=isSudoku ? (n ? owners.has(i)?'claimed p'+owners.get(i):'given' : i===selected?'picked':'') :
        n===null?'':n===-1?'mine':'open n'+n;
      if (last?.cell===i) b.classList.add(last.mine||!last.points?'miss':'recent');
    });
    if (!game) return;
    const {scores,winner}=game.puzzle;
    const score='Mint '+scores[0]+' · Violet '+scores[1];
    const title=winner===-1?'Draw':winner!=null?names[winner]+' wins':score;
    const detail=winner!=null?(last?.mine?'Mine hit · ':'')+score:
      isSudoku?(selected!==null?'Choose a digit':last&&!last.points?'Miss · Turn passed':'Choose an empty square'):
      last?'Last reveal +'+last.points+' · Avoid the mines':'Pick a tile · First reveal is safe';
    status(title,detail,winner!=null);
    for (const b of tools.querySelectorAll('.digits button')) b.disabled=selected===null;
  }
  applyRemote=event=>{
    const before=cells.map(b=>b.classList.contains('open'));
    selected=null;paint();
    if(isSudoku||event.mine){
      fx.pop(cells[event.cell]);
      fx.burst(cells[event.cell],event.points?'#11d7af':'#ff4265');
    }else fx.wave(cells,event.cell,before);
  };
  paint();
  return true;
}
function sudoku(generate){
  if (puzzleDuel(true)) return;
  const fixed=generate('L2'), puzzle=fixed.slice();
  let selected=fixed.findIndex(n=>!n);
  const cells=grid(9,9,select);
  function select(i){selected=i;paint()}
  cells.forEach((b,i)=>b.addEventListener('focus',()=>{if(!over)select(i)}));
  const pad=document.createElement('div');
  pad.className='digits';
  tools.append(pad);
  for(let n=1;n<=9;n++)button(pad,n,()=>fill(n));
  button(tools,'Erase',()=>fill(null));
  function paint(){
    let error=false;
    cells.forEach((b,i)=>{
      const n=puzzle[i];
      const conflict=n&&puzzle.some((v,j)=>i!==j&&n===v&&related(i,j));
      if(conflict)error=true;
      b.className=[fixed[i]?'given':'',i===selected?'picked':n&&n===puzzle[selected]?'same':related(i,selected)?'peer':'',conflict?'conflict':''].join(' ');
      b.textContent=n||'';
      b.ariaLabel=label(i)+(n||'blank')+(fixed[i]?' given':'')+(conflict?' conflict':'');
    });
    const left=puzzle.filter(n=>!n).length,won=!left&&!error;
    status(won?'Puzzle solved!':error?'Check red digits':left+' squares left',won?'All 81 squares complete':fixed[selected]?'This digit is fixed':'Choose a square and a digit',won);
  }
  function fill(n){
    if(over||fixed[selected])return;
    puzzle[selected]=n;paint();fx.pop(cells[selected]);beep(over?880:n?380+n*35:300);
  }
  shortcut=key=>{
    if(/^[1-9]$/.test(key))fill(+key);
    else if(['Backspace','Delete','0'].includes(key))fill(null);
    else return false;
    return true;
  };
  paint();
}
function mines({Board,generateMineArray,BoardStateEnum}){
  if (puzzleDuel(false)) return;
  let field, flagging=false;
  const marks=new Set();
  const cells=grid(9,9,i=>play(i,flagging));
  choices(['Reveal','Flag'],0,i=>{flagging=!!i;paint()});
  cells.forEach((b,i)=>{
    b.oncontextmenu=e=>{e.preventDefault();play(i,true)};
    b.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='f'&&!e.repeat)play(i,true)});
  });
  function play(i,flag){
    if(over||field?.cell(col(i),row(i)).state)return;
    if(flag){
      if(!marks.delete(i)){
        if(marks.size===10)return;
        marks.add(i);
      }
      if(field){
        field.cycleCellFlag(col(i),row(i));
        if(!marks.has(i))field.cycleCellFlag(col(i),row(i));
      }
    }else{
      if(marks.has(i))return;
      if(!field){
        let map;
        do{map=generateMineArray({rows:9,cols:9,mines:10})}while(map[row(i)][col(i)]);
        field=new Board(map);
        for(const k of marks)field.cycleCellFlag(col(k),row(k));
      }
      field.openCell(col(i),row(i));
    }
    const before=cells.map(b=>b.classList.contains('open'));
    paint();
    if(flag)fx.pop(cells[i]);
    else if(cells[i].classList.contains('mine'))fx.burst(cells[i],'#ff495a');
    else fx.wave(cells,i,before);
    beep(flag?620:420);
  }
  function paint(){
    const lost=field?.state()===BoardStateEnum.LOST,won=field?.state()===BoardStateEnum.WON;
    const tiles=field?.grid().flat();
    cells.forEach((b,i)=>{
      const tile=tiles?.[i],open=tile?.state,mine=lost&&tile.isMine,marked=marks.has(i);
      const value=mine?'✹':marked?'⚑':open?tile.numAdjacentMines||'':'';
      b.textContent=value;
      b.className=mine?'mine':marked?'marked':open?'open n'+tile.numAdjacentMines:'';
      b.ariaLabel=label(i)+(mine?'mine':marked?'flag':open?value||'clear':'hidden');
    });
    status(lost?'Mine hit':won?'Field cleared!':marks.size+' / 10 flagged',
      lost?'Try a new field':won?'All ten mines found':flagging?'Mark or unmark a tile':!field?'Your first reveal is safe':'Reveal safe tiles and flag mines',lost||won);
  }
  paint();
}
async function boot(){
  fx=await import('./effects.js');
  fx.expand();
  const id=$('#table').dataset.title;
  switch(id){
    case 'coconut-bank':case 'market-mix':case 'island-rush':case 'last-lantern':case 'ludo':case 'snakes-and-ladders':case 'memory-match':case 'crazy-eights':{
      const {partyBoard}=await import('./party-board.js');
      let size=4;
      $('#table').classList.add('party');
      start=()=>{
        const mode=online.active?2:bot?0:1;
        reset.hidden=online.active;
        if(!online.seated){
          choices(['Computer','Pass & play','Online'],mode,i=>{
            if(i===mode)return;
            bot=i===0;
            online.setActive(i===2);
            restart();
          });
          const label=document.createElement('label');
          label.className='seats';
          label.textContent=online.active?'Room size':'Players';
          const select=document.createElement('select');
          select.id='playerCount';
          for(const n of [2,3,4])select.add(new Option(n+' players',n,false,n===size));
          select.onchange=()=>{size=Number(select.value);restart();$('#playerCount').focus();};
          label.append(select);
          tools.append(label);
        }
        applyRemote=partyBoard({id,size,online,bot,board,tools,status,fx,button,prefs,
          delay:(fn,ms)=>{pending=setTimeout(fn,ms);}});
      };
      break;
    }
    case 'hex-current':case 'poison-line':case 'pocket-squares':case 'circuit-clash':case 'crossfire':case 'row-raiders':case 'gravity-trios':case 'knight-lock':case 'checkers':case 'gomoku':case 'reversi':case 'dots-and-boxes':{
      const {arena}=await import('./arena.js');
      start=()=>{
        opponent();
        applyRemote=arena({id,online,bot,human:human(),lockSides,grid,tools,status,reply,fx});
      };
      break;
    }
    case 'chess':{
      const {Chess}=await import('/vendor/chess.js/chess.js');
      start=()=>chess(Chess);break;
    }
    case 'four-in-a-row':{
      const {default:Game}=await import('/vendor/four-in-a-row/game.js');
      start=()=>four(Game);break;
    }
    case 'sudoku':{
      const {generate}=await import('/vendor/sudoku-core/index.js');
      start=()=>sudoku(generate);break;
    }
    case 'minesweeper':
      await import('/vendor/minesweeper/minesweeper.js');
      start=()=>mines(window.minesweeper);break;
  }
  if($('#onlinePanel')){
    const {rooms}=await import('./online.js');
    ({colourPicker}=await import('./colours.js'));
    online=rooms({restart,colourPreference:()=>prefs.online,apply:m=>applyRemote(m),toast,finish:(title,detail)=>{
      tools.querySelector('.promote')?.remove();
      for (const b of tools.querySelectorAll('.digits button')) b.disabled=true;
      status(title,detail,true);
    }});
  }
  restart();
  online?.resume();
  reset.onclick=restart;
  reset.disabled=false;
}
boot().catch(error=>{
  console.error(error);
  status('Board unavailable','Reload the page to try again.');
  reset.textContent='Reload';
  reset.onclick=()=>location.reload();
  reset.disabled=false;
});
