// Pixel-art scenes, board covers and avatar are drawn here. The illustrated
// arcade originals and hero are checked in. Only smaller derivatives are generated.
const {chromium}=require('playwright');
const fs=require('node:fs');
const {catalog,library,gamesByNumber}=require('../site/catalog');
function draw({id,i,kind}){
  const scene=kind==='scene',avatar=kind==='avatar';
  const W=scene?230:avatar?72:190,H=avatar?72:126;
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
  canvas.width=W;canvas.height=H;
  let seed=i*263+103;
  const rand=n=>Math.floor((seed=seed*16807%2147483647)/2147483647*n);
  const ink='#160f36',night='#231448',white='#fff',cream='#fff6d9',yellow='#ffdb32',orange='#ff8632',
    pink='#ff3a72',lilac='#be8cff',purple='#7732cc',green='#aff138',teal='#26eac0',blue='#2e9fff',cyan='#6affff';
  function r(x,y,w,h,col){
    c.fillStyle=col;
    c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  function d(x,y,a,col,b=a){
    for(let j=-b;j<=b;j++){
      const t=Math.round(a*Math.sqrt(1-(j/b)**2));
      r(x-t,y+j,2*t+1,1,col);
    }
  }
  function line(x,y,a,b,w,col){
    const t=Math.max(1,Math.abs(x-a),Math.abs(y-b));
    for(let j=0;j<=t;j++)r(x+(a-x)*j/t-w/2,y+(b-y)*j/t-w/2,w,w,col);
  }
  function poly(col,...pts){
    c.fillStyle=col;c.beginPath();
    for(let j=0;j<pts.length;j+=2)c.lineTo(pts[j],pts[j+1]);
    c.closePath();c.fill();
  }
  function glow(x,y,size,col){
    const g=c.createRadialGradient(x,y,0,x,y,size);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');
    r(x-size,y-size,2*size,2*size,g);
  }
  function sky(...cols){
    const g=c.createLinearGradient(0,0,0,H);
    cols.forEach((col,i)=>g.addColorStop(i/(cols.length-1),col));
    r(0,0,W,H,g);
  }
  function star(x,y,n=3){
    r(x-n,y,n*2+1,1,cream);r(x,y-n,1,2*n+1,white);
    if(n>3)r(x-1,y-1,3,3,white);
  }
  function stars(n=120){
    for(let j=0;j<n;j++){
      const x=rand(W),y=rand(H);
      if(j<8)star(x,y,1+rand(3));else r(x,y,rand(2)+1,1,'#ffffff90');
    }
  }
  function tilt(a){c.translate(95,62);c.rotate(a);c.translate(-95,-62)}
  function tile(x,y,w,h,col){
    r(x-2,y-2,w+4,h+8,ink);r(x,y+4,w,h,col);r(x,y+4,w,h,'#230b5988');
    r(x,y,w,h,col);r(x+1,y,w-2,2,'#fff9');r(x,y+2,2,h-4,'#fff5');
    r(x+2,y+h-3,w-2,3,'#0002');r(x+w-3,y+2,3,h-2,'#4f13582e');
  }
  function gem(x,y,n,col){
    d(x,y+1,n+2,ink);d(x,y,n,col);d(x,y+n/3,n-1,'#35135058',Math.floor(n*.66));
    d(x-2,y-2,Math.floor(.68*n),col);d(x-n*.34,y-n*.42,Math.max(1,Math.floor(.23*n)),white);
  }
  function edge(x,y,a,b,col=cyan,w=6){
    line(x,y,a,b,w+4,ink);line(x,y,a,b,w,col);line(x,y-1,a,b-1,2,'#fff9');
  }
  const font={0:'111101101101111',1:'010110010010111',2:'111001111100111',3:'111001111001111',4:'101101111001001',5:'111100111001111',6:'111100111101111',7:'111001010010010',8:'111101111101111',9:'111101111001111','+':'000010111010000','-':'000000111000000','?':'111001011000010','<':'001010100010001','>':'100010001010100','x':'000101010101000'};
  function num(x,y,n,k,col=ink){
    [...font[n]].forEach((b,j)=>{if(+b)r(x+k*(j%3-1.5),y+k*(Math.floor(j/3)-2.5),k,k,col)});
  }
  function block(x,y,n,col=cream,w=30,h=w){
    tile(x-w/2,y-h/2,w,h,col);if(n!=null)num(x,y,n,Math.max(2,Math.floor(h/7)));
  }
  function clouds(y,col){
    for(let j=0;j<20;j++){
      let x=rand(W),t=y+rand(48);
      r(x-12,t,30,3,col);r(x-5,t-4,11,4,col);r(x-20,t+5,44,1,col);
    }
  }
  function mountains(y,a,b,snow=false){
    for(let x=-12;x<W+30;x+=27+rand(26)){
      let t=y-15-rand(39);
      poly(a,x-55,y,x,t,x+55,y);poly(b,x-55,y,x,t,x-9,y);
      if(snow)poly('#e5f8ff',x-19,t+19,x,t,x+18,t+17,x+5,t+10,x,t+16,x-6,t+11);
    }
  }
  function city(h,xp,style){
    for(let layer=0;layer<3;layer++){
      let x=-6;
      while(x<W){
        const w=6+rand(12)+layer*3;
        const high=Math.min(1,Math.abs((x+w/2)-xp)/(W*.23));
        const y=h-5-rand(18)-Math.floor((10+rand(55))*high)+layer*3;
        const col=['#873399','#42166c','#170f40'][layer];
        r(x,y,w,h-y,col);r(x+2,y-3,w-4,4,col);
        if(rand(3)===0){r(x+4,y-12,1,10,col);r(x+4,y-13,1,2,'#ff5590')}
        const neon=[cyan,pink,'#be58ff','#ffaa74','#367bff'][rand(5)];
        for(let u=2;u<w-1;u+=3)for(let v=y+3;v<h;v+=4)if(rand(4)===1)r(x+u,v,2,rand(2)+1,neon);
        if(rand(2)){
          r(x,y,1,h-y,neon);r(x,y,w,1,neon);
          if(w>14){r(x+2,y+6,w-4,3,neon);r(x+2,y+10,w-4,1,neon)}
        }
        x+=w+rand(9);
      }
    }
  }
  function neonRoad(){
    const x=W/2,y=73;
    sky('#090929','#391175','#fa2a91','#ed543b','#08062a');
    stars(100);glow(x,y-22,95,'#ff56baaf');
    const radius=37;
    for(let k=-radius;k<=radius;k++){
      let t=k/radius;
      if(t>-.12&&(k+radius)%Math.max(3,Math.floor(4+t*6))<1+Math.floor(t*3))continue;
      let w=Math.round(radius*Math.sqrt(1-t*t));
      r(x-w,y-radius*.71+k,2*w,1,'hsl('+(47-45*(1+t)/2)+' 100% '+(70-13*t)+'%)');
    }
    for(let j=0;j<13;j++)r(rand(W),y-15-rand(49),rand(45)+12,1,'#ff95d852');
    city(y,x);
    const road=c.createLinearGradient(0,y,0,H);road.addColorStop(0,'#161446');road.addColorStop(1,'#260e47');
    r(0,y,W,H-y,road);
    for(let j=0;j<78;j++){
      const p=rand(W),t=y+rand(H-y);
      line(p,t,p+(p-x)*.32,t+(t-y)*.32,rand(2)+1,['#5430bf','#2041ae','#6123b7','#1c1850'][rand(4)]);
    }
    for(let s of [-1,1]){
      for(let j=0;j<5;j++){
        const a=2+j*3;
        line(x,y-a,x+s*W,y-4*a,1,[pink,'#fc36aa',blue,cyan,purple][j]);
        line(x,y,x+s*W,y+a*3,2,[blue,cyan,pink,'#b725ed','#8b26fa'][j]);
      }
      for(let j=0;j<4;j++){
        let z=1+j*.29;
        poly(j===1?'#fe44a6':'#6224c3',x+s*10,y,x+s*W*z*.32,H,x+s*W*(z*.32+.04),H);
      }
      for(let j=0;j<6;j++){
        const z=2+j*j*2.8;
        line(x+s*z*1.75,y+z,x+s*z*2.2,y+z*1.28,1+j,cream);
      }
    }
  }
  if(avatar){
    sky('#4735a1','#e35fff');stars(35);
    gem(36,42,27,'#c9c4ff');d(36,41,24,night,20);
    d(36,38,19,'#29358e',15);
    for(const x of [27,45]){r(x-2,33,5,10,cyan);glow(x,38,9,'#30edff95')}
    r(31,47,11,2,cyan);star(53,17,4);
  }else if(i===11){
    neonRoad();
  }else if([0,3,5,6,15,32].includes(i)){
    sky('#0a81f7','#3ee6fa','#b0f5ff','#82c775');
    if(i===3)sky('#7136da','#ff6692','#ffb861','#ffd771');
    d(139,37,24,'#fff29d');clouds(15,'#ffffff9a');
    mountains(92,i===3?'#d35a61':'#65bdf2',i===3?'#903d74':'#337add',true);
    mountains(116,i===3?'#bf4b3b':'#269eb1',i===3?'#71254c':'#2155a3');
    for(let j=0;j<45;j++){
      let x=rand(W),y=98+rand(30);d(x,y,14,'#104574');d(x,y-4,11,i===3?orange:'#21c488');
    }
  } else if(i===4||i===7||i===12){
    sky('#492292','#f9418c','#ffa173','#63145a');d(115,55,33,'#fff09f');clouds(20,'#ffdeb988');city(116,95);
  } else if(i===9){
    sky('#67eaff','#14adc5','#3755dd','#0e156b');
    for(let k=0;k<20;k++){let x=rand(W);poly('#e2fffe17',x,0,x+14,0,x-60,120)}
    for(let k=0;k<45;k++){let x=rand(W),y=rand(H),t=rand(5)+1;d(x,y,t,'#99ebff99');d(x,y,t-1,'#367fe5');r(x-1,y-t,1,1,white)}
  }else if(i===2||i===10){
    sky('#20105a','#8a36bb','#ff719d','#441265');stars();d(119,44,32,cream);clouds(24,'#ffbdde77');mountains(110,'#733788','#321757');
    for(let k=0;k<48;k++){let x=rand(W),y=80+rand(45);d(x,y,12,ink);d(x+1,y-4,11,'#40205a')}
  }else{
    const colors=[['#0d1563','#4052ec','#23edb1'],['#1d075b','#a62ede','#ff5283'],['#c01d59','#ff7244','#ffc936'],['#171b63','#157aca','#09ebca'],['#34116b','#6c2fea','#eb78d7'],['#0d3862','#01888a','#9edd50']];
    sky(...colors[(i+Math.floor(i/4))%colors.length]);
    stars();
    if(i%3===1)for(let j=0;j<16;j++){
      let a=j*Math.PI/8;
      poly('#fff2',95,63,95+150*Math.cos(a),63+150*Math.sin(a),95+150*Math.cos(a+.18),63+150*Math.sin(a+.18));
    }
    if(i%3===2)for(let j=0;j<18;j++)d(rand(190),rand(126),rand(12)+1,'#fff2');
    if(i%3===0){
      for(let j=0;j<15;j++)line(95,65,28*j-110,126,1,'#cb9cff80');
      for(let j=0;j<8;j++)r(0,74+j*j,190,1,'#efbfffa4');
    }
  }
  if(kind==='cover'){
    c.save();
    switch(id){
    case 'chess':{
      for(let y=83;y<126;y++)for(let j=-6;j<=6;j++){
        const w=21+(y-83)*.4;r(95+j*w,y,w+1,1,(j+Math.floor(Math.sqrt(y-82)*.8))%2?lilac:night);
      }
      for(let x of [40,150]){gem(x,61,11,cream);tile(x-7,72,14,13,cream);tile(x-14,83,28,8,cream)}
      for(let [y,w,h] of [[13,9,25],[21,27,6],[38,34,13],[52,28,5],[61,20,20],[81,31,9],[92,43,9]]){
        tile(95-w/2,y,w,h,yellow);r(95-w/2+1,y+1,4,h-2,cream);r(95+w/2-5,y,4,h,orange);
      }
      gem(95,45,5,pink);star(73,93,4);break;
    }
    case 'four-in-a-row':{
      tilt(-.12);tile(25,39,141,88,blue);
      for(let y=0;y<3;y++)for(let x=0;x<5;x++){
        const v=['....p','y.pyy','pypyp'][y][x];
        gem(41+x*27,56+y*27,11,v==='.'?ink:v==='y'?yellow:pink);
      }
      gem(95,19,14,pink);gem(158,24,11,yellow);star(83,10,5);break;
    }
    case 'minesweeper':{
      for(let y=0;y<3;y++)for(let x=0;x<6;x++){
        let v=(x+y)%3;
        tile(2+x*32,73+y*19,30,17,v?green:cream);
        if(!v)num(16+x*32,81+y*19,1+y,2,[blue,'#157445',pink][y]);
      }
      edge(79,20,79,97,cream,4);gem(79,15,5,yellow);
      for(let j=0;j<58;j++){let y=24+Math.sin(j/10)*4,h=35-j/8;r(83+j,y,1,h,ink);r(83+j,y+2,1,h-4,'#cc1942');r(83+j,y+2,1,h-9,'#ff3633');r(83+j,y+3,1,3,'#ff9164')}
      break;
    }
    case 'bridges':{
      for(let x of [43,143])edge(x,32,x,90,yellow);
      for(let y of [25,39,90])edge(43,y,143,y,cream);
      for(let [x,y,k] of [[43,32,3],[143,32,3],[43,90,2],[143,90,2]]){
        gem(x,y,21,green);d(x,y,15,cream);num(x,y,k,4);
      }
      break;
    }
    case 'net':{
      tilt(-.1);
      for(let j=0;j<9;j++)tile(42+j%3*36,9+Math.floor(j/3)*35,34,33,'#3d337e');
      const pts=[[58,25],[58,60],[95,60],[95,25],[132,25],[132,60],[132,95],[95,95],[58,95]];
      pts.forEach(([x,y],n)=>{if(n)edge(...pts[n-1],x,y,n>4?lilac:cyan,8)});
      for(let n of [0,4,5,8])gem(...pts[n],9,n>4?pink:green);
      gem(95,60,13,yellow);break;
    }
    case 'tracks':{
      for(let x=0;x<190;x+=14)r(x,80,11,28,'#64314d');
      for(let y of [82,99])edge(-10,y,200,y,cream,4);
      tile(40,47,105,35,pink);tile(39,19,53,55,orange);tile(31,14,68,9,pink);
      tile(49,30,30,23,cyan);tile(111,28,15,19,ink);tile(106,23,24,9,ink);
      for(let x of [56,95,132]){gem(x,81,14,ink);gem(x,81,8,yellow)}
      for(let j=0;j<4;j++)d(111+j*11,15-j*4,5+j,cream);
      break;
    }
    case 'untangle':case 'signpost':case 'pearl':case 'loopy':case 'slant':{
      const P=[[47,22],[95,22],[143,22],[47,62],[95,62],[143,62],[47,102],[95,102],[143,102]];
      const route={untangle:[0,8,1,6,5,3,2,7,0],signpost:[0,1,4,3,6,7,8,5,2],pearl:[0,1,2,5,8,7,6,3,0],loopy:[0,1,4,5,8,7,6,3,0],slant:[1,3,7,5,1]}[id];
      tilt(id==='slant'?.1:-.1);
      if(id==='loopy'||id==='slant')tile(38,12,114,99,cream);
      for(let j=1;j<route.length;j++){
        let [x,y]=P[route[j-1]],[a,b]=P[route[j]];
        edge(x,y,a,b,id==='untangle'?[pink,cyan,yellow][j%3]:id==='pearl'?pink:blue,4);
        if(id==='signpost'){
          let u=Math.sign(a-x),v=Math.sign(b-y);
          for(let z of [-1,1])line(a-16*u,b-16*v,a-24*u+v*z*8,b-24*v+u*z*8,5,cream);
        }
      }
      if(id==='loopy'){num(70,43,3,4);num(118,81,2,4)}
      if(id==='slant'){edge(45,22,95,62,pink,5);num(95,62,1,3)}
      for(const j of new Set(route)){
        if(id==='pearl')gem(...P[j],11,j%2?white:'#392b58');
        else gem(...P[j],id==='signpost'?10:7,[yellow,pink,teal][j%3]);
      }
      break;
    }
    case 'flood':case 'map':case 'samegame':case 'pattern':case 'mosaic':case 'unruly':case 'flip':{
      const patterns={
        flood:['00012','00011','00311','03342','33442'],
        map:['00222','00332','40311','44111','24412'],
        samegame:['...2.','1..02','11002','13322','33120'],
        pattern:['.0.0.','00000','00000','.000.','..0..'],
        mosaic:['03302','10310','01313','21301','13202'],
        unruly:['0303','3030','3003','0330'],
        flip:['11111','11011','10001','11011','11111']
      };
      let rows=patterns[id],n=rows.length,w=n===5?21:25;
      tilt(id==='map'?.14:-.12);
      if(id==='map')tile(38,6,112,108,ink);
      const palette=id==='unruly'?[cream,null,null,'#302658']:id==='flip'?[yellow,'#2245b1']:id==='pattern'?[pink]:[teal,pink,yellow,purple,blue];
      rows.forEach((str,y)=>[...str].forEach((v,x)=>{
        let a=95+(x-n/2)*w,b=60+(y-n/2)*w;
        if(v==='.')return;
        if(id==='map')r(a,b,w+1,w+1,palette[v]);
        else tile(a,b,w-1,w-1,palette[v]);
        if(id==='mosaic'&&(x+y)%3===0)num(a+10,b+10,rand(6)+2,2,white);
        if(id==='flip'&&v==='0')num(a+10,b+10,'+',3,orange);
        if(id==='samegame')r(a+4,b+4,w-9,3,'#fff8');
      }));
      if(id==='pattern'){num(27,41,5,4,cream);num(27,62,5,4,cream);num(27,84,3,4,cream)}
      if(id==='flood'||id==='map'){gem(146,84,15,pink);gem(160,49,11,yellow)}
      break;
    }
    case 'guess':{
      tilt(.12);tile(22,16,144,90,'#373468');
      for(let x=0;x<4;x++){
        gem(43+x*28,37,11,[yellow,pink,blue,green][x]);gem(43+x*28,64,11,[teal,lilac,green,pink][x]);
        num(43+x*28,91,'?',4,yellow);
      }
      for(let j=0;j<4;j++)gem(144+10*(j%2),32+12*Math.floor(j/2),4,j?white:ink);
      break;
    }
    case 'tents':{
      r(0,90,190,36,'#076842');
      for(let x of [11,32,151,178]){
        const y=27+rand(19);
        r(x-4,y+42,8,52,'#703340');
        for(let j=0;j<3;j++){
          const t=y+j*16,a=14+j*3;
          poly(ink,x,t,x-a,t+29,x+a,t+29);poly([green,teal,'#19b151'][j],x,t+4,x-a+3,t+27,x+a-3,t+27);
        }
      }
      poly(ink,36,103,75,31,120,31,157,103);
      poly(yellow,41,100,75,36,109,100);poly(orange,78,34,118,34,152,100,113,100);
      poly(ink,55,100,75,57,93,100);poly(pink,72,67,65,99,55,99);
      for(let j=0;j<48;j++)r(rand(190),104+rand(22),rand(4)+1,2,green);
      break;
    }
    case 'lightup':{
      for(let j=0;j<12;j++){
        let a=j*Math.PI/6;line(95+Math.cos(a)*42,52+Math.sin(a)*42,95+Math.cos(a)*54,52+Math.sin(a)*54,4,yellow);
      }
      tile(81,67,28,38,ink);d(95,50,35,ink);d(95,50,32,yellow);d(88,43,21,'#fff197');
      for(let j of [-1,1])line(95,76,95+j*14,48,4,orange);
      for(let y=83;y<101;y+=8)r(80,y,30,4,cream);
      star(79,31,6);break;
    }
    case 'galaxies':{
      for(let n=0;n<3;n++)for(let j=95;j>0;j--){
        let a=j*.062+n*2.095,v=.95*j;
        d(95+v*Math.cos(a),62+.6*v*Math.sin(a),Math.floor(3+(95-j)*.062),[cyan,pink,yellow][n]);
      }
      gem(95,62,15,cream);star(95,62,9);break;
    }
    case 'magnets':{
      tilt(-.14);
      for(let j=0;j<2;j++){
        tile(27,15+j*49,67,45,j?blue:pink);tile(95,15+j*49,67,45,j?pink:blue);
        num(60,37+j*49,j?'-':'+',7,white);num(128,37+j*49,j?'+':'-',7,white);
      }
      break;
    }
    case 'palisade':case 'rect':case 'range':case 'filling':case 'dominosa':case 'singles':{
      tilt(id==='range'||id==='singles'?.13:-.13);
      if(id==='dominosa'){
        for(let j=0;j<3;j++){
          const x=32+j*44,y=j===1?10:26;tile(x,y,38,74,j===1?yellow:cream);
          r(x+3,y+36,32,2,ink);
          for(let t=0;t<2;t++){
            let v=1+j*2+t;
            if(v%2)d(x+19,y+18+36*t,3,ink);
            for(let n=0;n<Math.floor(v/2);n++){
              let dy=[-9,9,0][n];
              d(x+10,y+18+36*t+dy,3,ink);d(x+28,y+18+36*t-dy,3,ink);
            }
          }
        }
      }else if(id==='rect'||id==='palisade'){
        for(let [x,y,w,h,n,col] of [[35,12,58,60,4,yellow],[95,12,60,29,2,teal],[95,43,60,60,4,pink],[35,74,58,29,2,lilac]]){
          tile(x,y,w,h,col);num(x+w/2,y+h/2,n,4);
        }
        if(id==='palisade')for(let x=24;x<176;x+=19){tile(x,85,13,29,orange);r(x,93,13,3,yellow)}
      } else {
        let digits={filling:'333122144235',singles:'245311425342',range:'040312000605'}[id];
        for(let j=0;j<12;j++){
          let x=48+j%4*31,y=26+Math.floor(j/4)*33,n=+digits[j];
          let color=id==='filling'?[null,green,yellow,cyan,pink,lilac][n]:n?cream:'#352765';
          block(x,y,n||null,color,29);
          if(id==='singles'&&[1,5,11].includes(j))num(x,y,'x',8,pink);
        }
      }
      break;
    }
    case 'towers':{
      for(let j=0;j<4;j++){
        let x=29+j*34,h=[55,90,39,70][j];
        tile(x,107-h,29,h,[pink,blue,orange,purple][j]);
        for(let m=0;m<(h-8)/12;m++)for(let k=0;k<2;k++)r(x+6+k*11,100-m*12,6,6,cream);
        tile(x-3,104-h,35,6,yellow);
      }break;
    }
    case 'keen':case 'unequal':case 'twiddle':case 'fifteen':case 'sudoku':{
      tilt(id==='keen'||id==='twiddle'?.12:-.12);
      if(id==='twiddle'||id==='fifteen'||id==='sudoku'){
        const values={sudoku:'438951276',twiddle:'213654897',fifteen:'12375648 '}[id];
        for(let j=0;j<9;j++)if(values[j]!==' ')block(62+33*(j%3),27+Math.floor(j/3)*33,values[j],j===4?pink:j%2&&i!==13?yellow:cream);
        if(id==='sudoku'){block(95,58,5,teal,39);star(75,37,5)}
        if(id==='twiddle'){
          for(let j=0;j<39;j++)d(95+27*Math.cos(j/7),60+27*Math.sin(j/7),3,teal);
          poly(teal,108,29,129,34,115,48);
        }
      } else {
        const marks=id==='keen'?['3','+','5','2','x','?']:['2','<','4','5','>','3'];
        for(let j=0;j<6;j++)block(50+j%3*45,37+Math.floor(j/3)*45,marks[j],j%3===1?teal:j===5?yellow:cream,41);
      }
      break;
    }
    case 'pegs':{
      for(let j=0;j<5;j++)for(let k=0;k<5;k++){
        if(j!==2&&k!==2&&((j===0||j===4)||(k===0||k===4)))continue;
        const x=95+(k-2)*27,y=62+(j-2)*22;
        d(x,y+3,13,ink,9);
        if(j===2&&k===2){d(x,y+3,9,'#634197',6);continue}
        gem(x,y-3,9,(j===1&&k===2)?pink:yellow);
      }
      break;
    }
    case 'cube':{
      poly(ink,39,35,95,5,151,35,151,88,95,119,39,88);
      poly(cream,44,35,95,10,146,35,95,61);
      poly(cyan,44,40,93,65,93,113,44,86);
      poly(blue,98,65,146,40,146,86,98,113);
      poly(blue,62,35,95,18,128,35,95,52);
      star(46,36,6);break;
    }
    case 'inertia':{
      for(let j=0;j<6;j++)line(0,80+j*6,116,36+j*6,3,[pink,cream,cyan][j%3]);
      gem(113,53,29,pink);
      for(let [x,y] of [[45,39],[155,92],[82,107]]){
        poly(ink,x-17,y-3,x-10,y-13,x+10,y-13,x+17,y-3,x,y+15);
        poly(teal,x-14,y-3,x-8,y-10,x+8,y-10,x+14,y-3,x,y+11);
        poly(white,x-6,y-3,x+6,y-3,x,y+11);
      }break;
    }
    default:throw Error('Missing art '+id);
    }
    c.restore();
    star(21+rand(15),26+rand(27),4);star(155+rand(20),65+rand(29),4);
  }
  const out=document.createElement('canvas');out.width=W*4;out.height=H*4;
  const p=out.getContext('2d');p.imageSmoothingEnabled=false;p.drawImage(canvas,0,0,W*4,H*4);
  return out.toDataURL('image/webp',.97).split(',')[1];
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--disable-gpu']});
  try{
    const page=await browser.newPage();
    const jobs=library.slice(catalog.length).filter(g=>!g.pack).map(({id,i})=>({id,i,kind:'cover',name:id}));
    for(let i=0;i<catalog.length;i++)jobs.push({id:library[i].id,i,kind:'scene',name:'scene-'+i});
    jobs.push({i:0,kind:'avatar',name:'avatar'});
    // A game ID selects its thumbnail without ever overwriting the 760px original.
    fs.mkdirSync('site/assets/thumbs',{recursive:true});
    for(const game of catalog){
      if(process.env.ART_ONLY&&!process.env.ART_ONLY.split(',').includes(game.id))continue;
      const original=fs.readFileSync('site'+game.pic,'base64');
      const thumb=await page.evaluate(async data=>{
        const img=new Image();
        img.src='data:image/webp;base64,'+data;
        await img.decode();
        const canvas=document.createElement('canvas');
        canvas.width=380;
        canvas.height=252;
        const ctx=canvas.getContext('2d');
        ctx.imageSmoothingQuality='high';
        ctx.drawImage(img,0,0,canvas.width,canvas.height);
        return canvas.toDataURL('image/webp',0.82).split(',')[1];
      },original);
      fs.writeFileSync('site'+game.thumb,Buffer.from(thumb,'base64'));
    }
    for(const job of jobs){
      if(process.env.ART_ONLY&&!process.env.ART_ONLY.split(',').includes(job.name))continue;
      const image=await page.evaluate(gamesByNumber.get(job.i)?.engine==='party'?require('./party-art.cjs'):gamesByNumber.get(job.i)?.engine==='strategy'?require('./strategy-art.cjs'):draw,job);
      fs.writeFileSync('site/assets/'+job.name+'.webp',Buffer.from(image,'base64'));
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
