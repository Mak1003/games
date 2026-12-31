// SPDX-License-Identifier: MIT
// Render deterministic mini game covers without a browser or external assets.
'use strict';
const {library}=require('../site/catalog');
const {miniGame}=require('../site/minis/play.js');
const fs=require('node:fs');
fs.mkdirSync('site/assets/minis',{recursive:true});
const round=x=>Math.round(x*10)/10;
const mint='#54f6bf',purple='#b794ff',gold='#ffcf4a',pink='#ff527e',ink='#0c112c',ice='#5adfff';
const escape=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const gradients=[mint,purple,gold,pink,ice,'#bdff51','#ff8945'];
const fill=c=>gradients.includes(c)?'url(#g'+gradients.indexOf(c)+')':c;
function cover(g){
  let shapes='',seed=6897+g.i;
  const random=()=>(seed=seed*16807%2147483647)/2147483647;
  const paint={
    reduced:true,
    box(x,y,w,h,c,r=0){
      if(w<0){x+=w;w=-w;}
      if(h<0){y+=h;h=-h;}
      shapes+=`<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${round(r)}" fill="${fill(c)}"/>`;
    },
    dot(x,y,r,c){
      if(r<2&&g.id==='coil-garden')return;
      shapes+=`<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}" fill="${fill(c)}"/>`;
    },
    line(c,w,...coords){shapes+=`<polyline points="${coords.map(round).join(' ')}" fill="none" stroke="${c}" stroke-width="${round(w)}"/>`;},
    poly(c,...coords){shapes+=`<polygon points="${coords.map(round).join(' ')}" fill="${fill(c)}"/>`;},
    label(t,x,y,size,c){
      shapes+=`<text x="${round(x)}" y="${round(y)}" font-size="${size}" fill="${c}">${escape(t)}</text>`;
    }
  };
  const {dot,line,poly,box,label}=paint;
  const token=(x,y,r,c)=>{
    dot(x,y+7,r,ink);dot(x,y,r,c);
    dot(x-r*.24,y-r*.37,r*.28,'#ffffff6b');
  };
  if(g.mini){
    const m=miniGame(g.id,paint,()=>{},random);
    const ticks={'coil-garden':23,'star-patrol':181,'rain-catcher':152,'orbit-guard':102,
      'tide-surfer':48,'beat-track':113,'firefly-hunt':71,'fruit-flick':63,'nova-survivor':218,
      'garden-guard':290,'echo-lights':45,'treasure-claw':53,'prism-break':46,'volley-wall':52};
    if(g.id==='garden-guard')m.key('2');
    if(g.id==='tile-forge')for(let i=0;i<16;i++)m.key(['ArrowRight','ArrowDown','ArrowLeft'][i%3]);
    for(let i=0;i<(ticks[g.id]??25);i++)m.advance(1/60);
    m.paint();
  }else if(g.id==='coconut-bank'){
    for(const [x,y] of [[525,285],[195,283],[364,292]]){
      dot(x,y,97,'#562b31');dot(x,y-18,88,'#ad6043');
      dot(x,y-27,73,'#fff3e5');dot(x,y-28,59,ice);
      line(mint,17,x,y-24,x+34,y-125,x+71,y-131);
    }
    box(275,55,170,170,gold,32);
    for(const [x,y] of [[319,99],[401,99],[360,140],[319,181],[401,181]])dot(x,y,14,ink);
  }else if(g.id==='last-lantern'){
    for(let j=0;j<3;j++){
      const n=[4,6,5][j],c=[gold,pink,ice][j];
      let prev=[10,15+136*j];
      for(let i=0;i<n;i++){
        const x=360+100*(i-(n-1)/2),y=97+136*j+36*Math.sin(i*Math.PI/(n-1));
        line('#cac7ef',5,...prev,x,y-58);prev=[x,y-58];
        line(c,5,x,y-58,x,y+54);
        box(x-25,y-48,50,96,ink,5);box(x-37,y-38,74,76,c,27);
        box(x-15,y-38,30,76,'#fff5',15);
      }
      line('#cac7ef',5,...prev,710,15+136*j);
    }
  }else if(g.id==='market-mix'){
    for(let i=0;i<3;i++){
      const x=157+i*203,y=i===1?190:226;
      box(x-91,y-144,182,300,'#141531',27);
      token(x,y,78,[mint,pink,'#ff8945'][i]);
      if(i===0)dot(x,y-44,57,mint);
      poly('#bdff51',x,y-64,x+22,y-107,x+71,y-118,x+40,y-76);
      label('+'+[3,5,2][i],x,y+117,48,'#fff');
    }
  }else{
    const id=g.id,hex=id==='hex-current',island=id==='island-rush';
    const pattern={
      'hex-current':['.B...','.B.AA','AAA.B','BB..B','..AB.'],
      'pocket-squares':['.B...','.A.A.','A.B.B','.ABA.','..B..'],
      'gravity-trios':['.....','..B..','.BA..','BAABA','ABABB'],
      'poison-line':['.A..B','B..A.','.BB..','.AAA.','...B.'],
      'circuit-clash':['..B..','A...B','..A..','B...A','..B..'],
      'knight-lock':['.B...','...A.','A....','..B..','....A'],
      'crossfire':['.BA..','BAAAB','AAAAA','BBABB','.BAA.'],
      'island-rush':['AAB..','A....','..B..','..BBB','.A.BB']
    }[id]||['AB...','.B...','..A..','.AB..','.....'];
    const point=(i,j)=>[360+(i-2)*91+(hex?(j-2)*44:0),240+(j-2)*(hex?78:90)];
    for(let j=0;j<5;j++)for(let i=0;i<5;i++){
      const [x,y]=point(i,j),k=pattern[j][i];
      const c=k==='A'?mint:k==='B'?purple:null;
      if(hex)poly(c||'#1e244b',x-43,y-24,x,y-49,x+43,y-24,x+43,y+24,x,y+49,x-43,y+24);
      else{
        box(x-41,y-41,82,82,island?c||'#16758f':'#141936',island?32:13);
        if(c&&!island)token(x,y,32,c);
        if(!c&&(island||id==='row-raiders'))label(1+(i*7+j*5)%9,x,y,37,'white');
        if(!c&&id==='circuit-clash')dot(x,y,7,ice);
      }
    }
    if(id==='pocket-squares')line(gold,9,269,150,451,150,451,330,269,330,269,150);
    if(id==='poison-line')line(pink,12,235,330,485,330);
    if(id==='knight-lock'){line(gold,8,...point(2,3),...point(4,3),...point(4,4));label('♞',542,420,55,ink);}
    if(id==='gravity-trios')line(gold,7,...point(0,4),...point(2,2));
    if(id==='crossfire'){line(gold,8,...point(2,0),...point(2,4));line(gold,8,...point(0,2),...point(4,2));}
  }
  const [zoom,x,y]=({
    'coil-garden':[2.45,420,240],'star-patrol':[1.35,360,285],
    'prism-break':[1.38,419,181],'rain-catcher':[1.2,360,280],
    'volley-wall':[1.04,360,240],'firefly-hunt':[1.32,360,240],
    'bubble-bay':[1.25,360,188],'fruit-flick':[2.6,507,291],
    'sunset-golf':[1.22,360,228],'queen-grove':[1.22,360,240],
    'nova-survivor':[1.3,360,240]
  })[g.id]||[1,360,240];
  let stars='';
  for(let i=0;i<37;i++)stars+=`<circle cx="${Math.floor(random()*720)}" cy="${Math.floor(random()*480)}" r="${1+i%3}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="504" viewBox="0 0 720 480" preserveAspectRatio="xMidYMid slice">
<title>${escape(g.name)}</title>
<defs>
<radialGradient id="sky" cx=".36" cy=".2" r=".95"><stop stop-color="${g.tint}"/><stop offset="1" stop-color="#080b21"/></radialGradient>
${gradients.map((c,i)=>`<linearGradient id="g${i}" x2="0" y2="1"><stop stop-color="#fbfaff"/><stop offset=".19" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".74"/></linearGradient>`).join('')}
</defs>
<rect width="720" height="480" fill="url(#sky)"/><g fill="#fff" opacity=".26">${stars}</g>
<g transform="translate(360 240) scale(${zoom}) translate(${-x} ${-y})" stroke-linecap="round" stroke-linejoin="round" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-weight="bold">${shapes}</g>
</svg>\n`;
}
for(const g of library.filter(g=>g.pack))fs.writeFileSync('site'+g.pic,cover(g));
