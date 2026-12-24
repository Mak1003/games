// Original 760 x 504 game covers, drawn locally by scripts/art.cjs.
module.exports=function cover({id,i}){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
  canvas.width=760;canvas.height=504;
  const red='#ff3156',mint='#12df91',blue='#3687ff',gold='#ffbf27',ink='#191644';
  function light(x,y,r,...colors){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    colors.forEach((color,j)=>g.addColorStop(j/(colors.length-1),color));
    return g;
  }
  function box(x,y,w,h,r,fill){
    c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
  }
  function oval(x,y,w,h,fill){
    c.fillStyle=fill;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
  }
  function line(x,y,X,Y,width,color){
    c.lineWidth=width;c.strokeStyle=color;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
  }
  function shadow(n){
    c.shadowColor='#12082e99';c.shadowBlur=n;c.shadowOffsetY=n*.7;
  }
  function text(t,x,y,size,col){
    c.font='900 '+size+'px DejaVu Sans';c.textAlign='center';c.textBaseline='middle';c.fillStyle=col;c.fillText(t,x,y);
  }
  const snakes=id==='snakes-and-ladders',memory=id==='memory-match';
  box(0,0,760,504,0,light(375,187,540,snakes?'#afff69':'#ffa2cb',snakes?'#04a8a6':'#7429ce','#100631'));
  c.lineCap='round';
  for(let j=0;j<44;j++){
    const a=j*6.283/44;
    line(380,250,380+Math.cos(a)*600,250+Math.sin(a)*600,18,'#ffffff0d');
  }
  if(id==='ludo'){
    c.save();c.translate(380,360);c.scale(1.25,.68);c.rotate(.52);
    for(let x=-8;x<8;x++)for(let y=-8;y<8;y++)
      box(x*70,y*70,67,67,7,Math.abs(x+.5)>1&&Math.abs(y+.5)>1?(y<0?x<0?red:mint:x<0?blue:gold):'#f7f6ff');
    c.restore();
    for(const [x,y,col,k] of [[575,248,mint,.85],[189,285,blue,1],[514,397,gold,1],[310,424,red,1.43]]){
      c.save();c.translate(x,y);c.scale(k,k);
      shadow(15);oval(0,0,78,30,'#231034');shadow(0);
      const g=light(-32,-65,114,'white',col,'#2e143e');
      oval(0,-9,78,33,g);
      c.fillStyle=g;c.beginPath();c.moveTo(-67,-16);c.quadraticCurveTo(-25,-81,-34,-117);
      c.lineTo(34,-117);c.quadraticCurveTo(25,-81,67,-16);c.quadraticCurveTo(0,21,-67,-16);c.fill();
      oval(0,-118,46,14,light(-18,-129,72,'white',col,ink));
      oval(0,-169,66,66,light(-24,-199,108,'white',col,col,ink));
      oval(-23,-202,14,10,'#ffffffbd');c.restore();
    }
    c.translate(467,131);c.rotate(-.33);shadow(15);box(-70,-70,140,155,27,'#c8bbff');shadow(0);box(-70,-70,140,140,27,'white');
    for(const x of [-34,34])for(const y of [-39,0,39])oval(x,y,13,13,ink);
    c.resetTransform();
  }else if(snakes){
    for(const x of [70,138])line(x,540,x+244,-25,21,'#b24617');
    for(let j=0;j<10;j++)line(65+24*j,516-56*j,171+24*j,516-56*j,19,gold);
    for(const [col,width] of [['#0a4148',99],['#54df43',85],['#b9fa59',48]]){
      c.beginPath();c.moveTo(655,100);c.bezierCurveTo(870,437,205,160,377,377);
      c.bezierCurveTo(455,472,604,340,545,576);c.lineWidth=width;c.strokeStyle=col;c.stroke();
    }
    c.translate(535,161);c.rotate(-.27);shadow(12);oval(0,0,157,104,'#19664b');shadow(0);
    oval(0,0,153,98,'#fed850');oval(0,-31,155,96,light(-40,-89,189,'#dcff66','#65d938','#069153'));
    for(const x of [-75,32]){
      oval(x,-76,42,52,'white');oval(x-9,-72,26,36,ink);oval(x-17,-86,10,11,'white');
    }
    for(const x of [-75,-35])oval(x,14,6,9,'#056550');
    line(-45,70,-103,112,15,red);for(const x of [-150,-115])line(-103,112,x,146,11,red);
    c.resetTransform();
  }else{
    for(let j=0;j<3;j++){
      c.save();c.translate(380,570);c.rotate((j-1)*.47);c.translate(0,-325);
      shadow(24);box(-132,-180,264,372,25,'#b6a1ff');shadow(0);box(-132,-180,264,360,25,'#fffff2');
      if(memory){
        box(-119,-167,238,334,15,j===1?'#5736ca':light(-36,-46,245,'#ffb536','#ff2370'));
        text(j===1?'?':'★',0,14,202,j===1?'white':'#fff77e');
        for(const x of [-86,86])for(const y of [-129,129])text('✦',x,y,32,'white');
      }else{
        const color=j===1?red:ink;
        text(['K','8','A'][j],-89,-123,62,color);
        text(['♠','♥','♣'][j],0,24,186,color);
        text(['K','8','A'][j],90,135,55,color);
      }
      c.restore();
    }
  }
  for(let j=0;j<32;j++){
    const x=(j*91*i+37*j*j)%760,y=(j*77+54)%504,r=3+j%18;
    if(x>185&&x<600&&y>70)continue;
    oval(x,y,r*2,r*2,light(x,y,r*2,'white','#ffffff00'));
    oval(x,y,1.8,r,'white');oval(x,y,r,1.8,'white');
  }
  return canvas.toDataURL('image/webp',.94).split(',')[1];
};
