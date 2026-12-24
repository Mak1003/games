// Render four original covers from layered, lit pieces at card resolution.
module.exports=function cover({id,i}){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
  canvas.width=760;canvas.height=504;
  const pi=Math.PI;
  let seed=i*119;
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  const [deep,light,accent]={
    checkers:['#130838','#ac125f','#ffab49'],reversi:['#001438','#007674','#34ffcf'],
    gomoku:['#221335','#ac472f','#ffc365'],'dots-and-boxes':['#140846','#5127a4','#54edff']
  }[id];
  function gradient(x,y,r,...cols){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    cols.forEach((v,j)=>g.addColorStop(j/(cols.length-1),v));return g;
  }
  function circle(x,y,r,fill){
    c.beginPath();c.arc(x,y,r,0,2*pi);c.fillStyle=fill;c.fill();
  }
  function stroke(x,y,X,Y,w,col){
    c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.lineWidth=w;c.strokeStyle=col;c.stroke();
  }
  function glint(x,y,r){
    circle(x,y,r,gradient(x,y,r,'#fff','#fff5','#fff0'));
    for(const a of [0,pi/2]){
      c.save();c.translate(x,y);c.rotate(a);c.scale(1,.05);
      circle(0,0,r,gradient(0,0,r,'white','#fff0'));c.restore();
    }
  }
  c.fillStyle=gradient(400,180,485,accent,light,deep);c.fillRect(0,0,760,504);
  for(let j=0;j<120;j++){
    const a=rnd()*pi*2,r=130+rnd()*330;
    stroke(380+Math.cos(a)*r,250+Math.sin(a)*r,380+Math.cos(a)*600,250+Math.sin(a)*600,1+rnd()*5,'#ffffff19');
  }
  const types={
    red:['#fff4b5','#ff6657','#fa1740','#990832','#480626'],
    white:['#fff','#f6ffff','#bddefc','#586eaa','#273057'],
    black:['#7890af','#303f61','#151b36','#050a20','#05031f'],
    gold:['#ffffbe','#ffd778','#ff9906','#b4450b','#692442'],
    green:['#aeffeb','#4affe0','#04b8a3','#006176','#0a1940']
  };
  function disk(x,y,r,col,angle=0,ratio=.73,king=false){
    const [high,mid,base,low,rim]=types[col];
    c.save();c.translate(x,y);c.rotate(angle);c.scale(r,r*ratio);
    circle(0,.32,1.24,gradient(0,.32,1.24,'#030020da','#030020a1','#03002000'));
    const band=c.createLinearGradient(-1,0,1,0);
    [low,mid,low,rim,base,high,low].forEach((v,j)=>band.addColorStop(j/6,v));
    for(let d=.28;d>=.015;d-=.013)circle(0,d,1,d>.24?rim:band);
    circle(0,0,1,gradient(-.5,-.75,1.9,'#fff',high,mid,low));
    circle(0,0,.955,gradient(-.34,-.66,1.68,high,mid,base,low));
    if(id==='checkers'){
      circle(0,.01,.79,high);circle(0,0,.77,low);
      circle(0,.025,.72,gradient(-.43,-.45,1.65,mid,base,low));
    }
    if(king){
      const crown=new Path2D('M-.5 -.28 L-.23 -.08 L0 -.5 L.23 -.08 L.5 -.28 L.36 .16 L-.36 .16Z M-.35 .22H.35V.32H-.35Z');
      c.lineWidth=.06;c.strokeStyle='#960336';c.stroke(crown);
      c.fillStyle=gradient(0,-.4,.8,'#fff','#fffb85','#ffb000');c.fill(crown);
    }
    c.restore();
  }
  c.save();c.translate(380,id==='checkers'?405:264);c.scale(1,.74);c.rotate(-.29);
  if(id==='dots-and-boxes'){
    c.lineCap='round';
    for(let y=-4;y<4;y++)for(let x=-4;x<4;x++){
      const X=x*151-78,Y=y*151-78,cyan=(x+y)%2===0;
      const col=cyan?'#26efff':'#ff399f';
      if(Math.abs(x)+Math.abs(y)<2){
        c.fillStyle=gradient(X+75,Y+75,105,cyan?'#0473b6':'#9623af',col);c.fillRect(X,Y,151,151);
      }
      for(const [dx,dy] of [[151,0],[0,151]]){
        c.shadowBlur=20;c.shadowColor=col;
        stroke(X,Y,X+dx,Y+dy,14,col);c.shadowBlur=0;
        stroke(X,Y,X+dx,Y+dy,4,'white');
      }
    }
    for(let y=-3;y<4;y++)for(let x=-3;x<4;x++)disk(x*151-78,y*151-78,24,'white',0,1);
  }else{
    const s=id==='gomoku'?104:143;
    for(let y=-4;y<4;y++)for(let x=-5;x<5;x++){
      const X=x*s-s/2,Y=y*s-s/2;
      if(id!=='checkers'||y>=-1){
        c.fillStyle=id==='checkers'?((x+y)%2?'#220d48':'#dd638e'):id==='gomoku'?'#a8482377':'#00615b95';
        c.fillRect(X,Y,s,s);
        c.strokeStyle=id==='gomoku'?'#5f1927':'#ffffff55';c.lineWidth=3;c.strokeRect(X,Y,s,s);
      }
    }
    if(id==='gomoku'){
      for(let y=-2;y<2;y++)for(let x=-3;x<3;x++){
        if(y!==0&&rnd()<.75)disk((x+.5)*s,(y+.5)*s,45,rnd()<.65?'green':'gold',0,1);
      }
      c.shadowBlur=36;c.shadowColor='#ffdd38';
      stroke(-390,s/2,390,s/2,12,'#fff');c.shadowBlur=0;
      for(let j=-2;j<=2;j++)disk((j+.5)*s,s/2,48,'gold',0,1);
    }
    if(id==='reversi'){
      for(let j=-2;j<=2;j++)for(let k=-1;k<=2;k++)if(j||k>1)
        disk(j*s,k*s,62,(j+k)%2?'black':'white',0,1);
    }
  }
  c.restore();
  if(id==='checkers'){
    disk(622,351,116,'white',.16);disk(135,345,112,'white',-.07);
    disk(368,322,161,'red');disk(368,270,161,'red');
    disk(370,175,163,'red',-.26,.8,true);glint(263,95,82);
  }
  if(id==='reversi'){
    disk(286,195,139,'black',-.44,.86);disk(483,210,149,'white',.49,.78);
    glint(385,150,69);
  }
  if(id==='dots-and-boxes')glint(441,180,76);
  if(id==='gomoku')glint(541,249,65);
  for(let j=0;j<45;j++){
    const x=rnd()*760,y=rnd()*504;
    if(Math.abs(x-380)>205||y<72)glint(x,y,rnd()**3*31+3);
  }
  c.fillStyle=gradient(380,235,470,'#0e082000','#0e082000','#0e08209c');c.fillRect(0,0,760,504);
  return canvas.toDataURL('image/webp',.94).split(',')[1];
};
