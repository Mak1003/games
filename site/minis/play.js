// SPDX-License-Identifier: MIT
// Shared 720 × 480 stage. Games own their state and return only the handlers
// they use. Simulation always advances at 60 Hz, independent of display density.
'use strict';
function miniGame(id, paint, sound, random = Math.random) {
  const {box,dot,line,label,poly}=paint;
  const {sin,cos,PI,hypot,abs,floor,min,max}=Math, tau=2*PI;
  const W=720,H=480,ink='#0c112c',white='#fffdf9',mint='#54f6bf',gold='#ffcf4a',
    pink='#ff527e',blue='#5adfff',purple='#b794ff',lime='#bdff51',orange='#ff8945';
  const colors=[blue,pink,gold,mint,purple,orange];
  const seq=(n,f=i=>i)=>Array.from({length:n},(_,i)=>f(i));
  const rand=n=>floor(random()*n), pick=a=>a[rand(a.length)];
  const clamp=(x,a,b)=>min(b,max(a,x));
  const dist=(a,b)=>hypot(a.x-b.x,a.y-b.y);
  const hit=(p,x,y,w,h)=>p.x>=x&&p.x<x+w&&p.y>=y&&p.y<y+h;
  const dirs=[[1,0],[0,1],[-1,0],[0,-1]];
  const step=(i,[dx,dy],n,h=n)=>{
    const x=i%n+dx,y=floor(i/n)+dy;
    return x<0||x>=n||y<0||y>=h?-1:y*n+x;
  };
  const shuffle=a=>{
    for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];}
    return a;
  };
  const game={score:0,lives:3,t:0,over:'',message:'',keys:new Set()};
  const arrow=k=>['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].indexOf(k);
  const axis=(a='Right',b='Left')=>Number(game.keys.has('Arrow'+a))-Number(game.keys.has('Arrow'+b));
  const fx=[];
  const burst=(x,y,color)=>{
    for(let i=0;i<9;i++)fx.push({x,y,vx:cos(i*2.4)*(45+i*15),vy:sin(i*2.4)*125-55,life:.4,color});
    if(fx.length>90)fx.splice(0,fx.length-90);
  };
  function gain(n,x,y){
    if(game.over)return;
    game.score+=n;
    if(x!==undefined)burst(x,y,gold);
    sound(680,.045);
  }
  function end(msg='Round over'){if(!game.over)game.over=msg;}
  function miss(x,y){
    if(game.over)return;
    burst(x,y,pink);sound(140,.12);
    if(--game.lives<=0)end();
  }
  function gem(x,y,r,color) {
    dot(x,y+3,r,ink);dot(x,y,r,color);dot(x-r*.28,y-r*.32,r*.35,'#ffffff83');
  }
  function star(x,y,r,color=gold){
    poly(color,...seq(10,i=>[x+sin(i*PI/5)*r*(i%2?.52:1),y-cos(i*PI/5)*r*(i%2?.52:1)]).flat());
  }
  function target(x,y,r){
    for(let i=5;i;i--)dot(x,y,r*i/5,i===1?gold:i%2?pink:white);
  }
  function ship(x,y,a,color=blue){
    const pts=(...coords)=>coords.flatMap(([u,v])=>[x+cos(a)*u-sin(a)*v,y+sin(a)*u+cos(a)*v]);
    poly(orange,...pts([-9,-6],[-26-sin(game.t*27)*5,0],[-9,6]));
    poly(color,...pts([24,0],[-17,17],[-10,0],[-17,-17]));
    poly(white,...pts([24,0],[-10,0],[-17,-17]));
    dot(x,y,5,ink);
  }
  function board(cols,rows,side,x=(W-cols*side)/2,y=(H-rows*side)/2){
    const pos=i=>[x+(i%cols+.5)*side,y+(floor(i/cols)+.5)*side];
    const cell=p=>hit(p,x,y,cols*side,rows*side)?floor((p.x-x)/side)+cols*floor((p.y-y)/side):-1;
    const tile=(i,c='#24325b',s=side-4)=>{
      const [a,b]=pos(i);box(a-s/2,b-s/2,s,s,c,min(9,s/4));
    };
    const grid=()=>box(x-5,y-5,cols*side+10,rows*side+10,'#090e27c9',12);
    return {pos,cell,tile,grid};
  }
  const games={};
  games['coil-garden']=()=>{
    const b=board(21,13,33),body=[136,135,134,133,132];
    let dir=0,next=0,food=142,wait=.2;
    function steer(n){if(n>=0&&n!==(dir+2)%4)next=n;}
    return {
      key:k=>steer(arrow(k)),
      down(p){const [x,y]=b.pos(body[0]);steer(abs(p.x-x)>abs(p.y-y)?p.x>x?0:2:p.y>y?1:3);},
      tick(dt){
        if((wait-=dt)>0)return;
        wait=max(.075,.21-game.score*.0004);
        dir=next;
        const i=step(body[0],dirs[dir],21,13);
        if(i!==food)body.pop();
        if(i<0||body.includes(i))return end('Coil tangled');
        body.unshift(i);
        if(i===food){
          gain(10,...b.pos(i));
          const free=seq(273).filter(k=>!body.includes(k));
          if(!free.length)return end('Garden filled');
          food=pick(free);
        }
      },
      draw(){
        b.grid();
        for(let i=0;i<273;i++)dot(...b.pos(i),1.6,'#43527c');
        star(...b.pos(food),16+sin(game.t*6)*2);
        body.forEach((i,k)=>b.tile(i,k===0?lime:k%2?mint:'#13c59a',31));
        const [x,y]=b.pos(body[0]);
        for(const d of [-6,6])dot(x+dirs[dir][0]*7+dirs[dir][1]*d,y+dirs[dir][1]*7+dirs[dir][0]*d,3,ink);
      }
    };
  };
  games['prism-break']=()=>{
    let bricks,paddle=360,ball,level=0;
    const reset=()=>{ball={x:paddle,y:399,vx:175,vy:-312};};
    const fill=()=>{bricks=seq(55,i=>({x:31+i%11*60,y:40+floor(i/11)*31,c:colors[floor(i/11)]}));reset();};
    fill();
    const move=p=>paddle=clamp(p.x,59,661);
    return {down:move,move,tick(dt){
      paddle=clamp(paddle+axis()*500*dt,59,661);
      const b=ball,s=dt*(1+min(1,level*.1+game.score*.00032));
      b.x+=b.vx*s;b.y+=b.vy*s;
      if(b.x<10||b.x>710){b.x=clamp(b.x,10,710);b.vx*=-1;}
      if(b.y<10)b.vy=abs(b.vy);
      if(b.vy>0&&b.y>=417&&b.y<438&&abs(b.x-paddle)<66){
        b.vx=(b.x-paddle)*5;b.vy=-max(180,Math.sqrt(134000-b.vx*b.vx));b.y=416;
      }
      const i=bricks.findIndex(t=>hit(b,t.x-9,t.y-9,73,43));
      if(i>=0){
        const [t]=bricks.splice(i,1);
        if(b.x<t.x-3||b.x>t.x+58)b.vx*=-1;else b.vy*=-1;
        gain(10,b.x,b.y);
        if(!bricks.length){level++;fill();}
      }
      if(b.y>490){miss(b.x,449);reset();}
    },draw(){
      bricks.forEach(t=>{box(t.x,t.y,55,25,t.c,6);box(t.x+3,t.y+2,49,5,'#ffffff66',3);});
      box(paddle-59,427,118,17,blue,8);box(paddle-45,429,90,5,white,3);
      gem(ball.x,ball.y,10,white);
    }};
  };
  games['star-patrol']=()=>{
    let x=360,fire=0,spawn=0;
    const shots=[],bugs=[];
    const add=()=>bugs.push({x:50+rand(620),y:-25,phase:rand(9)});
    for(let i=0;i<6;i++){add();bugs[i].x=90+i*106;bugs[i].y=80+i%2*60;}
    const move=p=>x=clamp(p.x,25,695);
    return {down:move,move,tick(dt){
      x=clamp(x+axis()*490*dt,25,695);
      if((fire-=dt)<=0){shots.push({x,y:405});fire=.22;}
      if((spawn-=dt)<=0){add();spawn=max(.28,1-game.t*.012);}
      for(const s of shots)s.y-=550*dt;
      while(shots[0]?.y<0)shots.shift();
      for(let i=bugs.length-1;i>=0;i--){
        const b=bugs[i];b.y+=dt*(51+game.t*2.3);b.x+=sin(b.phase+game.t*4)*115*dt;
        const j=shots.findIndex(s=>dist(b,s)<24);
        if(j>=0){gain(25,b.x,b.y);shots.splice(j,1);bugs.splice(i,1);}
        else if(b.y>440){miss(b.x,435);bugs.splice(i,1);}
      }
    },draw(){
      for(const b of bugs){
        for(const d of [-1,1])line(purple,7,b.x+d*7,b.y,b.x+23*d,b.y-6,b.x+24*d,b.y+9+sin(game.t*10)*5);
        gem(b.x,b.y,17,pink);box(b.x-11,b.y-3,22,8,ink,4);
        for(const d of [-1,1])dot(b.x+d*5,b.y,2,gold);
      }
      shots.forEach(p=>box(p.x-3,p.y,6,19,lime,3));ship(x,430,-PI/2);
    }};
  };
  games['rain-catcher']=()=>{
    let x=360,cool=0;
    const drops=seq(6,i=>({x:70+115*i,y:45+(i*73)%250,bad:i%3===1}));
    const move=p=>x=clamp(p.x,50,670);
    return {down:move,move,tick(dt){
      x=clamp(x+axis()*560*dt,50,670);
      if((cool-=dt)<=0){drops.push({x:30+rand(660),y:-16,bad:rand(4)===0});cool=max(.3,.8-game.t*.008);}
      for(const d of drops){
        d.y+=(118+game.t*4)*dt;
        if(d.y>398&&d.y<430&&abs(d.x-x)<57){
          if(d.bad)miss(d.x,d.y);else gain(10,d.x,d.y);
          d.y=600;
        }else if(d.y>480&&d.y<600&&!d.bad)miss(d.x,456);
      }
      for(let j=drops.length-1;j>=0;j--)if(drops[j].y>480)drops.splice(j,1);
    },draw(){
      drops.forEach(d=>{if(d.bad){gem(d.x,d.y,18,pink);label('×',d.x,d.y,27,ink);}else star(d.x,d.y,22);});
      poly(orange,x-50,414,x+50,414,x+35,453,x-35,453);box(x-55,408,110,13,gold,6);
      line('#fff8',4,x-23,430,x+23,430);
    }};
  };
  games['orbit-guard']=()=>{
    let angle=0,cool=.7;
    const debris=[{a:1.8,r:192},{a:0,r:133}];
    const move=p=>angle=Math.atan2(p.y-240,p.x-360);
    return {down:move,move,tick(dt){
      angle+=axis()*dt*5;
      if((cool-=dt)<0){debris.push({a:random()*tau,r:231});cool=max(.62,1.4-game.t*.013);}
      for(let i=debris.length-1;i>=0;i--){
        const d=debris[i];d.r-=dt*(76+game.t*1.7);
        if(d.r<=94&&d.r>=69&&cos(angle-d.a)>.86){
          gain(20,360+85*cos(angle),240+85*sin(angle));debris.splice(i,1);
        }else if(d.r<48){miss(360,240);debris.splice(i,1);}
      }
    },draw(){
      gem(360,240,42,purple);
      for(const d of debris)gem(360+cos(d.a)*d.r,240+sin(d.a)*d.r,14,orange);
      line(mint,13,...seq(13,i=>[360+84*cos(angle+(i-6)*.087),240+84*sin(angle+(i-6)*.087)]).flat());
    }};
  };
  games['tide-surfer']=()=>{
    let vy=0,scroll=0,pressed=false;
    const centre=x=>240+94*sin((x+scroll)*.009)+39*sin((x+scroll)*.015);
    let y=centre(135);
    const gap=()=>max(69,116-game.t);
    return {down(){pressed=true;},up(){pressed=false;},tick(dt){
      scroll+=dt*(171+min(180,game.t*3));
      vy=clamp(vy+dt*(pressed||game.keys.has(' ')?-800:730),-355,355);y+=vy*dt;
      game.score=floor(scroll/10);
      if(abs(y-centre(135))>gap()-10||y<9||y>471)end('Reef collision');
    },draw(){
      for(const d of [-1,1]){
        const pts=seq(61,i=>[12*i,centre(i*12)+d*gap()]).flat();
        poly(d<0?'#483782':'#146695',0,d<0?0:480,...pts,720,d<0?0:480);
        line(d<0?pink:blue,4,...pts);
      }
      ship(135,y,vy/530,gold);
    }};
  };
  games['beat-track']=()=>{
    const beats=seq(4,i=>({lane:rand(3),y:334-i*130}));
    let streak=0;
    function tap(lane){
      const i=beats.findIndex(b=>b.lane===lane&&abs(b.y-391)<42);
      if(i<0){miss(210+lane*150,390);streak=0;return;}
      gain(10+min(40,streak++*2),210+lane*150,391);beats.splice(i,1);
    }
    return {key(k){if('123'.includes(k))tap(+k-1);},down(p){tap(clamp(floor((p.x-135)/150),0,2));},
      tick(dt){
        for(const b of beats)b.y+=dt*(185+min(240,game.t*5));
        if(!beats.length||beats.at(-1).y>92)beats.push({lane:rand(3),y:-26});
        if(beats[0].y>438){const b=beats.shift();miss(210+b.lane*150,423);streak=0;}
      },draw(){
        for(let i=0;i<3;i++){
          box(137+150*i,0,146,480,'#11152abf',10);
          box(145+150*i,351,130,80,colors[i]+'66',14);label(i+1,210+i*150,454,27,white);
        }
        line(white,3,120,391,600,391);
        for(const b of beats)box(152+b.lane*150,b.y-18,116,36,colors[b.lane],15);
      }};
  };

  games['river-relay']=()=>{
    let col=6,row=8,safe=0;
    const boats=seq(7,i=>({y:1+i,v:(i%2?1:-1)*(72+i*11),phase:rand(270)}));
    function hop(n){
      if(n<0)return;
      col=clamp(col+dirs[n][0],0,12);row=clamp(row+dirs[n][1],0,8);
      if(!row){gain(100,54+col*51,36);row=8;}
    }
    return {key:k=>hop(arrow(k)),down(p){
      const dx=p.x-54-col*51,dy=p.y-36-row*51;
      hop(abs(dx)>abs(dy)?dx>0?0:2:dy>0?1:3);
    },tick(dt){
      safe-=dt;
      for(const b of boats){
        b.phase=(b.phase+dt*b.v*(1+game.score/900)+270)%270;
        if(row===b.y&&safe<=0&&abs(((54+col*51-b.phase+945)%270)-135)<52){
          miss(54+col*51,36+row*51);row=8;safe=.5;
        }
      }
    },draw(){
      for(const y of [13,421])box(0,y,720,45,'#2b996e',8);
      for(const b of boats){
        const y=36+51*b.y;
        box(0,y-23,720,46,'#3485d451',4);
        for(let x=b.phase-270;x<786;x+=270){
          const d=Math.sign(b.v);
          poly(b.v<0?pink:gold,x-38*d,y-16,x+23*d,y-16,x+42*d,y,x+23*d,y+16,x-38*d,y+16);
          box(x-18,y-12,26,24,white,6);box(x-12,y-9,15,18,ink,4);
        }
      }
      const x=54+col*51,y=36+row*51;
      gem(x,y,18,lime);
      for(const d of [-9,9]){dot(x+d,y-11,7,white);dot(x+d,y-12,3,ink);}
    }};
  };
  games['firefly-hunt']=()=>{
    const b=board(4,3,132),fly=seq(3,i=>({cell:i*5,bad:i===1,time:1+i*.2}));
    function replace(f){
      f.cell=pick(seq(12).filter(i=>!fly.some(o=>o.cell===i)));
      f.bad=!fly.some(o=>o!==f&&o.bad)&&rand(3)===0;
      f.time=max(.52,1.5-game.t*.028);
    }
    function tap(i){
      const f=fly.find(v=>v.cell===i);if(!f)return;
      if(f.bad)miss(...b.pos(i));else gain(15,...b.pos(i));
      replace(f);
    }
    return {down:p=>tap(b.cell(p)),key(k){const i='qwerasdfzxcv'.indexOf(k);if(i>=0)tap(i);},
      tick(dt){for(const f of fly)if((f.time-=dt)<0)replace(f);if(game.t>=30)end('Time up');},
      draw(){
        game.message=Math.ceil(30-game.t)+' s';
        for(let i=0;i<12;i++){const [x,y]=b.pos(i);dot(x,y,55,'#142841');label('QWERASDFZXCV'[i],x,y+36,18,white);}
        for(const f of fly){
          const [x,y]=b.pos(f.cell);
          for(const d of [-1,1])dot(x+d*24,y-14+sin(game.t*28)*6,14,'#bbfaff98');
          dot(x,y-7,32,f.bad?'#ff527e33':'#ffce4333');gem(x,y-7,22,f.bad?pink:gold);
          label(f.bad?'×':'+',x,y-7,27,ink);
        }
      }};
  };
  games['wind-archer']=()=>{
    let angle=-.28,flight=null,wind=30,shots=10;
    const ty=()=>234+125*sin(game.t*1.7);
    function aim(p){angle=clamp(Math.atan2(p.y-300,p.x-77),-1,.27);}
    function fire(){
      if(flight||!shots)return;
      flight={x:77,y:300,vx:720*cos(angle),vy:720*sin(angle)};shots--;
    }
    return {down:aim,move:aim,up:fire,key(k){if(k===' ')fire();},tick(dt){
      angle=clamp(angle+axis('Down','Up')*dt,-1,.27);
      const a=flight;if(!a)return;
      a.vy+=dt*(302+wind);a.x+=a.vx*dt;a.y+=a.vy*dt;
      if(a.x>=622||a.y>480){
        const error=abs(a.y-ty());
        if(error<78)gain(50-10*floor(error/16),a.x,a.y);
        flight=null;wind=rand(241)-120;if(!shots)end('Quiver empty');
      }
    },draw(){
      game.message=shots+' arrows · wind '+(wind>0?'↓':'↑')+abs(wind);
      target(622,ty(),78);
      line(gold,7,48,236,87,261,97,300,87,339,48,364);
      line(white,2,48,236,32,300,48,364);
      const a=flight||{x:77,y:300},r=flight?Math.atan2(a.vy,a.vx):angle;
      line(white,4,a.x-37*cos(r),a.y-37*sin(r),a.x+34*cos(r),a.y+34*sin(r));
      dot(a.x+34*cos(r),a.y+34*sin(r),6,pink);
      if(!flight)for(let i=1;i<=6;i++)dot(77+31*i*cos(r),300+31*i*sin(r),3,white);
    }};
  };
  games['pocket-putt']=()=>{
    let x=88,y=330,vx=0,vy=0,aim=null,shots=12,hole=0;
    const cup={x:615,y:120};
    const walls=()=>[[237,0,40,hole%2?300:207],[443,hole%2?223:161,40,324]];
    return {down(p){if(!vx&&!vy)aim=p;},move(p){if(aim)aim=p;},up(){
      if(!aim)return;
      const f=min(3,790/max(1,hypot(aim.x-x,aim.y-y)));
      vx=(aim.x-x)*f;vy=(aim.y-y)*f;aim=null;if(vx||vy)shots--;
    },tick(dt){
      if(!vx&&!vy)return;
      for(let k=0;k<3;k++){
        const ox=x,oy=y;x+=vx*dt/3;y+=vy*dt/3;
        if(x<18||x>702){x=ox;vx*=-.89;}
        if(y<18||y>462){y=oy;vy*=-.89;}
        for(const [u,v,w,h] of walls())if(hit({x,y},u-11,v-11,w+22,h+22)){
          if(ox<=u-11||ox>=u+w+11){vx*=-.86;x=ox;}else{vy*=-.86;y=oy;}
        }
        if(hypot(x-cup.x,y-cup.y)<21){
          gain(100,cup.x,cup.y);hole++;shots+=2;x=88;y=90+rand(310);cup.y=60+rand(360);vx=vy=0;break;
        }
      }
      vx*=.984;vy*=.984;
      if(hypot(vx,vy)<13){vx=vy=0;if(!shots)end('Out of shots');}
    },draw(){
      game.message=shots+' strokes';
      box(6,6,708,468,'#147957',15);
      for(let j=0;j<9;j++)box(15+j*80,8,36,464,'#ffffff0e',6);
      for(const w of walls())box(...w,'#28384c',9);
      dot(cup.x,cup.y,21,ink);line(white,3,cup.x,cup.y,cup.x,cup.y-54);
      poly(pink,cup.x,cup.y-54,cup.x+40,cup.y-43,cup.x,cup.y-32);
      if(aim)line(gold,3,x,y,aim.x,aim.y);
      gem(x,y,12,white);
    }};
  };
  games['volley-wall']=()=>{
    let x=360,y=240,vx=287,vy=172,bat=240,rival=240;
    const move=p=>bat=clamp(p.y,54,426);
    return {down:move,move,tick(dt){
      bat=clamp(bat+axis('Down','Up')*490*dt,54,426);
      rival=clamp(rival+clamp(y-rival,-225*dt,225*dt),58,422);
      x+=vx*dt;y+=vy*dt;
      if(y<14||y>466){vy*=-1;y=clamp(y,14,466);}
      if(vx<0&&x<64&&x>37&&abs(bat-y)<65){vx=min(650,-vx+20);vy=(y-bat)*6;gain(10,x,y);}
      if(vx>0&&x>656&&x<688&&abs(rival-y)<62){vx*=-1;vy=(y-rival)*6+rand(119)-59;}
      if(x<0||x>720){
        if(x<0)miss(34,y);else gain(60,680,y);
        x=360;y=240;vx=-308;vy=rand(350)-175;
      }
    },draw(){
      for(let j=0;j<16;j++)box(357,j*30,6,14,'#ffffff44',3);
      box(32,bat-54,19,108,mint,9);box(669,rival-51,19,102,pink,9);
      for(let i=1;i<7;i++)dot(x-vx*i*.012,y-vy*i*.012,13-i*1.6,'#b8f5ff5b');
      gem(x,y,13,white);
    }};
  };
  games['ice-curl']=()=>{
    const stones=[],origin={x:360,y:416};
    let aim=null,settled=true;
    return {down(p){if(settled)aim=p;},move(p){if(aim)aim=p;},up(){
      if(!aim)return;
      const dx=aim.x-360,dy=min(-1,aim.y-416),f=min(1.7,605/hypot(dx,dy));
      stones.push({...origin,vx:dx*f,vy:dy*f});aim=null;settled=false;
    },tick(dt){
      if(settled)return;
      for(const [i,a] of stones.entries()){
        a.x+=a.vx*dt;a.y+=a.vy*dt;a.vx*=.978;a.vy*=.978;
        if(a.x<178||a.x>542){a.x=clamp(a.x,178,542);a.vx*=-.72;}
        if(a.y<18||a.y>462){a.y=clamp(a.y,18,462);a.vy*=-.72;}
        for(const b of stones.slice(i+1)){
          const d=dist(a,b);if(!d||d>=36)continue;
          const u=(a.x-b.x)/d,v=(a.y-b.y)/d,j=(b.vx-a.vx)*u+(b.vy-a.vy)*v;
          if(j>0){a.vx+=u*j;a.vy+=v*j;b.vx-=u*j;b.vy-=v*j;}
          a.x+=u*(36-d)*.5;a.y+=v*(36-d)*.5;b.x-=u*(36-d)*.5;b.y-=v*(36-d)*.5;
        }
      }
      if(stones.every(s=>hypot(s.vx,s.vy)<12)){
        settled=true;
        stones.forEach(s=>s.vx=s.vy=0);
        game.score=stones.reduce((n,s)=>n+max(0,5-floor(hypot(s.x-360,s.y-130)/25))*10,0);
        if(stones.length===5)end('Five stones down');
      }
    },draw(){
      game.message=(5-stones.length)+' left';
      box(160,0,400,480,'#c2eefa');target(360,130,125);line(blue,4,160,321,560,321);
      if(aim)line(ink,4,360,416,aim.x,aim.y);
      for(const a of settled?[...stones,origin]:stones){gem(a.x,a.y,18,'#405078');box(a.x-12,a.y-6,24,12,gold,5);}
    }};
  };
  games['gear-shift']=()=>{
    let gear=1,rpm=0,distance=0,cool=0,bonus=0;
    function shift(){
      if(cool>0||gear>=6)return;
      if(rpm>=.75&&rpm<=.91){bonus+=9;gain(50,360,133);}
      else cool=.47;
      gear++;rpm=.18;
    }
    return {down:shift,key(k){if(k===' ')shift();},tick(dt){
      cool-=dt;rpm=min(1,rpm+dt*(.82-gear*.065));
      distance+=(cool>0?10:gear*10+bonus+rpm*9)*dt;
      game.message='Gear '+gear+' · '+floor(distance)+' m';
      if(distance>=600){gain(300);end('Finish line');}else if(game.t>=11.5)end('Rival finished first');
    },draw(){
      for(let i=0;i<2;i++){
        const d=i?distance:game.t*600/11.5,y=i?208:85,x=67+d*.96;
        box(0,y-50,720,100,'#192039');line(white,2,0,y+47,720,y+47);
        for(let j=0;j<12;j++)box(651,y-47+j*8,18,7,j%2?white:ink);
        box(x-44,y-22,88,44,i?mint:pink,14);box(x-17,y-19,38,38,ink,8);box(x-11,y-16,20,32,i?mint:pink,6);
        line(gold,5,x-47,y,x-52-rpm*23,y);
      }
      box(60,330,600,43,ink,12);box(510,330,96,43,lime,6);box(55+rpm*600,320,10,63,white,4);
      label(cool>0?'Slow shift':gear===6?'Top gear':'SHIFT IN GREEN',360,416,26,white);
    }};
  };
  games['bubble-bay']=()=>{
    const b=board(12,9,45,90,12),cells=seq(108,i=>i<48?rand(4):-1);
    let angle=-PI/2,ball,ammo=0,misses=0;
    const reload=()=>{ammo=pick(cells.filter(v=>v>=0))??0;};
    reload();
    function aim(p){angle=clamp(Math.atan2(min(-1,p.y-445),p.x-360),-2.82,-.32);}
    function fire(){if(!ball)ball={x:360,y:445,vx:550*cos(angle),vy:550*sin(angle)};}
    function land(){
      const empty=seq(108).filter(i=>cells[i]<0&&(i<12||dirs.some(d=>cells[step(i,d,12,9)]>=0)));
      if(!empty.length)return end('Bay full');
      const distance=i=>{const [x,y]=b.pos(i);return hypot(x-ball.x,y-ball.y);};
      const i=empty.sort((a,b)=>distance(a)-distance(b))[0];
      cells[i]=ammo;ball=null;
      const group=new Set([i]);
      group.forEach(k=>dirs.forEach(d=>{const j=step(k,d,12,9);if(cells[j]===ammo)group.add(j);}));
      if(group.size>=3){
        group.forEach(k=>cells[k]=-1);gain(10*group.size,...b.pos(i));
        if(!cells.some(v=>v>=0))return end('Bay cleared');
      }else if(++misses===5){
        misses=0;
        if(cells.slice(-12).some(v=>v>=0))return end('Bay full');
        cells.splice(-12);cells.unshift(...seq(12,()=>rand(4)));
      }
      if(cells.slice(-12).some(v=>v>=0))return end('Waterline reached');
      reload();
    }
    return {down:aim,move:aim,up:fire,key(k){if(k===' ')fire();},tick(dt){
      angle=clamp(angle+axis()*dt*1.6,-2.82,-.32);
      if(!ball)return;
      ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
      if(ball.x<111||ball.x>609){ball.x=clamp(ball.x,111,609);ball.vx*=-1;}
      if(ball.y<36||cells.some((v,i)=>v>=0&&hypot(b.pos(i)[0]-ball.x,b.pos(i)[1]-ball.y)<42))land();
    },draw(){
      b.grid();game.message='Row in '+(5-misses)+' misses';
      cells.forEach((v,i)=>{if(v>=0)gem(...b.pos(i),21,colors[v]);});
      line(pink,2,90,373,630,373);
      if(ball)gem(ball.x,ball.y,21,colors[ammo]);
      else{line(white,4,360,445,360+cos(angle)*72,445+sin(angle)*72);gem(360,445,22,colors[ammo]);}
    }};
  };
  games['nova-survivor']=()=>{
    let x=360,y=240,goal=null,cool=0,shot=0,shield=0;
    const swarm=seq(6,i=>({x:360+270*cos(i),y:240+200*sin(i)})),lasers=[];
    const move=p=>goal=p;
    return {down:move,move,tick(dt){
      const dx=axis(),dy=axis('Down','Up');
      if(dx||dy)goal=null;
      const u=goal?goal.x-x:dx,v=goal?goal.y-y:dy,n=hypot(u,v)||1;
      const stepSize=goal?min(n,220*dt):220*dt;
      x=clamp(x+u/n*stepSize,18,702);y=clamp(y+v/n*stepSize,18,462);
      shield-=dt;
      if((cool-=dt)<0){
        const side=rand(4);
        swarm.push({x:side<2?side*720:rand(720),y:side<2?rand(480):(side-2)*480});
        cool=max(.095,.55-game.t*.009);
      }
      for(let i=swarm.length-1;i>=0;i--){
        const o=swarm[i],r=hypot(x-o.x,y-o.y)||1;
        const f=(46+1.65*game.t)*dt/r;
        o.x+=(x-o.x)*f;o.y+=(y-o.y)*f;
        if(r<26){if(shield<=0){miss(x,y);shield=1;}swarm.splice(i,1);}
      }
      if((shot-=dt)<0&&swarm.length){
        const near=o=>hypot(o.x-x,o.y-y);
        const o=swarm.reduce((a,b)=>near(a)<near(b)?a:b);
        if(near(o)<219){
          swarm.splice(swarm.indexOf(o),1);gain(10,o.x,o.y);
          lasers.push({x:o.x,y:o.y,t:.12});shot=max(.17,.38-game.score/5000);
        }
      }
      while(lasers[0]&&(lasers[0].t-=dt)<=0)lasers.shift();
    },draw(){
      dot(x,y,219,'#59faff0d');
      for(const o of swarm){dot(o.x,o.y,14,pink);dot(o.x,o.y,7,ink);dot(o.x,o.y,3,gold);}
      for(const o of lasers)line(lime,5,x,y,o.x,o.y);
      if(shield>0)dot(x,y,34,'#77ecff66');
      ship(x,y,game.t*2,mint);
    }};
  };
  games['castle-pop']=()=>{
    let angle=-.8,ball,shots=8;
    const blocks=seq(13,i=>({x:462+(i%4)*52,y:379-floor(i/4)*54}));
    function aim(p){angle=clamp(Math.atan2(min(-1,p.y-398),max(1,p.x-74)),-1.5,-.02);}
    function fire(){if(!ball&&shots){ball={x:74,y:398,vx:665*cos(angle),vy:665*sin(angle)};shots--;}}
    return {down:aim,move:aim,up:fire,key(k){if(k===' ')fire();},tick(dt){
      angle=clamp(angle+axis('Down','Up')*dt,-1.5,-.02);
      if(!ball)return;
      ball.vy+=dt*710;ball.x+=dt*ball.vx;ball.y+=dt*ball.vy;
      if(blocks.some(o=>abs(o.x-ball.x)<35&&abs(o.y-ball.y)<35)||ball.y>408||ball.x>725){
        for(let i=blocks.length-1;i>=0;i--)if(dist(blocks[i],ball)<98){
          gain(20,blocks[i].x,blocks[i].y);blocks.splice(i,1);
        }
        burst(ball.x,ball.y,orange);ball=null;
        if(!blocks.length)end('Castle cleared');else if(!shots)end('No shots left');
      }
    },draw(){
      game.message=shots+' shots';
      box(0,415,720,65,'#453464');
      blocks.forEach(o=>{box(o.x-25,o.y-25,50,50,orange,6);box(o.x-21,o.y-21,42,42,'#a34935',5);line(gold,5,o.x-18,o.y+18,o.x+18,o.y-18);});
      for(let i=1;i<=9;i++){const t=i*.055;dot(74+665*t*cos(angle),398+665*t*sin(angle)+355*t*t,3,white);}
      line(blue,31,74,398,74+65*cos(angle),398+65*sin(angle));gem(74,398,28,purple);
      if(ball)gem(ball.x,ball.y,13,gold);
    }};
  };
  games['garden-guard']=()=>{
    const towers=seq(8,i=>({x:96+i%4*176,y:i<4?154:323,rank:0,cool:0}));
    const bugs=[],route=[[0,65],[620,65],[620,239],[94,239],[94,415],[720,415]];
    let cash=120,wave=0,next=3;
    function buy(i){
      const t=towers[i];if(!t||t.rank>=3||cash<40)return;
      cash-=40;t.rank++;burst(t.x,t.y,mint);
    }
    return {key:k=>buy(+k-1),down(p){buy(towers.findIndex(t=>dist(t,p)<51));},tick(dt){
      if((next-=dt)<=0){
        const hp=3+floor(wave/5);
        bugs.push({x:0,y:65,hp,max:hp,leg:1});wave++;next=max(.46,1.55-wave*.023);
      }
      for(let i=bugs.length-1;i>=0;i--){
        const o=bugs[i],[x,y]=route[o.leg],n=hypot(x-o.x,y-o.y),s=(63+wave*1.25)*dt;
        if(n<=s){o.x=x;o.y=y;if(++o.leg===route.length){miss(x,y);bugs.splice(i,1);}}
        else{o.x+=s*(x-o.x)/n;o.y+=s*(y-o.y)/n;}
      }
      for(const t of towers)if(t.rank&&(t.cool-=dt)<=0){
        const o=bugs.find(o=>dist(o,t)<164);
        if(o){
          t.aim={x:o.x,y:o.y};t.cool=.64;
          if((o.hp-=t.rank)<=0){gain(20,o.x,o.y);cash+=12;bugs.splice(bugs.indexOf(o),1);}
        }
      }
    },draw(){
      game.message=cash+' seeds · cost 40';
      line('#193948',56,...route.flat());line('#73a98d',4,...route.flat());
      for(const o of bugs){gem(o.x,o.y,16,pink);box(o.x-18,o.y-25,36*o.hp/o.max,5,lime);}
      towers.forEach((t,i)=>{
        if(t.aim&&t.cool>.5)line(lime,4,t.x,t.y,t.aim.x,t.aim.y);
        dot(t.x,t.y,39,t.rank?colors[t.rank+1]:'#454569');
        dot(t.x,t.y,33,ink);label((i+1)+'',t.x,t.y,27,white);
        label(t.rank?'★'.repeat(t.rank):'+',t.x,t.y+47,18,gold);
      });
    }};
  };
  games['treasure-claw']=()=>{
    let angle=0,len=44,mode=0,caught=null;
    const rocks=seq(16,i=>({x:65+i%8*84,y:215+floor(i/8)*134+rand(76),value:pick([10,25,50])}));
    const head=()=>({x:360+len*sin(angle),y:30+len*cos(angle)});
    function drop(){if(!mode)mode=1;}
    return {down:drop,key:k=>{if(k===' ')drop();},tick(dt){
      if(game.t>=45)return end('Shift over');
      if(!mode)angle=sin(game.t*1.81)*1.16;
      else{
        len+=dt*(mode>0?455:caught?-222:-495);
        const p=head();
        if(mode>0){
          const i=rocks.findIndex(r=>dist(r,p)<26);
          if(i>=0){caught=rocks.splice(i,1)[0];mode=-1;}
          else if(!hit(p,9,0,702,465))mode=-1;
        }
        if(len<44){if(caught)gain(caught.value,p.x,p.y);caught=null;mode=0;len=44;if(!rocks.length)end('All recovered');}
      }
    },draw(){
      game.message=Math.ceil(45-game.t)+' s';
      const p=head();
      line(white,4,360,30,p.x,p.y);box(284,10,152,23,orange,9);
      line(blue,7,p.x-16,p.y+16,p.x-16,p.y,p.x,p.y-12,p.x+16,p.y,p.x+16,p.y+16);
      for(const r of caught?rocks.concat({...caught,...p}):rocks){
        gem(r.x,r.y,23,r.value===50?gold:r.value===25?mint:purple);
        label(r.value,r.x,r.y,19,ink);
      }
    }};
  };
  games['fruit-flick']=()=>{
    const fruit=[],trail=[];
    let cool=.75,prev;
    const add=()=>fruit.push({x:130+rand(460),y:504,vx:rand(211)-105,vy:-670-rand(161),kind:rand(6)});
    add();Object.assign(fruit[0],{x:360,y:408,vy:-610,kind:2});
    function slice(p){
      const a=prev||p,dx=p.x-a.x,dy=p.y-a.y;
      for(let i=fruit.length-1;i>=0;i--){
        const f=fruit[i],t=clamp(((f.x-a.x)*dx+(f.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
        if(hypot(f.x-a.x-t*dx,f.y-a.y-t*dy)<32){
          if(f.kind===5)miss(f.x,f.y);else gain(15,f.x,f.y);
          fruit.splice(i,1);
        }
      }
      prev=p;trail.push({...p,t:game.t});
    }
    return {down:slice,move:slice,up(){prev=null;trail.length=0;},tick(dt){
      if((cool-=dt)<0){add();cool=max(.19,.73-game.t*.01);}
      while(trail.length&&game.t-trail[0].t>.16)trail.shift();
      for(let i=fruit.length-1;i>=0;i--){
        const f=fruit[i];f.x+=dt*f.vx;f.vy+=920*dt;f.y+=dt*f.vy;
        if(f.x<33||f.x>687)f.vx*=-1;
        if(f.y>531){if(f.kind!==5)miss(f.x,448);fruit.splice(i,1);}
      }
    },draw(){
      fruit.forEach(f=>{
        if(f.kind===5){dot(f.x,f.y,34,pink);dot(f.x,f.y,29,ink);label('×',f.x,f.y,34,pink);}
        else{gem(f.x,f.y,31,colors[f.kind]);line(lime,9,f.x,f.y-29,f.x+13,f.y-41);}
      });
      if(trail.length>1)line(white,5,...trail.flatMap(p=>[p.x,p.y]));
    }};
  };
  // Quiet games. No timer while planning a move.
  function swipe(fn){
    let start;
    return {key(k){if(arrow(k)>=0)fn(arrow(k));},down(p){start=p;},up(p){
      if(!start)return;
      const dx=p.x-start.x,dy=p.y-start.y;start=null;
      if(hypot(dx,dy)>12)fn(abs(dx)>abs(dy)?dx>0?0:2:dy>0?1:3);
    }};
  }
  games['tile-forge']=()=>{
    const b=board(4,4,108),a=seq(16,()=>0);
    function spawn(){
      const list=seq(16).filter(i=>!a[i]);
      if(list.length)a[pick(list)]=rand(6)?1:2;
    }
    for(let i=0;i<5;i++)spawn();
    function slide(dir){
      const prev=a.join();
      for(let i=0;i<4;i++){
        const row=seq(4,j=>dir%2?i+j*4:i*4+j);
        if(dir<2)row.reverse();
        const v=row.map(j=>a[j]).filter(Boolean);
        for(let k=0;k<v.length-1;k++)if(v[k]===v[k+1]){
          v[k]++;v.splice(k+1,1);gain(2**v[k],...b.pos(row[k]));
        }
        row.forEach((j,k)=>a[j]=v[k]||0);
      }
      if(prev!==a.join())spawn();
      if(a.every((n,i)=>n&&dirs.every(d=>a[step(i,d,4)]!==n)))end('Forge full');
    }
    return {...swipe(slide),draw(){
      b.grid();a.forEach((v,i)=>{b.tile(i,v?colors[(v-1)%6]:undefined,99);if(v)label(2**v,...b.pos(i),v>9?25:35,ink);});
    }};
  };
  games['word-vines']=()=>{
    const words=shuffle(['MANGO','BLOOM','OCEAN','CORAL','ROBOT','STORM','WAVES','FLAME','RIVER','FROST','GRAPE','TIGER','GHOST','CLOUD','PLANT','HEART','PIXEL','LIGHT','EARTH','GRASS']);
    const b=board(5,5,78,165,76);
    let a,path=[],word;
    function deal(){
      word=words.pop();if(!word)return end('All vines found');
      a=seq(25,()=>pick('ABCDEFGHIJKLMNOPQRSTUVWXYZ'));
      let route;
      do{
        route=[rand(25)];
        while(route.length<5){
          const next=dirs.map(d=>step(route.at(-1),d,5)).filter(i=>i>=0&&!route.includes(i));
          if(!next.length)break;
          route.push(pick(next));
        }
      }while(route.length<5);
      route.forEach((j,k)=>a[j]=word[k]);path=[];
    }
    deal();
    return {down(p){
      const i=b.cell(p);
      if(i===path.at(-1)){path.pop();return;}
      if(i<0||path.includes(i)||a[i]!==word[path.length]||path.length&&!dirs.some(d=>step(path.at(-1),d,5)===i)){
        path=[];return;
      }
      path.push(i);
      if(path.length===5){gain(50,...b.pos(i));deal();}
    },draw(){
      b.grid();label(word||'Complete',360,37,32,gold);
      a.forEach((v,i)=>{b.tile(i,path.includes(i)?lime:'#39436b');label(v,...b.pos(i),31,path.includes(i)?ink:white);});
    }};
  };
  games['lantern-maze']=()=>{
    const n=13,b=board(n,n,34),neighbours=seq(n*n,()=>[]),stack=[0];
    let pos=0;const seen=new Set([0]);
    while(stack.length){
      const i=stack.at(-1),next=dirs.map(d=>step(i,d,n)).filter(j=>j>0&&!neighbours[j].length);
      if(!next.length){stack.pop();continue;}
      const j=pick(next);neighbours[i].push(j);neighbours[j].push(i);stack.push(j);
    }
    function walk(d){
      const j=step(pos,dirs[d],n);
      if(!neighbours[pos].includes(j))return;
      pos=j;
      if(!seen.has(pos)){seen.add(pos);gain(2);}
      if(pos===n*n-1){gain(100,...b.pos(j));end('Exit reached');}
    }
    return {key:k=>{if(arrow(k)>=0)walk(arrow(k));},down(p){
      const [x,y]=b.pos(pos);
      walk(abs(p.x-x)>abs(p.y-y)?p.x>x?0:2:p.y>y?1:3);
    },draw(){
      b.grid();
      neighbours.forEach((list,i)=>list.filter(j=>j>i).forEach(j=>line('#314875',25,...b.pos(i),...b.pos(j))));
      for(const i of seen)dot(...b.pos(i),4,'#83eaff88');
      star(...b.pos(168),15);gem(...b.pos(pos),12,lime);
    }};
  };
  games['cargo-cove']=()=>{
    const b=board(7,7,62),maps=[
      ['#######','#     #','# $ . #','#  #  #','# . $ #','#  @  #','#######'],
      ['#######','# . . #','#     #','# $ $ #','#  @  #','#  #  #','#######'],
      ['#######','#  .  #','#  $  #','#  @  #','# $ $ #','#.   .#','#######'],
      ['#######','#  .  #','# $ $ #','#. @ .#','#  $  #','#     #','#######']
    ];
    let level=0,walls,boxes,goals,hero,undo=[];
    function setup(){
      const s=maps[level].join('');
      const where=c=>seq(49).filter(i=>s[i]===c);
      walls=where('#');boxes=where('$');goals=where('.');hero=s.indexOf('@');undo=[];
    }
    setup();
    function move(d){
      const j=step(hero,dirs[d],7),k=step(j,dirs[d],7),q=boxes.indexOf(j);
      if(walls.includes(j)||q>=0&&(walls.includes(k)||boxes.includes(k)))return;
      undo.push([hero,boxes.slice()]);hero=j;if(q>=0)boxes[q]=k;
      if(boxes.every(i=>goals.includes(i))){
        gain(100,...b.pos(j));if(level===maps.length-1)end('All cargo delivered');else{level++;setup();}
      }
    }
    return {key(k){
      if(k==='z'&&undo.length)[hero,boxes]=undo.pop();
      else if(arrow(k)>=0)move(arrow(k));
    },down(p){
      if(hit(p,600,205,108,63)){if(undo.length)[hero,boxes]=undo.pop();return;}
      const [x,y]=b.pos(hero);move(abs(p.x-x)>abs(p.y-y)?p.x>x?0:2:p.y>y?1:3);
    },draw(){
      game.message='Dock '+(level+1)+' / 4';b.grid();
      walls.forEach(i=>b.tile(i,'#495182'));goals.forEach(i=>star(...b.pos(i),23));
      boxes.forEach(i=>{b.tile(i,goals.includes(i)?mint:orange,51);label('×',...b.pos(i),31,ink);});
      gem(...b.pos(hero),21,blue);box(600,205,108,63,white,10);label('Undo',654,236,22,ink);
    }};
  };
  games['potion-sort']=()=>{
    // Reverse legal pours to scramble a solved state. Reversing these
    // single-ball steps always gives the player at least one solution.
    let level=0,selected=-1,tubes,history=[];
    const done=()=>tubes.every(t=>!t.length||t.length===4&&t.every(v=>v===t[0]));
    function deal(){
      const count=4+level;
      tubes=seq(count,i=>[i,i,i,i]).concat([[],[]]);
      for(let k=0;k<80;k++){
        const moves=[];
        tubes.forEach((t,i)=>{
          if(t.length>1&&t.at(-2)!==t.at(-1)||!t.length)return;
          tubes.forEach((other,j)=>{if(i!==j&&other.length<4)moves.push([i,j]);});
        });
        if(!moves.length)break;
        const [i,j]=pick(moves);tubes[j].push(tubes[i].pop());
      }
      if(done())tubes[count].push(tubes[0].pop());
      history=[];selected=-1;
    }
    deal();
    function select(i){
      if(i<0||i>=tubes.length)return;
      const t=tubes[i];
      if(selected<0){if(t.length)selected=i;return;}
      if(selected!==i&&t.length<4&&(!t.length||t.at(-1)===tubes[selected].at(-1))){
        history.push(tubes.map(t=>[...t]));t.push(tubes[selected].pop());sound(510);
        if(done()){gain(100,360,202);if(level===2)end('Lab complete');else{level++;deal();}}
      }
      selected=-1;
    }
    const undo=()=>{if(history.length)tubes=history.pop();selected=-1;};
    return {key(k){if(k==='z')undo();else if(+k)select(+k-1);},down(p){
      if(hit(p,292,396,136,58))undo();
      else if(p.y<385)select(floor((p.x-360)/84+tubes.length/2));
    },draw(){
      game.message='Lab '+(level+1)+' / 3';
      tubes.forEach((t,i)=>{
        const x=360+(i-(tubes.length-1)/2)*84;
        box(x-36,67,72,262,i===selected?lime:'#83b8ec',24);box(x-32,65,64,258,ink,20);
        t.forEach((v,j)=>gem(x,290-j*60-(i===selected&&j===t.length-1?29:0),27,colors[v]));
        label(i+1,x,356,26,white);
      });
      box(292,396,136,58,'#495587',10);label('Undo',360,425,24,white);
    }};
  };
  games['echo-lights']=()=>{
    const b=board(2,2,179,181,76),code=[rand(4),rand(4),rand(4)];
    let show=0,index=0,flash=-1,until=0;
    function press(i){
      if(i<0||i>3||show>=0)return;
      if(i!==code[index]){miss(...b.pos(i));index=0;show=0;return;}
      flash=i;until=game.t+.19;sound(395+i*95);
      if(++index===code.length){gain(10*index,...b.pos(i));code.push(rand(4));show=0;index=0;}
    }
    return {down:p=>press(b.cell(p)),key:k=>{if(+k)press(+k-1);},tick(dt){
      if(show>=0){show+=dt;if(show>.62+code.length*.64)show=-1;}
    },draw(){
      const t=(show-.55)/.64,active=show<0?game.t<until?flash:-1:t%1<.73?code[floor(t)]:-1;
      label(show>=0?'Watch '+code.length+' flashes':'Repeat · '+index+' / '+code.length,360,37,26,white);
      for(let i=0;i<4;i++){b.tile(i,active===i?white:colors[i]+'99',active===i?173:157);label(i+1,...b.pos(i),48,ink);}
    }};
  };
  games['block-bloom']=()=>{
    const b=board(8,8,55,32,20),a=seq(64,()=>0),shapes=[
      [[0,0]],[[0,0],[1,0]],[[0,0],[0,1],[0,2]],[[0,0],[1,0],[0,1]],[[0,0],[1,0],[1,1],[0,1]],
      [[0,0],[1,0],[2,0],[3,0]],[[0,0],[1,0],[2,0],[1,1]],[[0,0],[0,1],[0,2],[1,2]]
    ];
    let chosen=0;
    const options=seq(3,()=>rand(shapes.length));
    const cells=(m,i)=>shapes[m].map(d=>step(i,d,8));
    const fits=(m,i)=>cells(m,i).every(j=>j>=0&&!a[j]);
    return {key(k){if(+k>0&&+k<=3)chosen=+k-1;},down(p){
      if(p.x>=490){chosen=clamp(floor(p.y/160),0,2);return;}
      const i=b.cell(p),m=options[chosen];if(i<0||!fits(m,i))return;
      const tiles=cells(m,i);
      tiles.forEach(j=>a[j]=1+m%6);
      const clear=new Set();
      for(let n=0;n<8;n++)for(const row of [seq(8,k=>n*8+k),seq(8,k=>k*8+n)])
        if(row.every(j=>a[j]))row.forEach(j=>clear.add(j));
      clear.forEach(j=>a[j]=0);gain(tiles.length+clear.size*5,...b.pos(i));
      options[chosen]=rand(shapes.length);
      if(!options.some(t=>seq(64).some(k=>fits(t,k))))end('Grid full');
    },draw(){
      b.grid();a.forEach((v,i)=>b.tile(i,colors[v-1]));
      options.forEach((m,i)=>{
        box(500,14+i*160,199,129,chosen===i?'#536b89':'#202342',12);
        for(const [x,y] of shapes[m])box(539+x*33,32+i*160+y*33,30,30,colors[m%6],6);
        dot(554,47+i*160,5,ink);
        label(i+1,518,79+i*160,19,white);
      });
    }};
  };
  games['sunset-golf']=()=>{
    const deck=shuffle(seq(52)),cols=seq(7,()=>deck.splice(0,5));
    let card=deck.pop();
    function can(n){return n!=null&&[1,12].includes(abs(n%13-card%13));}
    function play(i){
      if(i===7&&deck.length)card=deck.pop();
      else if(cols[i]&&can(cols[i].at(-1))){card=cols[i].pop();gain(10,99+i*87,210);}
      else return;
      if(cols.every(a=>!a.length)){gain(200);end('Table cleared');}
      else if(!deck.length&&!cols.some(a=>can(a.at(-1))))end('No moves left');
    }
    function drawCard(n,x,y){
      box(x,y,78,101,white,10);
      label(['A',2,3,4,5,6,7,8,9,10,'J','Q','K'][n%13],x+22,y+20,24,ink);
      label('♠♥♣♦'[floor(n/13)],x+39,y+63,32,floor(n/13)%2?pink:ink);
    }
    return {key:k=>{if(k===' ')play(7);else if(+k)play(+k-1);},down(p){
      if(hit(p,189,332,120,122))play(7);
      else if(p.y<316)play(floor((p.x-60)/87));
    },draw(){
      cols.forEach((stack,i)=>stack.forEach((n,j)=>drawCard(n,60+i*87,24+j*46)));
      box(202,344,83,103,purple,10);label(deck.length,243,386,28,ink);label('Draw',243,420,19,ink);
      drawCard(card,327,344);label('±1',489,397,38,gold);
    }};
  };
  games['laser-bend']=()=>{
    const b=board(7,7,60),mirrors=new Map(),light=[];
    let level=0,targetY,entry;
    function trace(){
      let x=-1,y=entry,dx=1,dy=0;
      light.length=0;light.push([129,60+60*y]);
      for(let j=0;j<200;j++){
        x+=dx;y+=dy;
        if(x<0||x>6||y<0||y>6){
          light.push([180+x*60-dx*9,60+y*60-dy*9]);
          return x===7&&y===targetY;
        }
        const k=x+y*7;
        if(mirrors.has(k)){
          light.push(b.pos(k));
          [dx,dy]=mirrors.get(k)?[dy,dx]:[-dy,-dx];
        }
      }
      return false;
    }
    function deal(){
      mirrors.clear();
      const rows=shuffle(seq(7)),xs=level===0?[1,4]:level===1?[0,2,4,6]:[0,1,2,3,4,6];
      entry=rows[0];targetY=rows[xs.length/2];
      xs.forEach((x,i)=>{
        const j=floor(i/2);
        mirrors.set(x+rows[j+i%2]*7,rows[j+1]>rows[j]);
      });
      const route=new Set(mirrors.keys());
      for(let i=0;i<49;i++)if(!route.has(i)&&!rows.slice(0,xs.length/2+1).includes(floor(i/7))&&!xs.includes(i%7)&&rand(3)===0)mirrors.set(i,!!rand(2));
      for(const i of route)if(rand(2))mirrors.set(i,!mirrors.get(i));
      if(trace()){
        const first=xs[0]+entry*7;
        mirrors.set(first,!mirrors.get(first));
      }
      trace();
    }
    deal();
    return {down(p){
      const i=b.cell(p);if(!mirrors.has(i))return;
      mirrors.set(i,!mirrors.get(i));
      if(trace()){gain(100,625,60+60*targetY);if(++level===5)end('All beams linked');else deal();}
    },draw(){
      game.message='Beam '+min(level+1,5)+' / 5';b.grid();
      for(let i=0;i<49;i++)b.tile(i);
      for(const [i,v] of mirrors){
        const [x,y]=b.pos(i);line(white,8,x-20,y+(v?-20:20),x+20,y+(v?20:-20));
      }
      target(627,60+60*targetY,20);gem(125,60+60*entry,15,mint);
      line('#62ffbf66',13,...light.flat());line(mint,4,...light.flat());
    }};
  };
  games['queen-grove']=()=>{
    const b=board(8,8,55),queens=new Set();
    const clash=(i,j)=>i%8===j%8||floor(i/8)===floor(j/8)||abs(i%8-j%8)===abs(floor(i/8)-floor(j/8));
    // A symmetry of a known solution supplies two compatible starting clues.
    const solution=[0,4,7,5,2,6,1,3];
    if(rand(2))solution.reverse();
    if(rand(2))solution.forEach((x,y)=>solution[y]=7-x);
    const clues=shuffle(solution.map((x,y)=>x+y*8)).slice(0,2);
    clues.forEach(i=>queens.add(i));
    return {down(p){
      const i=b.cell(p);if(i<0||clues.includes(i))return;
      if(queens.has(i))queens.delete(i);
      else if(![...queens].some(q=>clash(q,i)))queens.add(i);
      else return;
      game.score=(queens.size-2)*25;sound(520);
      if(queens.size===8){gain(100,...b.pos(i));end('Eight safe queens');}
    },draw(){
      game.message=queens.size+' / 8';b.grid();
      for(let i=0;i<64;i++){
        const queen=queens.has(i);
        b.tile(i,queen?clues.includes(i)?gold:mint:[...queens].some(q=>clash(q,i))?'#462c54':'#46708d');
        if(queen)label('♛',...b.pos(i),38,ink);
        else if(![...queens].some(q=>clash(q,i)))dot(...b.pos(i),4,white);
      }
    }};
  };

  const mode=games[id]();
  if(!['star-patrol','rain-catcher','orbit-guard','firefly-hunt','prism-break','beat-track','river-relay','volley-wall','nova-survivor','garden-guard','fruit-flick','echo-lights'].includes(id))game.lives=null;
  return Object.assign(game,mode,{
    advance(dt){
      if(game.over)return;
      game.t+=dt;
      mode.tick?.(dt);
      for(let i=fx.length-1;i>=0;i--){
        const p=fx[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=420*dt;
        if((p.life-=dt)<0)fx.splice(i,1);
      }
    },
    animating(){return !!mode.tick || (!paint.reduced && fx.length>0);},
    paint(){
      mode.draw();
      if(!paint.reduced)for(const p of fx)dot(p.x,p.y,10*p.life,p.color);
    }
  });
}

if(typeof module!=='undefined')module.exports={miniGame};
else (() => {
  const stage=$('#mini'),g=gamesByNumber.get(+stage.dataset.id),canvas=stage.querySelector('canvas');
  const c=canvas.getContext('2d'),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const play=$('#miniStart'),pause=$('#miniPause'),cover=$('#miniCover'),info=$('#miniInfo');
  let mode='ready',game,frame,prev,bank=0,pointer=null,cursor={x:360,y:240},keyboard=false;
  const templates=()=>miniGame(g.id,art,beep);
  const art={
    reduced,
    box(x,y,w,h,fill,r=0){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();},
    dot(x,y,r,fill){c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill();},
    poly(fill,...pts){c.beginPath();for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.closePath();c.fillStyle=fill;c.fill();},
    line(color,width,...pts){c.beginPath();for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.lineWidth=width;c.strokeStyle=color;c.stroke();},
    label(t,x,y,size,color){c.font='800 '+size+'px DM,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(t,x,y);}
  };
  const best=$('#miniBest');
  let scale=1;
  function resize(width){
    if(!width)return;
    // Avoid reading layout inside the frame loop. Cap resolution at 2x.
    scale=Math.min(2,Math.max(1,Math.ceil(width*devicePixelRatio/360)/2));
    if(mode==='playing')wake();else if(game)draw();
  }
  function draw(){
    if(canvas.width!==720*scale){canvas.width=720*scale;canvas.height=480*scale;}
    c.setTransform(scale,0,0,scale,0,0);
    c.lineCap=c.lineJoin='round';
    const bg=c.createLinearGradient(0,0,720,480);
    bg.addColorStop(0,g.tint);bg.addColorStop(1,'#0b1029');
    art.box(0,0,720,480,bg);
    for(let i=0;i<74;i++)art.dot((i*157)%720,(i*71+(reduced?0:game.t*9))%480,1+i%2,'#ffffff30');
    game.paint();
    if(keyboard){
      const {x,y}=cursor;
      art.dot(x,y,10,'#131526');art.line('white',3,x-10,y,x+10,y);art.line('white',3,x,y-10,x,y+10);
    }
    const label=game.score+' pts'+(game.lives===null?'':' · '+Math.max(0,game.lives)+' ♥')+(game.message?' · '+game.message:'');
    const record='Best '+Math.max(game.score,state.best[g.i]||0);
    if(info.textContent!==label)info.textContent=label;
    if(best.textContent!==record)best.textContent=record;
  }
  function saveScore(){
    if(game.score>(state.best[g.i]||0)){state.best[g.i]=game.score;save();}
  }
  function stop(done){
    if(mode!=='playing')return;
    cancelAnimationFrame(frame);
    mode=done?'ended':'paused';
    game.keys.clear();releasePad();pointer=null;holding=false;
    if(g.id==='tide-surfer'||g.id==='fruit-flick')game.up();
    if(done)state.rounds++;
    saveScore();
    if(done)save();
    cover.hidden=false;
    pause.disabled=true;
    $('#miniTitle').textContent=done?game.over:'Paused';
    $('#miniDesc').textContent=done?game.score+' points':g.controls;
    play.textContent=done?'Play again':'Resume';
    play.focus({preventScroll:true});
  }
  // Turn-based puzzles sleep between inputs once their last spark fades.
  function wake(){
    if(mode!=='playing'||frame!=null)return;
    prev=performance.now();
    bank=1/60;
    frame=requestAnimationFrame(loop);
  }
  function loop(now){
    if(mode!=='playing')return;
    bank+=Math.min(.15,(now-prev)/1000);prev=now;
    if(bank<1/60){frame=requestAnimationFrame(loop);return;}
    while(bank>=1/60){game.advance(1/60);bank-=1/60;}
    draw();
    frame=null;
    if(game.over)stop(true);else if(game.animating())frame=requestAnimationFrame(loop);
  }
  function start(reset){
    if(mode==='playing')cancelAnimationFrame(frame);
    releasePad();
    if(reset){saveScore();game=templates();keyboard=false;pointer=null;holding=false;bank=0;cursor={x:360,y:240};}
    mode='playing';cover.hidden=true;pause.disabled=false;
    canvas.focus({preventScroll:true});
    prev=performance.now();frame=requestAnimationFrame(loop);
  }
  function locate(e){
    const r=canvas.getBoundingClientRect();
    return {x:(e.clientX-r.left)*720/r.width,y:(e.clientY-r.top)*480/r.height};
  }
  for(const event of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','keydown','keyup']){
    canvas.addEventListener(event,e=>{if(event!=='pointermove'||e.pointerId===pointer)wake();});
  }
  canvas.onpointerdown=e=>{
    if(mode!=='playing'||pointer!==null||game.over)return;
    e.preventDefault();canvas.focus({preventScroll:true});
    pointer=e.pointerId;canvas.setPointerCapture(pointer);keyboard=false;
    game.down?.(locate(e));
  };
  canvas.onpointermove=e=>{if(mode==='playing'&&!game.over&&pointer===e.pointerId)game.move?.(locate(e));};
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(pointer!==e.pointerId)return;
    pointer=null;if(mode==='playing'&&!game.over)game.up?.(locate(e));
  };
  let holding=false;
  canvas.onkeydown=e=>{
    if(mode!=='playing'||game.over||e.ctrlKey||e.altKey||e.metaKey)return;
    const k=e.key.length===1?e.key.toLowerCase():e.key;
    if(k==='Tab')return;
    e.preventDefault();
    if(k==='p'||k==='Escape')return stop(false);
    if(k==='r'&&g.id!=='firefly-hunt')return start(true);
    if(g.aim&&k.startsWith('Arrow')){
      keyboard=true;
      const d=e.shiftKey?4:20;
      cursor={x:Math.max(1,Math.min(719,cursor.x+(k==='ArrowRight'?d:k==='ArrowLeft'?-d:0))),
        y:Math.max(1,Math.min(479,cursor.y+(k==='ArrowDown'?d:k==='ArrowUp'?-d:0)))};
      if(holding)game.move?.(cursor);
    }else if(k==='Enter'&&!e.repeat){keyboard=true;holding=true;game.down?.(cursor);}
    else{
      game.keys.add(k);
      if(!e.repeat){game.key?.(k);if(k===' '&&g.id==='tide-surfer')game.down();}
    }
  };
  canvas.onkeyup=e=>{
    if(mode!=='playing')return;
    game.keys.delete(e.key.length===1?e.key.toLowerCase():e.key);
    if(e.key==='Enter'&&holding){holding=false;game.up?.(cursor);}
    if(e.key===' '&&g.id==='tide-surfer')game.up();
  };
  // Thumb controls use the same directions as the keyboard without dispatching
  // synthetic key events. Two different fingers can steer diagonally.
  const pad=document.createElement('div');
  pad.className='thumbPad';
  pad.setAttribute('role','group');
  pad.setAttribute('aria-label','Direction controls');
  const directions=['coil-garden','river-relay','nova-survivor','tile-forge','lantern-maze','cargo-cove'].includes(g.id)
    ? ['Left','Up','Down','Right']
    : ['prism-break','star-patrol','rain-catcher','orbit-guard'].includes(g.id)?['Left','Right']
    : g.id==='volley-wall'?['Up','Down']:[];
  const pressed=new Map();
  function release(id){
    const control=pressed.get(id);
    if(!control)return;
    pressed.delete(id);
    game.keys.delete(control.value);
    control.classList.remove('pressed');
  }
  function releasePad(){for(const id of pressed.keys())release(id);}
  for(const direction of directions){
    const control=document.createElement('button');
    control.value='Arrow'+direction;
    control.setAttribute('aria-label',direction);
    control.textContent={Left:'←',Right:'→',Up:'↑',Down:'↓'}[direction];
    control.onpointerdown=e=>{
      if(mode!=='playing'||game.over||control.classList.contains('pressed'))return;
      e.preventDefault();
      control.setPointerCapture(e.pointerId);
      pressed.set(e.pointerId,control);
      control.classList.add('pressed');
      game.keys.add(control.value);
      game.key?.(control.value);
      wake();
    };
    control.onpointerup=control.onpointercancel=control.onlostpointercapture=e=>release(e.pointerId);
    control.onclick=e=>{
      if(e.detail || mode!=='playing'||game.over)return;
      game.key?.(control.value);
      if(!game.key){
        game.keys.add(control.value);
        const current=game;
        setTimeout(()=>current.keys.delete(control.value),125);
      }
      wake();
    };
    pad.append(control);
  }
  if(directions.length)stage.append(pad);
  canvas.onblur=()=>{game.keys.clear();releasePad();holding=false;};
  window.pauseGame=()=>stop(false);
  window.addEventListener('blur',window.pauseGame);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop(false);});
  window.addEventListener('pagehide',saveScore);
  play.onclick=()=>start(mode==='ended');
  pause.onclick=()=>stop(false);
  $('#miniRestart').onclick=()=>start(true);
  game=templates();
  resize(canvas.clientWidth);
  if(window.ResizeObserver)new ResizeObserver(([entry])=>resize(entry.contentRect.width)).observe(canvas);
  play.disabled=$('#miniRestart').disabled=false;
  if(new URLSearchParams(location.search).has('play'))start(false);
})();
