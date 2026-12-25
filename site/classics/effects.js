// Motion is decorative. No animation callbacks control turns or scores.
let catchingUp=false;
export function replay(callback){
  catchingUp=true;
  try {callback();} finally {catchingUp=false;}
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function animate(node,frames,duration,delay=0) {
  if(!node||catchingUp||reduced.matches)return;
  return node.animate(frames,{duration,delay,easing:'cubic-bezier(.2,.75,.29,1)',fill:'backwards'});
}
export function pop(node,delay=0){
  animate(node,[{transform:'scale(.48)',opacity:.35},{transform:'scale(1.13)',offset:.64},{transform:'scale(1)'}],360,delay);
}
export function draw(edge,vertical){
  animate(edge,[{transform:vertical?'scaleY(.05)':'scaleX(.05)',filter:'brightness(3)'},{transform:'none',filter:'none'}],300);
}
export function flip(node,distance){
  animate(node,[{transform:'perspective(320px) rotateY(-180deg)',filter:'invert(1)'},
    {transform:'perspective(320px) rotateY(-90deg) scale(1.22)',filter:'brightness(1.7)',offset:.46},
    {transform:'none',filter:'none'}],470,45*distance);
}
export function glide(from,to,node,jump=false) {
  if(!node||catchingUp||reduced.matches)return;
  const x=from.offsetLeft-to.offsetLeft,y=from.offsetTop-to.offsetTop;
  to.style.zIndex='4';
  const effect=animate(node,[
    {transform:'translate('+x+'px,'+y+'px)'},
    {transform:'translate('+x*.45+'px,'+(y*.45-(jump?to.clientHeight*.6:0))+'px) scale('+(jump?1.24:1.08)+')',offset:.5},
    {transform:'none'}
  ],jump?450:290);
  effect.onfinish=()=>to.style.removeProperty('z-index');
  if(jump)burst(to,'#ffcf5b',14,235);
}
export function jumps(path,node){
  if(!node||catchingUp||reduced.matches)return;
  const end=path.at(-1),frames=[],duration=320;
  const at=(x,y,scale=1)=>({transform:'translate('+x+'px,'+y+'px) scale('+scale+')'});
  for(let i=0;i<path.length;i++){
    const tile=path[i],x=tile.offsetLeft-end.offsetLeft,y=tile.offsetTop-end.offsetTop;
    if(i){
      const prev=path[i-1];
      frames.push(at(x+(prev.offsetLeft-tile.offsetLeft)/2,y+(prev.offsetTop-tile.offsetTop)/2-tile.clientHeight*.6,1.2));
      burst(tile,'#ffcf5b',12,duration*i-60);
    }
    frames.push(at(x,y));
  }
  end.style.zIndex='4';
  const flight=node.animate(frames,{duration:duration*(path.length-1)});
  flight.onfinish=flight.oncancel=()=>end.style.removeProperty('z-index');
}
export function burst(node,color,count=16,delay=0) {
  if(catchingUp||reduced.matches||!node)return;
  const rect=node.getBoundingClientRect(),root=document.querySelector('#table');
  const parent=root.getBoundingClientRect();
  if(!rect.width)return;
  const group=document.createElement('span');
  group.className='sparkles';
  group.setAttribute('aria-hidden','true');
  group.style.left=rect.left-parent.left+rect.width/2+'px';
  group.style.top=rect.top-parent.top+rect.height/2+'px';
  const big=count>20;
  for(let i=0;i<count;i++){
    const particle=document.createElement('span');
    const angle=i/count*2*Math.PI, radius=(big?Math.min(rect.width*.7,340):62)*(.5+Math.random()*.7);
    const dx=radius*Math.cos(angle),dy=radius*Math.sin(angle);
    particle.style.background=big?['#baff55','#5dffff','#ff5995','#ffda64','#ae82ff'][i%5]:i%3?color:'#fff';
    particle.style.width=big?'9px':'4px';
    particle.style.height=big?'16px':'8px';
    group.append(particle);
    const pos=t=>'translate('+dx*t+'px,'+(dy*t+(big?155:18)*t*t)+'px) rotate('+(i*17+t*430)+'deg)';
    animate(particle,[{transform:pos(0),opacity:0},{transform:pos(.36),opacity:1,offset:.29},
      {transform:pos(.78),opacity:.94,offset:.68},{transform:pos(1),opacity:0}],(big?1040:440)+Math.random()*200,delay);
  }
  root.append(group);
  setTimeout(()=>group.remove(),delay+1300);
}
export function wave(cells,i,before){
  cells.forEach((b,j)=>{
    if(b.classList.contains('open')&&!before[j])pop(b,Math.hypot(j%9-i%9,Math.floor(j/9)-Math.floor(i/9))*43);
  });
}
export function opening(board){
  if(reduced.matches)return;
  const pieces=board.querySelectorAll('.stone, button svg, .dot');
  if(pieces.length){
    pieces.forEach((el,i)=>animate(el,[
      {transform:'translateY(-45%) scale(.6)',opacity:0},
      {transform:'translateY(4%) scale(1.02)',opacity:1,offset:.72},
      {transform:'none',opacity:1}
    ],330,(i%8)*24+Math.floor(i/8)*32));
  }else animate(board,[{opacity:.65,transform:'scale(.978)'},{opacity:1,transform:'none'}],340);
}
export function expand(){
  const control=document.querySelector('#expandBoard'),game=control.closest('.game');
  function toggle(){
    const on=document.body.classList.toggle('bigBoard');
    control.setAttribute('aria-pressed',on);
    control.title=control.ariaLabel=on?'Exit expanded board':'Expand board';
    const rest=document.querySelectorAll('header,footer,#content>.collection,.game>.copy');
    rest.forEach(el=>el.inert=on);
    if(on)game.scrollTop=0;
    else control.focus({preventScroll:true});
  }
  control.onclick=toggle;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&document.body.classList.contains('bigBoard'))toggle();
  });
}
