'use strict';
// PlayingMonkey arcade art. World units, collision boxes and course randomness
// stay in the simulation. All poses are derived from its clock and state.
const art = (() => {
  const {sin, cos, abs, PI} = Math, sides = [-1, 1], tau = 2 * PI;
  const ink = '#11142e', white = '#ffffff', aqua = '#57faff', gold = '#ffca38';
  const layers = new Map();
  let c, clock, title, scale, viewport = 960;
  function resize(width) {
    if (width > 0) viewport = width;
  }
  function begin() {
    c = ctx;
    clock = reduced ? 0 : time;
    const density = clamp(Math.ceil(viewport * (window.devicePixelRatio || 1) / 360) / 2, 1, 2);
    if (scale !== density || title !== game.i) {
      if (scale !== density) {
        canvas.width = 720 * density;
        canvas.height = 400 * density;
        c.setTransform(density, 0, 0, density, 0, 0);
        scale = density;
      }
      title = game.i;
      layers.clear();
    }
    c.lineJoin = c.lineCap = 'round';
  }
  // Only cache static surfaces. Keys never include a position, score or time.
  function stamp(key, x, y, w, h, draw, ratio = scale) {
    let layer = layers.get(key);
    if (!layer) {
      layer = document.createElement('canvas');
      layer.width = Math.ceil(w * ratio);
      layer.height = Math.ceil(h * ratio);
      const previous = c;
      c = layer.getContext('2d');
      c.scale(layer.width / w, layer.height / h);
      c.lineJoin = c.lineCap = 'round';
      draw();
      c = previous;
      layers.set(key, layer);
    }
    c.drawImage(layer, x, y, w, h);
  }
  function at(x, y, angle, draw, sx = 1, sy = sx) {
    c.save();
    c.translate(x, y);
    if (angle) c.rotate(angle);
    if (sx !== 1 || sy !== 1) c.scale(sx, sy);
    draw();
    c.restore();
  }
  function stops(g, colors) {
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  const fade = (y, h, ...colors) => stops(c.createLinearGradient(0,y,0,y+h),colors);
  const across = (x, w, ...colors) => stops(c.createLinearGradient(x,0,x+w,0),colors);
  const lit = (x, y, r, ...colors) => stops(c.createRadialGradient(x,y,0,x,y,r),colors);
  function paint(p, fill, edge, width = 1) {
    if (fill) { c.fillStyle = fill; c.fill(p); }
    if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(p); }
  }
  function path(d, ...style) { paint(new Path2D(d), ...style); }
  function box(x, y, w, h, r, ...style) {
    const p = new Path2D();
    p.roundRect(x, y, w, h, r);
    paint(p, ...style);
  }
  function oval(x, y, w, h, ...style) {
    const p = new Path2D();
    p.ellipse(x, y, w, h, 0, 0, tau);
    paint(p, ...style);
  }
  function disc(x,y,r,...style) { oval(x,y,r,r,...style); }
  function aura(x,y,r,color) { disc(x,y,r,lit(x,y,r,color,color.slice(0,7)+'00')); }
  function stroke(color,w,...coords) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    for (let i=0; i<coords.length; i+=2) c.lineTo(coords[i],coords[i+1]);
    c.stroke();
  }
  function shape(color,...coords) {
    c.fillStyle = color;
    c.beginPath();
    for (let i=0; i<coords.length; i+=2) c.lineTo(coords[i],coords[i+1]);
    c.closePath();
    c.fill();
  }
  function label(s,x,y,size,color=white) {
    c.font = '800 '+size+'px DM,sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(s,x,y);
  }
  function glint(x,y,r,color=white) {
    shape(color,x,y-r,x+r*.2,y-r*.2,x+r*.76,y,x+r*.2,y+r*.2,x,y+r,x-r*.2,y+r*.2,x-r*.76,y,x-r*.2,y-r*.2);
  }
  function star(x,y,r,n,inner,fill,edge) {
    const p = new Path2D();
    for (let j=0; j<n*2; j++) {
      const a=j*PI/n, b=j%2?r*inner:r;
      p.lineTo(x+sin(a)*b,y-cos(a)*b);
    }
    p.closePath();
    paint(p,fill,edge,1.6);
  }
  function coin(x,y,r) {
    aura(x,y,r*1.7,'#ffae3588');
    at(x,y,0,()=>{
      disc(0,0,14,across(-14,28,'#fe8717','#fff485','#ffa514'),'#9f410b',1.7);
      disc(0,0,10,fade(-10,20,'#f68a08','#ffe947'),'#ffffab',1.4);
      star(0,0,7,5,.6,'#fff8a4','#e98917');
    },r/14*(.27+.73*abs(cos(clock*4))),r/14);
    glint(5+x,y-r*.73,3+sin(clock*6)*2);
  }
  function bubble(x,y,r) {
    disc(x,y,r,lit(x,y,r,'#57faff05','#68aaff18','#53faff70'),aqua,1.5);
    at(x,y,clock,()=>path('M-8 -5 Q-6 -9 -2 -9',null,white,1),r/10);
  }
  function dust(color,count,speed,sway) {
    if (reduced) return;
    for (let i=0; i<count; i++) {
      const x=755-(i*173+clock*speed*(.67+i%4*.2))%790, y=29+i*47%283+sin(clock*2+i)*sway;
      stroke(color,1+i%2,x,y,x+speed/16,y-sin(clock*2+i)*sway/4);
    }
  }
  function sky(colors,x,y,r,tint) {
    stamp('sky',0,0,720,400,()=>{
      box(0,0,720,400,0,fade(0,400,...colors));
      aura(x,y,210,tint+'c4');
      disc(x,y,r,fade(y-r,r*2,'#fffef1',tint));
      for (let i=0;i<14;i++) {
        const a=tau*i/14;
        shape('#fff9db12',x,y,x+cos(a)*780,y+sin(a)*780,x+cos(a+.09)*780,y+sin(a+.09)*780);
      }
    });
  }
  function clouds(speed,color) {
    for (let i=0;i<8;i++) {
      const x=880-(speed*(1+i%3*.33)+i*239)%1080,y=40+i*77%173;
      at(x,y,0,()=>path('M-102 0 Q-79 -8 -47 -7 Q-31 -33 -9 -24 C15 -72 46 -35 49 -15 Q64 -16 76 -6 L122 0 Z',color),.45+i%4*.27);
    }
  }
  function peaks(scroll,base,h,tone,light,snow) {
    for (let i=0;i<6;i++) {
      const x=(i*211-scroll%1266+1266)%1266-235, y=base-h*(.7+.11*(i%4));
      shape(tone,x-182,base,x-55,y+46,x-41,y+40,x,y,x+28,y+22,x+47,y+28,x+185,base);
      shape(light,x,y,x-13,y+57,x+8,y+76,x-32,base,x-182,base,x-55,y+46,x-41,y+40);
      if (snow) shape(snow,x-67,y+55,x-41,y+40,x,y,x+28,y+22,x+47,y+28,x+69,y+50,x+23,y+32,x+16,y+43,x-7,y+26,x-20,y+50,x-29,y+39);
    }
  }
  function landscape(distance,base) {
    sky(['#127aff','#49e0ff','#fffcbd','#83d9bf'],508,85,45,'#fffb9b');
    const offset=reduced?0:distance;
    clouds(offset*.09,'#f9ffffa0');
    peaks(offset*.12,base+70,216,'#5098da','#8fe8fc',white);
    peaks(offset*.22,base+40,125,'#1675a1','#29adbb');
    const leaves=fade(base-60,100,'#65eb9f','#0d9388','#0e5474');
    for (let i=0;i<16;i++) oval(810-(i*61+offset*.36)%976,base+55,71,76+i%4*13,leaves);
    dust('#ffffff85',14,93,12);
  }
  function jet(x,y,length) {
    shape('#fd561d',x-6,y,x+6,y,x+2,y+length);
    shape('#ffea52',x-4,y,x+4,y,x,y+length*.8);
    aura(x,y+3,12,'#ffbe3699');
    oval(x,y,3,5,white);
  }

  // Sky Hop. Drive the feet from distance so they stay planted as speed rises.
  function robot(x,y,v,run,duck,phase,steer=0) {
    if (run) oval(x,305,26,4,'#05173759');
    const moving=run&&v===0,step=moving?sin(phase):.95,lift=moving?cos(phase):0;
    at(x,y,run?clamp(v/3600,-.16,.16):steer*.2,()=>{
      if (duck) { c.scale(1.14,.54); c.translate(0,3); }
      if (!run) c.scale(.79,.79);
      const shell=fade(-57,47,white,'#f5fbff','#80a3d6');
      for (const d of sides) {
        const foot=d*step*(run?13:7),up=moving?Math.max(0,lift*d*10):run?4+d*3:1;
        stroke('#222d59',9,d*5,-19,d*5+foot*.76,-13-up,foot,-7-up);
        box(foot-7,-10-up,17,9,4,'#ff9124',ink,2);
        stroke('#ffe4ac',2,foot-4,-8-up,foot+3,-8-up);
        if (!run&&v<0) jet(foot,-2,15+5*sin(clock*38+d));
      }
      c.translate(0,moving?abs(step)*1.7:0);
      if (run) {
        box(-22,-35,13,19,6,'#ff7d19',ink,2);
        if (!moving) jet(-16,-16,13+4*sin(clock*27));
      }
      box(-13,-33,28,19,7,shell,ink,2);
      disc(5,-23,4,aqua,ink,1.7);
      const arm=run?-13-step*7:-20;
      stroke(ink,10,-9,-27,arm,-19);
      stroke(white,6,-9,-27,arm,-19);
      if (!run) stroke(white,7,12,-25,20,-19);
      at(1,-45,run?.05*step:0,()=>{
        box(-21,-18,43,34,15,shell,ink,2.4);
        box(run?-10:-17,-11,run?33:35,22,10,fade(-11,22,'#354591','#070f37','#121836'),ink,1.7);
        for (const d of sides) {
          const ex=(run?8:1)+d*6;
          aura(ex,0,10,'#16dfff72');
          box(ex-1.8,-4,4,9,2,'#72ffff');
        }
        disc(-19,1,6,'#ff8d19',ink,2);
        disc(-19,1,3,'#ffe778');
        path('M-10 -13 Q-4 -16 9 -14',null,white,2);
        stroke(ink,2,-9,-17,-12,-23);
        disc(-12,-23,3,'#ff9123',ink,1.5);
      });
    });
  }
  function ground(l,r,scroll) {
    if (r<=l||l>720||r<0) return;
    c.save();
    c.beginPath();
    c.rect(l,305,r-l,100);
    c.clip();
    box(0,305,720,100,0,fade(305,96,'#763d55','#35234a','#161933'));
    for (let x=-scroll%64-64;x<720;x+=64) {
      shape('#331939',x,328,x+59,318,x+37,382);
      shape('#723450',x+22,327,x+57,319,x+37,367);
      box(x,305,45,16,5,'#00a468');
      box(x+16,310,14,27,6,'#077e69');
    }
    box(0,305,720,9,0,fade(305,9,'#ccff67','#24d75c'));
    c.restore();
  }
  function runnerScene(scroll,hazards,dustP,y,vy,grounded,duck,shield,orb) {
    landscape(scroll,305);
    const night=(1-cos(scroll/1950))*.34;
    if (night>.02) {
      box(0,0,720,400,0,'rgba(25,10,93,'+night+')');
      c.globalAlpha=night;
      for (let j=0;j<36;j++) glint((j*197+scroll*.01)%720,j*91%198,1+j%4);
      c.globalAlpha=1;
    }
    let left=0;
    for (const h of hazards) {
      if (h.kind!=='gap') continue;
      ground(left,h.x,scroll);
      left=h.x+h.size;
    }
    ground(left,720,scroll);
    for (const h of hazards) {
      const {x,size,h:height}=h;
      if (h.kind==='gap') for (const edge of [x-10,x+size]) box(edge,305,10,22,2,gold);
      if (h.kind==='shard') {
        for (let j=0;j<size-8;j+=19) at(x+j+10,305,0,()=>{
          const n=-height+(j===0&&size>27?8:0);
          shape('#741343',-12,0,-10,n+15,0,n-2,11,n+16,12,0);
          shape(fade(n,height,'#ff9749','#ff154b','#ad0754'),-10,-1,-8,n+16,0,n,8,n+16,10,-1);
          shape('#ffebaa',-8,n+16,0,n,-2,-9);
          shape('#ed3376',0,n,8,n+16,-2,-9);
          glint(0,n+4,3+2*cos(clock*6+j));
        });
      }
      if (h.kind==='drone') at(x+32,240+sin(clock*8+h.phase)*3,0,()=>{
        for (const d of sides) {
          oval(d*26,-9,14,1+abs(cos(clock*44))*3,'#dafcffbb');
          box(d*26-5,-7,10,14,3,'#521aa0',ink,2);
          jet(d*26,7,9+4*cos(clock*33));
        }
        box(-21,-19,42,38,16,fade(-19,38,'#edc5ff','#9a47ee','#5728a3'),ink,2);
        box(-20,-9,39,17,7,ink);
        box(-16,-5,16,7,3,'#ff3754');
        aura(-10,-2,12,'#ff62558a');
        if (x>162) { disc(0,-47,15,ink); label('↓',0,-48,22); }
      });
    }
    for (const p of dustP) oval(p.x,p.y,5,3,'#fff2be99');
    if (orb) bubble(orb.x,orb.y,15);
    if (shield) bubble(132,y-30,40);
    robot(132,y,grounded?0:vy,true,duck,scroll/13);
  }
  function climbScene(x,y,v,platforms,w,steer,rise) {
    landscape((x-360)*.24,385);
    if (!reduced) for (let j=0;j<22;j++) oval((j*199)%720,(j*73+rise*.34)%410,1,4,'#ffffff8a');
    for (const p of platforms) if (!p.gone) at(p.x,p.y,0,()=>{
      const color=p.fragile?'#ff4659':p.moves?'#22bfff':'#52e783';
      box(-w*.43,6,w*.86,23,10,fade(6,23,'#3d5371','#18244b'),ink,2);
      box(-w/2,0,w,12,5,fade(0,12,white,color,color,'#263575'),ink,2);
      for (const d of sides) {
        box(d*w*.31-6,25,12,4,2,color);
        aura(d*w*.31,29,11,color+'77');
      }
      if (p.moves) label((p.fragile?'! ':'')+(p.right?'→':'←'),0,19,18);
      if (p.spring) {
        stroke('#4a4d78',4,-9,0,8,-4,-8,-8,8,-11);
        box(-16,-15,32,7,3,gold,ink,1.5);
      }
      if (p.coin) coin(0,-35,14);
    });
    robot(x,y+22,v,false,false,0,steer);
  }

  // Shadow Dash. Two depths of rooflines, with tiles anchored to the course.
  function shadow(y,v,jumps,scroll,obstacles,scrolls) {
    sky(['#170d40','#7044b3','#ff7899','#241842'],481,129,84,'#ffbca4');
    const travel=reduced?0:scroll;
    clouds(travel*.04,'#ffbab432');
    peaks(travel*.08,346,205,'#402364','#603480');
    for (let j=0;j<5;j++) {
      const x=848-(travel*.19+j*226)%1130;
      at(x,265,0,()=>{
        stamp('temple',-77,-170,154,206,()=>at(77,170,0,()=>{
          box(-22,-115,44,140,0,'#27173e');
          stroke('#27173e',2,0,-115,0,-167);
          for (let k=0;k<4;k++) at(0,-k*32-11,0,()=>{
            path('M-73 -10 Q-50 3 -6 -27 L6 -27 Q50 3 73 -10 L60 2 H-60Z','#251437');
            box(-37,2,74,28,0,'#27173e');
            for (let h=-3;h<=3;h++) box(h*9-2,6,5,12,0,h%2?'#d6566e':'#ffb26a');
          },1-k*.13,1);
        }));
      },.7+j%2*.43);
    }
    for (let j=0;j<9;j++) {
      const x=838-(travel*.38+j*117)%1053;
      at(x,283,0,()=>path('M-95 0q64 -4 95 -40q31 36 95 40v33h-190Z','#19142f'));
      oval(x,266,42,3,'#341837');
      oval(x,278,6,9,'#ff5f4c');
      aura(x,278,17,'#ff544878');
    }
    if (!reduced) for (let j=0;j<24;j++) {
      const x=770-(j*163+clock*(90+j*3))%830,z=(42+j*91+clock*27)%300;
      at(x,z,clock*3+j,()=>oval(0,0,4,1.5,'#ffb6d8'));
    }
    box(0,290,720,110,0,fade(290,110,'#473678','#201838','#090d1f'));
    for (let x=-48-travel%48;x<720;x+=48) stamp('tile',x,294,58,110,()=>{
      for (let yy=0;yy<110;yy+=30) {
        shape('#141128',0,yy,26,yy,54,yy+28,18,yy+28);
        stroke('#7165af',1.4,0,yy,18,yy+28,51,yy+28);
        stroke('#362c59',3,7,yy+2,24,yy+24);
      }
    });
    box(0,289,720,5,0,'#e49fe3');
    for (const p of obstacles) at(p.x,290-p.h,0,()=>{
      box(-18,3,36,p.h,3,across(-18,36,'#3b1443','#cb3153','#7c1b46','#281037'),ink,2);
      for (const d of sides) stroke('#ff873f',2,d*15,5,d*15,p.h-3);
      box(-23,-3,46,11,3,fade(-3,11,'#ffdf88','#ff4052','#8b134a'),ink,2);
      box(-20,p.h-11,40,11,2,'#31243f',ink,2);
      aura(0,22,29,'#ff6e2780');
      shape('#ffd97e',-10,22,0,12,10,22,0,32);
      shape('#ed3b41',-6,22,0,16,6,22,0,28);
      if (p.h>100) label('↑↑',0,p.h-32,19);
    });
    for (const s of scrolls) at(s.x,s.y,.15*sin(clock*6),()=>{
      aura(0,0,33,'#ffce45a0');
      box(-13,-9,26,18,1,fade(-9,18,'#e49339','#ffffd9','#ffd277'));
      for (const d of sides) box(13*d-3,-13,6,26,2,'#ff503b',ink);
      star(0,0,8,4,.39,'#a84835');
      glint(12,-10,5);
    });
    oval(115,291,29,4,'#06051a99');
    at(117,y,0,()=>{
      for (const d of sides) {
        const k=jumps?d:sin(scroll/15)*d, lift=jumps?(d>0?6:12):Math.max(0,cos(scroll/15)*d)*11;
        stroke(ink,11,-6,-21,k*11,-14-lift*.6,k*18-7,-5-lift,k*18,-5-lift);
        stroke('#5c427b',2,-7,-23,k*11,-18-lift*.6,k*18-9,-9-lift);
      }
      at(-2,-23,jumps?clamp(v/4100,-.12,.2):.06,()=>{
        box(-16,-18,28,26,10,'#231733',ink,3);
        stroke('#ed2e51',4,-14,2,9,7);
        for (const d of sides) {
          const k=jumps?d*11:d*sin(scroll/15)*13;
          stroke(ink,9,-6,-10,k-5,0,k+4,-4);
        }
        for (let j=0;j<2;j++) {
          let lastX=-13,lastY=-28;
          for (let n=1;n<17-4*j;n++) {
            const xx=-13-n*5, yy=-28+n*(j?1.1:-.65)+sin(clock*14-n*.48+j)*n*.62;
            stroke(j?'#ff435b':'#b60942',9-n*.48,lastX,lastY,xx,yy);
            lastX=xx; lastY=yy;
          }
        }
        disc(1,-25,24,lit(-11,-42,40,'#6d518e','#251c3e','#090c22'),ink,2);
        path('M-22 -34 Q-8 -37 25 -31 L25 -26 Q5 -31 -24 -27Z',fade(-35,9,'#ff6671','#f91041','#a7083d'));
        path('M0 -24 L23 -23 Q22 -9 9 -14Z','#e9ae81');
        path('M2 -23 L22 -22 Q13 -14 8 -17Z',white);
        oval(16,-20,2.7,3.2,'#291536');
        disc(17,-21,1,white);
        path('M-17 -39 Q-6 -51 10 -45',null,'#d89dfa',1.6);
        stroke('#ab729b',1.5,1,-13,14,-11);
      });
    });
  }

  function canyon(y,v,walls,opening,trail) {
    sky(['#4938b5','#ff6c72','#ffb34b','#ffe7a4'],494,121,67,'#ffe059');
    clouds(clock*18,'#ffe7c859');
    for (let layer=0;layer<2;layer++) {
      for (let j=0;j<7;j++) {
        const x=845-(clock*(32+layer*30)+j*148)%1036,top=182+layer*60+30*sin(j*14),h=410-top;
        at(x,top,0,()=>{
          shape(layer?'#9c3d41':'#bf5651',-110,h,-52,61,-40,48,-32,0,27,0,36,38,52,48,110,h);
          shape(layer?'#753045':'#9a4152',-6,0,27,0,36,38,52,48,110,h,-27,h,7,63);
          shape('#f9904a',-32,0,-7,0,-12,8,-32,10);
          for (let i=0;i<4;i++) stroke('#ffd97842',2,-37-i*3,34+i*10,-8,32+i*10);
        });
      }
    }
    dust('#fff0bd91',22,230,5);
    for (const w of walls) {
      if (w.ring) {
        aura(w.x,w.ring,27,'#ffc41a9b');
        disc(w.x,w.ring,17,null,'#ff9824',7);
        disc(w.x,w.ring,18,null,'#fff981',3);
        glint(w.x+15*cos(clock*4),w.ring+15*sin(clock*4),6);
      }
      for (const d of sides) at(w.x,w.gap+d*opening,0,()=>{
        box(-26,0,52,410,0,across(-26,52,'#8b2542','#c2483c','#ff9044','#d06035','#812240'));
        for (let j=1;j<10;j++) {
          const t=j*44;
          shape('#6d1a3a99',-26,t,-10,t-5,25,t+6,25,t+11,-12,t);
          shape('#ffce693c',-9,t,6,t+4,12,t+44,-9,t+38);
        }
        box(-32,0,64,20,4,fade(0,20,'#fffda9','#fd9f32','#df402c','#95213d'),'#65244a',1.6);
        for (let j=-2;j<3;j++) shape('#fff4bf',j*11-2,4,j*11+4,4,j*11,14,j*11-6,14);
        aura(-28,4,17,'#ff3145bb');
        disc(-28,4,4,white);
      },1,d);
    }
    if (!reduced) for (let j=1;j<trail.length;j++) {
      stroke('rgba(255,245,214,'+(.85-j*.036)+')',7-j*.27,132-j*5,trail[j],137-j*5,trail[j-1]);
    }
    at(155,y,clamp(v/800,-.46,.6),()=>{
      path('M-25 2L-32 -17Q-30 -20 -25 -17L-12 -3Z','#eb2842',ink,2);
      disc(4,-5,10,fade(-15,16,white,aqua,'#133351'),ink,2);
      path('M-31 -3Q-7 -7 22 -6Q32 4 22 9Q-7 14 -31 2Z',fade(-6,18,'#ffcd55','#f13525','#9e183e'),ink,2);
      path('M-29 0L22 1L-12 5Z','#ffe69a');
      path('M-4 2L15 2L-7 19L-23 17Z',fade(0,18,'#f9422b','#ffbb29'),ink,2);
      box(22,-7,6,16,2,ink);
      oval(27,1,3,5+abs(sin(clock*52))*18,'#fff7d7ac');
      disc(28,0,4,'#ffe87c');
    });
  }

  // Shared skyline and sport ball lighting.
  function city(neon,pan=0) {
    sky(['#100c42',neon?'#ae29c1':'#ec4773','#ffba51','#32113f'],360,107,70,neon?'#ff468d':'#ffd261');
    if (neon) for (let j=0;j<7;j++) {
      const w=Math.sqrt(4900-(j*9)**2);
      box(360-w,107+j*9,w*2,1+j*.52,0,'#a128a3');
    }
    for (let layer=0;layer<2;layer++) {
      const dx=pan*(layer+1);
      stamp('city'+layer,dx-24,0,768,322,()=>{
        for (let j=0;j<26;j++) {
          const x=j*31,d=abs(x-366)/366,w=31+10*sin(j*8);
          const y=(neon?154:190)+(layer?35:0)-d*(92+49*sin(j*7+layer))+sin(j*14)*26;
          const tint=['#ff478f','#63f6ff','#a972fe'][j%3];
          box(x,y,w,322-y,0,fade(y,160,layer?'#241758':'#713483',layer?'#0e0d30':'#fa7087'));
          box(x,y,w*.31,322-y,0,'#110b3366');
          box(x,y,w,2,0,tint);
          if (j%2) {
            box(x+5,y-7,w/2,7,0,'#2d174d');
            stroke('#321147',1,x+10,y,x+10,y-20);
            disc(x+10,y-20,1.6,'#ff6e70');
          }
          for (let f=0;f<16;f++) for (let b=0;b<3;b++)
            if (sin(f*11+b*41+j)>-.2) box(x+4+b*w/3,y+6+f*8,3+2*b,2,0,tint+(b?'b0':'68'));
          if (j%4===0) { box(x+4,y,2,100,0,tint); aura(x,y,32,tint+'66'); }
        }
      });
    }
  }
  function counter(n,x,y) {
    box(x-65,y-17,130,34,17,'#121226cc','#ffffff4a');
    label('STREAK    '+n,x,y,15,'#ffe980');
  }
  function spinBall(x,y,angle,soccer,r) {
    at(x,y,angle,()=>{
      const edge=soccer?'#202739':'#632037';
      disc(0,0,24,soccer?'#f1f6ff':'#ff862a',edge,2);
      if (soccer) {
        star(0,0,10,5,.82,'#181f38',ink);
        for (let k=0;k<5;k++) at(0,0,k*tau/5,()=>{
          stroke(edge,1,0,-8,0,-23);
          shape(ink,-7,-22,-2,-17,4,-17,7,-22,0,-24);
        });
      } else path('M0 -23V23 M-23 0H23 M-14 -19 C2 -9 2 9 -14 19 M14 -19 C-2 -9 -2 9 14 19',null,edge,2);
      c.rotate(-angle);
      disc(0,0,24,lit(-8,-11,34,'#ffffff78','#fef7d600','#39093482'));
      oval(-9,-14,5,2,'#ffffff82');
    },r/24);
  }
  function ribbon(points,color,speed) {
    if (reduced) return;
    for (let i=1;i<points.length;i++) {
      const p=points[i-1],q=points[i];
      stroke(color,i*speed,p.x,p.y,q.x,q.y);
      stroke('#fff5b9ce',i*speed*.28,p.x,p.y,q.x,q.y);
    }
  }
  function hoops(ball,net,pos,goal,band,streak,flightPath) {
    city(false);
    // Follow high arcs without moving the timing bar or the distant skyline.
    c.save();
    if (ball&&!reduced) c.translate(0,Math.max(0,100-ball.y)**2/256);
    box(0,259,720,142,0,fade(259,140,'#ed5c66','#492058','#130f32'));
    for (let x=-300;x<=1050;x+=90) stroke('#e88db346',1,360+(x-360)*.23,259,x,400);
    for (let j=0;j<7;j++) stroke('#411d4466',1,0,259+j*j*4,720,259+j*j*4);
    for (let j=0;j<25;j++) stroke('#3b1c49',3,j*31,215,j*31,261);
    stroke('#562854',4,0,215,720,215);
    stroke('#ffd19c',2,0,262,720,262);
    box(624,95,15,169,2,across(624,15,'#eaa6c1','#322355','#110e34'));
    box(611,89,28,16,2,'#322355');
    box(605,55,12,102,3,across(605,12,white,'#f9adce','#ee5266'),ink,1.5);
    box(615,244,33,24,3,ink);
    const x=ball?ball.x:123, y=ball?ball.y:211;
    oval(x,265,16+Math.max(0,y/16),5,'#22143780');
    if (ball) ribbon(flightPath,'#ff943566',1.7);
    else aura(x,y,46,'#ffba4585');
    spinBall(x,y,ball?ball.age*10:0,false,24);
    const stretch=net*27,sway=sin(net*7)*net*7;
    for (let i=-4;i<=4;i++) {
      const xx=570+i*8.8,xb=570+i*5+sway;
      stroke('#fffafaee',1.8,xx,142,xb,186+stretch);
      if (i<4) stroke('#ffcbefcc',1.3,xx+8,142,xb,186+stretch);
    }
    for (let k=1;k<=4;k++) {
      const w=35-k*3.6,y=142+(11+stretch*.25)*k;
      stroke('#ffe1dfbf',1,570-w+sway*k/4,y,570,y+3,570+w+sway*k/4,y);
    }
    box(528,137,84,9,4,fade(137,9,'#ffd271','#ff4924','#ad0d26'),ink,1.6);
    if (net) aura(568,143,53*net,'#fff68870');
    c.restore();
    counter(streak,90,34);
    box(79,292,562,66,22,'#100f29db','#f5c7ff4a',2);
    box(100,315,520,22,11,fade(315,22,'#302145','#60376d'));
    for (let j=1;j<26;j++) box(100+j*20,321,2,10,1,'#ffffff4d');
    box(100+520*(goal-band),315,1040*band,22,6,fade(315,22,'#e5ff89','#9cff30','#44e168'));
    box(95+pos*520,305,10,42,5,white,ink,2);
  }

  function slimeSkin(x,y,w,h,colors,face) {
    const [hi,mid,lo]=colors;
    box(x,y,w,h,Math.min(h*.38,w/2),fade(y,h,hi,mid,mid,lo),'#181343aa',1.4);
    if (w<16) return;
    box(x+5,y+3,w-10,5,3,'#ffffff65');
    oval(x+w*.19,y+h*.74,Math.min(9,w*.1),2,hi+'7a');
    if (w>42&&face) {
      for (const d of sides) {
        oval(x+w*.5+d*17,y+h*.64,4,2,'#fa599299');
        const blink=clock%3>2.88;
        oval(x+w*.5+d*10,y+h*.5,2.5,blink?1:4,ink);
        if (!blink) disc(x+w*.5+d*10-1,y+h*.5-2,1,white);
      }
      at(x+w*.5,y+h*.58,0,()=>path('M-4 0Q0 6 4 0',null,ink,1.6));
    }
  }
  const slimeColors=[
    ['#c6fff1','#2ff3b4','#018783'],['#9affff','#36d7ff','#2068ca'],
    ['#ffb6ff','#ca7bff','#7c41ce'],['#fffbaa','#ffba27','#dc5426']
  ];
  function bubbles() {
    for (let j=0;j<25;j++) {
      const y=418-(clock*25+j*27)%450,x=(56*j)%720+7*sin(clock*2+j),r=3+j%11;
      disc(x,y,r,'#fff1','#ffffff6a');
      disc(x-r*.3,y-r*.45,r*.17,'#fff9');
    }
  }
  function slime(x,w,stack,chip,bounce,dir) {
    sky(['#4334ab','#de73e8','#ffdcc4','#fa9a97'],230,156,64,'#fff7ac');
    clouds(clock*10,'#fff9ff4d');
    stamp('hills',0,0,720,400,()=>{
      for (let j=0;j<11;j++) {
        const r=64+(j*157)%72,h=320+cos(j*13)*48;
        oval(j*81,h,r,r*1.36,lit(j*81-27,h-r,r*1.4,'#ed91ff','#994cd6','#4c36a6'));
      }
      box(0,361,720,40,0,fade(361,40,'#ffc5dd','#ac51df','#502997'));
      oval(360,368,164,14,'#3d174d69');
    });
    bubbles();
    const active=330-stack.length*30;
    const squash=reduced?0:sin(bounce*PI*1.7)*bounce*6;
    // Anchor the squash at the floor. The moving piece stays on its true path.
    at(0,360,0,()=>{
      stack.forEach((p,i)=>slimeSkin(p.x,-30-i*30,p.w,30,slimeColors[p.hue??0],true));
    },1,1+squash/(stack.length*30));
    if (chip) at(chip.x+chip.w/2,chip.y,chip.v*.006,()=>slimeSkin(-chip.w/2,0,chip.w,25,slimeColors[0],false));
    if (!reduced) for (let i=1;i<4;i++) {
      const left=dir>0?x:x+w;
      stroke('#fffac0aa',2,left-dir*5,active+i*7,left-dir*(13+6*i),active+i*7);
    }
    slimeSkin(x,active,w,30,['#f1ff9c','#a1ff31','#41b437'],true);
    at(x+w/2,active-2+sin(clock*5)*2,-dir*.08,()=>{
      path('M-16 0L-20 -21L-8 -12L0 -27L8 -12L20 -21L16 0Z',fade(-27,27,'#fff7bf','#ffc02c','#ff7924'),'#8e3b56',1.6);
      for (let i=-1;i<=1;i++) disc(i*19,-22+(!i?-5:0),3,'#ffef8b');
      disc(0,-9,4,'#ff4267',white);
      glint(15,-17,4+2*sin(clock*6));
    });
  }

  // Neon Drift. Paint traffic from the horizon towards the camera.
  function coupe(x,y,w,color,lean,hero) {
    at(x,y,lean*.12,()=>{
      if (hero&&!reduced) for (const d of sides) {
        shape(fade(0,65,'#ff30b6c0','#aa11ff00'),d*23,0,d*45,0,d*61-lean*65,65,d*22-lean*65,65);
      }
      stamp('car'+color,-64,-53,128,83,()=>at(64,53,0,()=>{
        oval(0,12,52,9,'#06052499');
        box(-48,-6,96,21,6,ink);
        path('M-47 -13L-33 -30Q-27 -38 0 -37Q27 -38 33 -30L47 -13L50 3L45 10H-45L-50 3Z',
          fade(-39,51,white,color,'#351451',color),ink,2);
        path('M-32 -20L-24 -30Q0 -34 24 -30L32 -20Z',fade(-32,12,'#705091','#130c31'),ink);
        box(-46,-21,92,5,2,'#25143a');
        box(-44,-22,88,1,0,'#ffcaff');
        for (const d of sides) at(0,0,0,()=>{
          path('M12 -7L48 -14L41 -3L17 -2Z','#fc194e',ink,1.5);
          stroke('#fffce4',2,16,-6,44,-11);
          aura(33,-7,16,'#ff2b5378');
          stroke(aqua,1.4,8,9,40,8,45,4);
          disc(25,9,4,ink,'#ffa8fb',1.4);
        },d,1);
        box(-8,-3,16,7,1,'#fff3fa');
        box(-5,0,10,1,0,'#42304c');
      }),2.5);
    },w/100);
  }
  function racing(scroll,lane,carX,traffic,shield,projection,drift) {
    city(true,(1-carX)*8);
    box(0,165,720,238,0,fade(165,235,'#b1378e','#412061','#10102c','#1d1140'));
    for (const d of sides) at(360,165,0,()=>{
      shape('#0d0b29',46,0,360,0,540,235,394,235);
      shape(fade(0,200,'#ffe879','#ff45c4','#4b40e1'),44,0,49,0,410,235,372,235);
      shape('#fe33cc5a',42,0,47,0,383,235,296,235);
      shape('#05c2ff33',13,0,18,0,143,235,101,235);
      for (let j=0;j<11;j++) {
        const z=((scroll*.77+j/11)%1)**1.7*1.43,x=91*(.16+.84*z),y=171*z;
        shape('#cbebff',x,y,x+5*z,y,x+12*z,y+19*z,x+7*z,y+19*z);
        const bx=49+z*241;
        stroke('#351540',1+5*z,bx,y,bx,y-70*z);
        stroke(aqua,1+3*z,bx,y-45*z,bx,y-70*z,bx-12*z,y-78*z);
        if (z>.25) aura(bx-10*z,y-76*z,19*z,'#46dcffa8');
      }
      if (!reduced) for (let i=0;i<21;i++) {
        const z=(scroll*1.4+i*57/102)%1,base=48+(i*47)%200;
        stroke(i%2?'#fa57ffa6':'#88e9ff88',1.4,base*(.2+z*3),z*160-45,base*(.2+z*3.4),z*179-45);
      }
    },d,1);
    for (const w of [...traffic].reverse()) {
      const [gx,gy]=projection(w.safe,w.z),size=17+w.z*34;
      if (w.pickup==='shield') bubble(gx,gy-14*w.z,4+12*w.z);
      else if (w.pickup) coin(gx,gy-14*w.z,4+12*w.z);
      if (!w.done&&(tier<2||w.z<.45)) {
        for (const d of [0,8]) stroke(aqua,2+w.z*3,gx-size*.55,gy+d+7,gx,gy+d,gx+size*.55,gy+d+7);
      }
      for (const p of w.cars) {
        const [x,y]=projection(drift(p,w),w.z);
        coupe(x,y,20+w.z*90,p.color,0,false);
        if (p.from!==p.end&&w.z<.62) {
          box(x-23,y-59,46,32,8,'#26153be0');
          label(p.end<p.from?'←':'→',x,y-45,31,gold);
        }
      }
    }
    const [x,y]=projection(carX,1);
    if (shield) bubble(x,y-10,82);
    coupe(x,y+sin(clock*30),136,'#bb56ff',lane-carX,true);
  }

  function alpine(x,velocity,dist,route,tracks,items,next,gate,off) {
    box(0,0,720,400,0,across(0,720,'#83bcec','#f3ffff','#91c6f9'));
    for (let j=0;j<45;j++) {
      const xx=j*71%720,yy=(j*47+dist)%452-28;
      oval(xx,yy,15,4,'#5474c922');
      oval(xx,yy-2,13,3,'#ffffff9c');
    }
    for (let i=0;i<14;i++) {
      const y=(i*73+dist)%500-55,x=i%2?42:678;
      stamp('fir',x-37,y-48,74,95,()=>{
        oval(37,84,35,8,'#46648c55');
        for (let k=0;k<3;k++) {
          const t=48-k*23,w=35-6*k;
          shape('#18576c',37-w,t+37,37,t,37+w,t+37,37,t+32);
          shape('#f1fcff',37-w*.8,t+30,37,t,37+w*.8,t+30,42,t+22,36,t+27,29,t+23);
        }
      });
    }
    // Draw both road edges from the same function used by the gate checks.
    const edge=[];
    for (let y=-4;y<=406;y+=4) edge.push([route(dist+325-y),y]);
    for (const [w,fill] of [[154,'#5b7dab'],[151,white],[147,'#252c4f'],[132,'#485975'],[128,'#394766']]) {
      const p=new Path2D();
      for (const [u,y] of edge) p.lineTo(u-w,y);
      for (let j=edge.length-1;j>=0;j--) p.lineTo(edge[j][0]+w,edge[j][1]);
      paint(p,fill);
    }
    for (let y=dist%52-52;y<420;y+=52) {
      const u=route(dist+325-y),v=route(dist+299-y);
      for (const d of sides) shape('#ff3153',u+d*145,y,u+d*133,y,v+d*133,y+26,v+d*145,y+26);
      stroke('#95a3bf88',2,u,y,(u+v)/2,y+13);
    }
    for (const p of tracks) for (const d of sides) oval(p.x+d*22,341+dist-p.dist,5,4,'#17193655');
    for (const it of items) {
      const y=325+dist-it.s;
      if (it.rock) {
        disc(it.x,y,19,lit(it.x-5,y-9,24,'#b2bcd2','#46394d'),ink,2);
        oval(it.x-4,y-11,9,4,white);
      } else if (!it.hit) coin(it.x,y,13);
    }
    for (let s=next-213;s<dist+400;s+=213) {
      const u=route(s),y=325+dist-s;
      stroke('#6dfeff66',3,u-gate,y,u+gate,y);
      for (const d of sides) at(u+d*gate,y,0,()=>{
        stroke(ink,6,0,0,0,-46);
        const t=sin(clock*9+s)*4;
        shape('#fa1840',0,-43,32,-43+t,32,-21+t,0,-21);
        stroke(white,5,3,-32,30,-32+t);
        disc(0,-46,3,gold);
      },d,1);
    }
    if (!reduced) for (let i=0;i<22;i++) {
      const f=(i/22+clock*2)%1;
      disc(x+(i%2?19:-19)+f*(sin(i*7)*35-velocity*.16),349+55*f,2+f*4,off?'#ffffffab':'#daeaff52');
    }
    at(x,325,velocity/1110,()=>{
      box(-26,-35,52,73,12,ink);
      box(-23,-37,46,74,13,across(-23,46,'#ff6213','#fff239','#ff6d0b'),ink,2);
      box(-20,-20,40,43,8,fade(-20,43,'#4c8bb4','#10142c','#1e2950'));
      box(-15,-10,30,24,5,gold);
      disc(0,2,10,white);
      label('7',0,2,13,ink);
      for (const d of sides) {
        box(d*13-6,-34,12,5,2,white);
        box(d*13-6,29,12,6,2,'#fb1641');
        aura(d*13,33,13,'#ff325480');
      }
    });
    if (!reduced) for (let j=0;j<36;j++) disc(j*73%720,(j*101+clock*90)%400,1+j%2,'#ffffffaa');
  }

  function space() {
    stamp('space',0,0,720,400,()=>{
      box(0,0,720,400,0,fade(0,400,'#10092c','#321053','#150d36'));
      aura(100,380,410,'#ca229989');
      aura(620,36,290,'#317dff87');
      for (let i=0;i<260;i++) disc((i*173.4)%720,(i*31.17)%400,.4+i%4*.24,'#ffffff8a');
    });
    for (let j=0;j<19;j++) glint(j*139%720,j*71%400,2+2*sin(j+clock*3),'#ddd9ff');
  }
  function orbit(angle,radius,objects,shield,wake) {
    space();
    at(360,200,-.38,()=>{
      aura(0,0,109,'#ff60c19a');
      oval(0,0,89,21,null,'#ffd2be',5);
      disc(0,0,61,lit(-21,-38,105,'#ffcb84','#f43c96','#63178d','#2d1466'),ink,2);
      c.save();
      c.beginPath();
      c.arc(0,0,61,0,tau);
      c.clip();
      for (let k=-3;k<=3;k++) {
        const y=k*17+sin(clock+k)*3;
        path('M-70 '+y+'q62 18 140 -2',null,'#ffd1c139',6);
      }
      c.restore();
      path('M-89 0C-89 29 89 29 89 0',null,'#ffd2be',5);
    });
    for (let i=0;i<2;i++) {
      const r=109+66*i;
      disc(360,200,r,null,'#827eff44',6);
      disc(360,200,r,null,'#cab7ff',1.6);
      for (const o of objects) {
        const x=360+r*cos(o.a),y=200+r*sin(o.a);
        if (o.r===i) {
          if (o===objects[0]) disc(x,y,22+2*sin(clock*8),null,'#bdff53',3);
          if (o.gift) bubble(x,y,27);
          aura(x,y,24,'#ffad1677');
          star(x,y,16,5,.6,fade(y-15,28,'#fffed2','#ffdc21','#ff7922'),'#fff8a9');
          glint(x-4,y-6,4);
        } else at(x,y,clock*.55+o.a,()=>{
          path('M-16 -2L-9 -15L3 -17L14 -10L17 4L8 15L-8 16L-17 8Z',lit(-7,-13,34,'#fb9388','#ac456b','#431840'),'#ff8491',1.6);
          for (const [u,b,r] of [[-6,-4,6],[8,3,4],[-3,10,2]]) disc(u,b,r,'#642b50','#e3797c',1);
        });
      }
    }
    ribbon(wake,'#56dfff55',.65);
    at(360+radius*cos(angle),200+radius*sin(angle),angle,()=>{
      at(0,-11,PI,()=>jet(0,0,12+4*sin(clock*33)));
      path('M-7 -4L-16 -15V1L-5 6H5L16 1V-15L7 -4Z','#ff3456',ink,2);
      path('M-7 -12Q-12 5 0 19Q12 5 7 -12Z',across(-9,18,'#a8bffa',white,'#7f86e9'),ink,1.5);
      disc(0,0,5,aqua,ink,2);
      if (shield) bubble(0,0,24);
    });
  }

  function stadium() {
    stamp('stadium',0,0,720,400,()=>{
      box(0,0,720,400,0,fade(0,400,'#110b35','#283964','#5fbf93','#0a533d'));
      for (let j=0;j<1400;j++) {
        const x=(j*433.31)%720,y=(j*67.137)%240;
        disc(x,y,1+j%2,['#fa92b3','#6879af','#86e2ff','#32254b'][j%4]);
      }
      box(0,246,720,154,0,fade(246,154,'#139c7d','#00394f'));
      for (let j=-7;j<=7;j+=2) shape('#13386b44',360+j*57,246,360+(j+1)*57,246,360+(j+1)*91,400,360+j*91,400);
      stroke('#abffe7',2,0,247,720,247);
      stroke('#abffe7',1,0,307,720,307);
      for (const x of [107,615]) {
        aura(x,10,133,'#60c4ffb3');
        for (let j=-4;j<=4;j++) for (let k=0;k<2;k++) box(x+j*13,9+k*10,11,7,2,white);
        shape(fade(15,230,'#a3cfff5c','#a3cfff00'),x-43,15,x+52,15,x+259,245,x-237,245);
      }
    });
  }
  function goalScene(x,y,ball,keeper,dive,status,rest,tx,ty,size,streak,impact) {
    stadium();
    box(83,50,552,194,0,'#091b3cae');
    const recoil=!reduced&&!ball&&rest>0&&impact,scored=status==='Goal!';
    const hitX=recoil?impact.x:x,hitY=recoil?impact.y:y;
    const pull=(a,b)=>!recoil||!scored?0:Math.max(0,1-Math.hypot(hitX-a,hitY-b)/85)*sin((.45-rest)*22)*rest*62;
    c.lineWidth=1;
    c.strokeStyle='#c1edff73';
    for (let i=0;i<=27;i++) {
      const u=90+i*20,flex=pull(u,hitY);
      c.beginPath();
      c.moveTo(u,51);
      c.quadraticCurveTo(u+flex,148,360+(u-360)*.96,243);
      c.stroke();
    }
    for (let i=0;i<10;i++) {
      const b=58+i*19;
      c.beginPath();
      c.moveTo(87,b);
      c.quadraticCurveTo(hitX,b+7+pull(hitX,b),633,b);
      c.stroke();
    }
    box(80,46,560,9,2,fade(46,9,white,'#bfd8f8','#7585ac'));
    for (const xx of [80,631]) box(xx,46,9,203,2,across(xx,9,white,'#bec8ea','#7193b8'));
    if (!ball) {
      disc(tx,ty,size,lit(tx,ty,size,'#d2ff5525','#afff2330','#baff555c'),'#baff55',4);
      disc(tx,ty,size*.5,null,'#ffffffc9',2);
      disc(tx,ty,5,'#efffae');
      at(tx,ty,clock*1.5,()=>{for (const d of sides) box(d*size-5,-3,10,6,2,white);});
    }
    const reach=(ball?clamp((.7-ball)/.7,0,1):recoil?rest/.45:0)*dive*.2;
    const shuffle=ball?0:sin(clock*13);
    oval(keeper,244,51,6,'#062c38ae');
    at(keeper,0,0,()=>{
      for (const d of sides) {
        const foot=d*25+shuffle*6-reach;
        stroke(ink,18,d*12,178,d*22,208,foot,234);
        stroke('#a5efed',11,d*22,212,foot,232);
        box(foot-12,231,25,12,5,'#fa5732',ink,2);
        stroke(ink,24,d*20,126,d*55,142+shuffle*3,d*91,131-d*reach);
        stroke('#ffb330',18,d*20,126,d*55,142+shuffle*3,d*91,131-d*reach);
        at(d*92,130-d*reach,d*.2,()=>{
          box(-13,-17,26,34,10,fade(-18,36,white,'#c8eaff','#3966ab'),ink,2);
          for (let i=-1;i<=1;i++) stroke('#7599ba',1,i*5,-12,i*5,-5);
          box(-14,7,28,8,3,'#213767');
        });
      }
      box(-28,164,56,27,9,ink);
      path('M-18 110 Q0 104 18 110 L32 127 L22 170 H-22 L-32 127Z',fade(110,60,'#fff07c','#ffa427','#f14f12'),ink,2);
      label('1',0,144,28,ink);
      at(reach,95+abs(shuffle)*1.7,reach*.022,()=>{
        box(-22,-22,44,44,16,fade(-22,44,'#ffbe86','#cc6747'),ink,2);
        path('M-21 2Q-34 -28 -11 -27L-14 -32Q-5 -28 9 -30Q28 -30 21 2L13 -11Q-13 -6 -15 -13Z','#272238',ink,2);
        for (const d of sides) { oval(d*8,2,2.6,4,ink); stroke(ink,2,d*5,-3,d*13,-6); }
        stroke('#7c392b',2,-3,12,4,12);
      });
    });
    if (!ball) {
      disc(x,y,14,null,'#15253d',5);
      disc(x,y,14,null,white,2);
      for (const d of sides) { stroke(white,2,x+d*11,y,x+d*19,y); stroke(white,2,x,y+d*11,x,y+d*19); }
    }
    if (recoil) {
      // Keep the impact fixed even if the player starts aiming the next shot.
      const after=1-rest/.45;
      c.save();
      c.globalAlpha=clamp(rest*6,0,1);
      const dx=scored?sin(after*8)*4:(360-hitX)*.48*after;
      const dy=scored?(236-hitY)*after**2-10*sin(after*PI):after*105-59*sin(after*PI);
      spinBall(hitX+dx,hitY+dy,7+after*4,true,scored?14-sin(after*PI)*4:14+after*7);
      c.restore();
    }
    const t=ball>0?1-ball:0;
    c.save();
    if (recoil) c.globalAlpha=clamp(1-rest*6,0,1);
    oval(360+(x-360)*t,361-106*t,32-t*16,7,'#07183290');
    spinBall(360+(x-360)*t,335+(y-335)*t-36*sin(t*PI),t*7,true,30-t*16);
    c.restore();
    if (status) { box(282,7,156,33,16,'#10182edb'); label(status,360,24,21); }
    counter(streak,89,356);
  }

  // Ramen Rush. Reuse the very same drawings on the ticket and serving trays.
  function topping(v,x,y,r) {
    at(x,y,0,()=>stamp('food'+v,-32,-32,64,64,()=>at(32,32,-.25,()=>{
      const brown='#743520';
      if (v===0) {
        oval(0,0,23,29,fade(-29,58,white,'#fffbe2','#ffe093'),brown,1.6);
        disc(0,4,15,lit(-4,-2,20,'#fff487','#ffae00','#ee6218'),'#ff8838',1.3);
        oval(-5,-3,5,3,'#fffee0');
      } else if (v===1) {
        box(-12,-4,24,32,9,across(-12,24,'#c48a66','#ffefbc','#eac58b'),brown,2);
        path('M-28 3Q-27 -25 0 -26Q25 -25 28 3Q4 13 -28 3Z',fade(-26,35,'#f68c54','#a93f21','#76301d'),brown,2);
        star(0,-9,15,4,.3,'#ffeabb');
        stroke('#ffcb8a',2,-22,1,21,1);
      } else if (v===2) {
        oval(0,-3,16,25,fade(-28,49,'#ffed6a','#f69817'),brown,2);
        for (let i=-1;i<=1;i++) for (let j=-2;j<2;j++) box(i*8-4,j*8-5,8,8,3,'#ffca2c','#dc7a18');
        for (const d of sides) at(0,0,0,()=>path('M0 28Q-25 13 -22 -10Q-5 -1 0 28Z',fade(-10,38,'#aef54f','#168c40'),'#246d30',1.5),d,1);
      } else {
        path('M8 14L26 7L21 19L28 25L11 23Z','#ff5139',brown,1.5);
        path('M18 18Q-14 34 -25 8Q-32 -19 -4 -24Q16 -28 22 -4L9 1Q-7 -15 -10 0Q-12 12 12 7Z',
          fade(-22,45,'#ff4327','#ffbd69','#f57737'),brown,2);
        for (const d of [-1,0,1]) at(-4,0,d*.73,()=>stroke('#fff6ca',2,-20,-10,-6,-6));
        disc(11,-12,2.6,ink);
      }
    })),r/32);
  }
  function ramen(order,step,bins,pressed,tapTime,ratio,tosses) {
    stamp('kitchen',0,0,720,400,()=>{
      box(0,0,720,400,0,fade(0,400,'#24132e','#762e44','#1d1029'));
      for (let j=0;j<20;j++) box(36*j,0,3,265,1,'#ffcb6f1c');
      for (let j=0;j<7;j++) box(103*j,-15,103,54,7,fade(0,38,'#881c35','#ee4625','#ffc760'),ink);
      for (let y=240;y<400;y+=27) box(0,y,720,27,0,fade(y,27,'#d37b49','#8d412b','#67282e'));
      for (const x of [65,655]) {
        aura(x,47,80,'#ff602886');
        box(x-29,13,58,60,21,across(x-29,58,'#e4511d','#ffeb71','#e4511d'),ink,3);
        for (let j=0;j<6;j++) stroke('#65182c59',1,x-25,23+j*8,x+25,23+j*8);
        star(x,44,12,5,.43,ink);
        box(x-14,8,28,8,3,ink);
        box(x-14,69,28,8,3,ink);
      }
      box(64,101,592,107,14,fade(101,108,'#fff0ba','#fff8da','#ffd98e'),'#65252a',3);
      box(64,214,592,11,6,ink);
    });
    for (let j=0;j<5&&!reduced;j++) {
      const t=(clock*.48+j*.21)%1;
      at(236+j*62+sin(t*9)*7,91-t*93,0,()=>path('M0 0Q-13 -11 0 -20Q13 -30 1 -41',null,'#fff8dc48',3));
    }
    // The chef looks towards the next topping and dips on each keypress.
    at(360,65+sin(clock*4)*2+tapTime*22,0,()=>{
      for (const d of sides) {
        shape('#ffb053',d*39,0,d*33,-32,d*9,-21);
        oval(d*31,26,11,7,'#ffd48d');
      }
      oval(0,0,39,27,fade(-27,54,'#d56e33','#ffbd63','#fff0c3'),ink,2);
      oval(0,9,23,14,'#fff3d2');
      for (const d of sides) {
        oval(d*15+step-order.length/2,-3,3,clock%3>2.86?1:5,ink);
        oval(d*27,4,6,3,'#fa8370');
        for (let j=0;j<3;j++) stroke('#f6cd8d',1,d*24,6,d*47,j*6-3);
      }
      path('M-9 9Q-4 16 0 9Q5 16 9 9M0 10V6',null,ink,2);
      shape(ink,-5,5,5,5,0,9);
      path('M-23 -24Q-37 -46 -15 -49Q-4 -58 8 -48Q39 -53 25 -23Z',white,ink,2);
    });
    box(64,214,592*ratio,11,6,ratio>.35?'#baff55':'#ff5643');
    order.forEach((v,i)=>{
      const x=360+(i-(order.length-1)/2)*80;
      if (i===step) {
        box(x-36,116,72,76,13,fade(116,76,'#ffa235','#ffde7c'),'#b95119',2);
        at(x,108+sin(clock*7)*2,0,()=>shape('#84382a',-7,0,7,0,0,7));
      }
      if (i<step) stroke('#20986b',7,x-15,154,x-4,165,x+16,139);
      else topping(v,x,153,27);
    });
    bins.forEach((v,i)=>{
      const x=139+i*146,down=pressed===i?tapTime*35:0;
      box(x-67,250,134,119,18,fade(250,119,'#893d2e','#31152c'),'#ffba76',2);
      oval(x,293+down,51,34,white,'#90553c',2);
      oval(x,293+down,43,26,fade(267,52,'#edaf89','#fdf9d4'),'#517eb7',2);
      topping(v,x,290-down,30);
      box(x-20,333,40,27,8,'#29122c','#ff9763');
      label(i+1,x,346,17);
    });
    if (!reduced) for (const p of tosses) {
      const t=clamp((time-p.start)*5,0,1);
      if (t<1) topping(p.item,p.x+(p.to-p.x)*t,287-140*t-49*sin(t*PI),24*(1-t));
    }
  }

  function jewel(v) {
    if (v===5) {
      box(-5,-24,10,8,2,gold);
      disc(0,2,21,lit(-8,-9,28,'#a198c7','#30235a','#0c0822'),'#ff7c5e',2);
      label('3×3',0,4,14);
      return;
    }
    if (v===6) {
      disc(0,0,25,fade(-25,50,'#72efff','#bc53ff','#fd3f82','#ffeb57'),white,2);
      star(0,0,19,5,.5,white,'#6c3ab6');
      return;
    }
    const [light,base,dark]=[
      ['#ffceda','#ff3163','#9f063f'],['#fffbaa','#ffbb15','#c05708'],['#c7fcff','#27d9ff','#1871ab'],
      ['#e9caff','#ab62ff','#511499'],['#d6ffbd','#2aef85','#0f875a']
    ][v];
    const corners=[
      [[-23,-8],[-13,-20],[13,-20],[23,-8],[0,23]],
      Array.from({length:10},(_,j)=>[sin(j*PI/5)*(j%2?15:25),-cos(j*PI/5)*(j%2?15:25)]),
      [[-24,0],[-14,-20],[14,-20],[24,0],[14,20],[-14,20]],
      [[0,-25],[23,0],[0,25],[-23,0]],
      Array.from({length:12},(_,j)=>[23*sin(j*PI/6),23*cos(j*PI/6)])
    ][v];
    for (let j=0;j<corners.length;j++) {
      const a=corners[j],b=corners[(j+1)%corners.length];
      shape([light,base,dark,base][j%4],...a,...b,0,0);
      stroke(light,1.7,...a,...b);
    }
    shape(fade(-16,33,light,base,dark),...corners.flat().map(n=>n*.66));
    shape('#ffffff63',-16,-9,-3,-15,10,-7,2,-4);
    glint(-10,-10,4);
  }
  // Distinct silhouettes as well as colours for all twelve possible pairs.
  function seaFriend(v) {
    const shade=['#ff9469','#9185ff','#ffa922','#6bdaff','#ff4f42','#ff76b1',
      '#7fc83e','#bd67ea','#efcd38','#38c7b9','#ee7573','#317bf0'][v];
    const fill=fade(-20,43,'#fff2c9',shade);
    if ([1,2,3,11].includes(v)) {
      path('M-11 -5L-34 -17Q-28 0 -34 17L-11 5Z',shade,ink,2);
      if (v===3) path('M-6 -10L-10 -29Q4 -27 11 -10Z',shade,ink,2);
      oval(5,0,26,20,fill,ink,2);
      if (v===2) path('M-10 -16Q1 0 -10 16',null,white,5);
      if (v===11) for (let j=-1;j<=1;j++) disc(j*7+4,-12,2,ink);
    } else if (v===0) {
      path('M-16 23Q-48 -25 0 -25Q48 -25 16 23Z',fill,ink,2);
      for (let j=-2;j<=2;j++) stroke('#ba6053',1,j*9,-15,j*4,16);
    } else if (v===8) star(0,0,32,5,.59,fill,ink);
    else if (v===4||v===6) {
      for (const d of sides) {
        for (let j=1;j<4;j++) stroke(ink,3,d*12,j*4,d*(17+j*4),j*6);
        disc(d*25,-12,v===4?10:6,shade,ink,2);
      }
      oval(0,2,21,16,fill,ink,2);
    } else if (v===9) {
      path('M-23 -12Q36 -42 22 3Q18 27 -15 22Q3 5 -23 9Z',fill,ink,2);
      path('M-16 18L-31 10V28Z',shade,ink,2);
    } else if (v===10) {
      for (let i=0;i<10;i++) at(0,0,i*tau/10,()=>disc(0,-21,8,shade,ink,2));
      disc(0,0,18,fill,ink,2);
    } else {
      for (let j=-2;j<=2;j++) stroke(shade,7,j*7,7,j*9,24+3*cos(j));
      disc(0,-5,22,fill,ink,2);
      if (v===7) path('M-14 -19L0 -32L14 -19Z',shade,ink,2);
    }
    for (const d of sides) {
      oval(d*8,-1,3,4,ink);
      disc(d*8-1,-2,1,white);
    }
    path('M-4 5Q0 11 4 5',null,ink,1.8);
  }
  function boardScene(memory,a,cols,rows,L,U,w,drops,flips,up,peek,focus,cursor,landings) {
    if (!memory) space();
    else {
      stamp('reef',0,0,720,400,()=>{
        box(0,0,720,400,0,fade(0,400,'#0cb8bd','#145591','#22144f'));
        for (let i=0;i<7;i++) shape('#c2fff71a',i*150,0,i*150+62,0,i*150-115,400,i*150-152,400);
        for (let i=0;i<17;i++) oval(i*47,405,55,20+i%3*13,'#201a59');
      });
      bubbles();
    }
    stamp('tray'+cols+'x'+rows,L-5,U-5,cols*w+10,rows*w+10,()=>{
      box(.7,.7,cols*w+8,rows*w+8,15,memory?'#0a254fc9':'#100923e8','#c79cff99',1.3);
      for (let i=0;i<a.length;i++) box(i%cols*w+7,Math.floor(i/cols)*w+7,w-4,w-4,9,memory?'#031a36a1':'#342351','#7363b15c');
    });
    a.forEach((v,i)=>{
      const x=L+(i%cols+.5)*w,y=U+(Math.floor(i/cols)+.5)*w;
      if (focus&&cursor===i) box(x-w/2+2,y-w/2+2,w-4,w-4,10,null,'#c4ff69',3.6);
      if (v<0) return;
      if (memory) {
        const turn=reduced?0:flips[i]/.16;
        const open=(peek>0||up.includes(i))&&turn<.5;
        at(x,y,0,()=>{
          stamp(open?'open':'back',-42,-42,84,84,()=>{
            box(1,1,82,82,13,open?fade(0,84,'#faf8df','#7ee2ee'):fade(0,84,'#2eaece','#2165b4','#253286'),open?white:'#42deee',2);
            box(6,6,72,72,10,null,'#ffffff42');
          });
          at(0,sin(clock*3+i)*2,.07*sin(clock*4+i),()=>{
            if (open) stamp('fish'+v,-42,-40,84,80,()=>at(42,40,0,()=>seaFriend(v)));
            else {
              for (let j=-2;j<=2;j++) stroke(aqua,6,j*8,7,j*8+2*sin(j+clock*5),16+sin(j+clock*4)*3);
              oval(0,-5,21,17,fade(-23,34,'#c6ffff','#4bffe4','#2dd0e9'));
              for (const d of sides) oval(d*7,-4,2.6,4,ink);
              oval(-8,-16,5,2,white);
            }
          });
        },Math.max(.035,abs(cos(turn*PI))),1);
      } else {
        const elapsed=time-landings[i];
        const squash=reduced||elapsed<0||elapsed>.13?0:sin(elapsed/.13*PI)*.11;
        at(x,y-(reduced?0:drops[i]),v===2?.34:0,()=>{
          stamp('gem'+v,-30,-30,60,60,()=>at(30,30,0,()=>jewel(v)));
          if (v===5) glint(0,-24,5+3*sin(clock*12),gold);
          if (v===6||(!reduced&&cos(clock*2.8+i*31)>.89)) glint(-10,-13,v===6?7:4+sin(clock*8+i)*3);
        },1+squash,1-squash);
      }
    });
    if (peek>0) box(0,393,Math.min(720,720*peek/(2.2-.36*tier)),7,3,'#baff55');
  }
  function effectsLayer() {
    c.save();
    for (const p of particles) {
      c.globalAlpha=Math.min(1,p.t*5);
      if (p.spark) glint(p.x,p.y,3+p.t*8,p.c);
      else stroke(p.c,1.5+p.t*4,p.x,p.y,p.x-p.dx*.032,p.y-p.dy*.032);
    }
    for (const p of ripples) {
      const f=p.t/.29;
      c.globalAlpha=f*f;
      disc(p.x,p.y,11+(1-f)*44,null,p.color,1+3*f);
    }
    for (const f of feedback) {
      c.globalAlpha=Math.min(1,f.t*5);
      at(f.x,f.y,0,()=>{
        c.textAlign='center';
        c.textBaseline='middle';
        c.font='bold 19px DM,sans-serif';
        c.strokeStyle='#110f29';
        c.lineWidth=4;
        c.strokeText(f.word,0,0,147);
        c.fillStyle=f.color;
        c.fillText(f.word,0,0,147);
      },reduced?1:1+.13*sin(Math.min(1,(.62-f.t)*7)*PI));
    }
    c.restore();
    if (flash>0&&!reduced) {
      const g=c.createRadialGradient(360,200,120,360,200,390);
      g.addColorStop(0,'#ff264000');
      g.addColorStop(1,'rgba(255,38,64,'+flash*2+')');
      c.fillStyle=g;
      c.fillRect(0,0,720,400);
    }
  }
  return {begin,resize,runnerScene,climbScene,shadow,canyon,hoops,slime,alpine,ramen,orbit,boardScene,goalScene,racing,effectsLayer};
})();
