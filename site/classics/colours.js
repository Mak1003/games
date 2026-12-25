import {names,setColour} from './party.js';
import {sides} from './strategy.js';

export const palette=['#ff536b','#27d79e','#ffcb42','#509aff'];
const tones={
  chess:['#fff8ec','#191824'],'four-in-a-row':['#ffda50','#ff6285'],
  checkers:['#ff526c','#9fdcff'],reversi:['#333c60','#f1ffff'],
  gomoku:['#ffb143','#24e9ba'],'dots-and-boxes':['#37eaff','#ff56b6']
};

function add(parent,cls,text=''){
  const el=document.createElement('div');
  el.className=cls;
  el.textContent=text;
  parent.append(el);
  return el;
}

// Group colours travel with the player. In a duel the colour identifies a
// fixed side with its own opening order, pieces and (in chess) orientation.
export function colourPicker(tools,game,count,prefs,remote,redraw){
  const duel=sides[game];
  const labels=duel??names;
  const colours=duel?(tones[game]??['#63f2c6','#c395ff']):palette;
  const picker=add(tools,'colourPicker'+(duel?' duelColours':''));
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
      if(!duel)value.style.color=colours[current]??'';
      row.querySelectorAll('button').forEach((b,i)=>{
        b.setAttribute('aria-pressed',String(i===current));
        b.textContent=duel?labels[i]:i===current?'✓':'';
      });
    };
    colours.forEach((tone,i)=>{
      const b=document.createElement('button');
      b.type='button';
      b.ariaLabel=labels[i];
      b.style.setProperty('--tone',tone);
      b.onclick=()=>{
        if(remote)prefs.online=prefs.online===i?undefined:i;
        else if(prefs.local[seat]===i)return;
        else setColour(prefs.local,seat,i);
        for(const refresh of updates)refresh();
        redraw?.(seat,i);
      };
      row.append(b);
    });
    updates.push(update);
    update();
  }
  if(duel)add(picker,'openingSide',labels[0]+' moves first.'+(remote?' Tap again for Any.':''));
  return picker;
}
