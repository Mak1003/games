'use strict';
// Render local, static link previews. No network or browser is needed in production.
const {chromium}=require('playwright');
const fs=require('node:fs');
const {library}=require('../site/catalog');
const {groups}=require('./guides.cjs');
function asset(file){
  const type=file.endsWith(".svg")?"image/svg+xml":file.endsWith(".woff2")?"font/woff2":"image/webp";
  return "data:"+type+";base64,"+fs.readFileSync("site/assets/"+file,"base64");
}
const cards=[
  ['home','Free browser games',library.length+' games · No download','neon-drift'],
  ['daily-run','Daily Run','3 games · 60 seconds','sky-hop'],
  ...Object.keys(groups).map(cat=>[cat.toLowerCase(),cat+' games','Free browser games',library.find(g=>g.cat===cat).id]),
  ...library.map(g=>[g.id,g.name,g.cat+' · Play free',g.id])
];
(async()=>{
  fs.mkdirSync('site/assets/share',{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)});
  try{
    const page=await browser.newPage({viewport:{width:1200,height:630}});
    await page.setContent(`<!doctype html><style>
    @font-face{font-family:Russo;src:url('${asset('russo-one.woff2')}')}
    @font-face{font-family:DM;src:url('${asset('dm-sans.woff2')}')}
    body{margin:0;background:radial-gradient(ellipse at 35% 100%,#39215e,transparent 76%),#0e0f14;color:white;font:38px Russo}
    header{position:absolute;top:52px;left:60px;display:flex;align-items:center;gap:12px}
    main{position:absolute;left:64px;top:155px;height:295px;width:465px;display:flex;align-items:center;line-height:1.06;letter-spacing:-2px;font-size:82px}
    #art{position:absolute;top:75px;right:-52px;width:700px;height:480px;border-radius:48px;object-fit:cover;box-shadow:0 0 0 2px #ffffff33,0 24px 68px #0006;transform:rotate(-5deg)}
    footer{position:absolute;left:64px;bottom:72px;font:800 31px DM;color:#baff55}
    </style><img id="art"><header><img width="66" src="${asset('playing-monkey.svg')}"><span>Playing<span style="color:#baff55">Monkey</span></span></header><main></main><footer></footer>`);
    for(const [id,name,label,art] of cards){
      if(process.env.ART_ONLY&&!process.env.ART_ONLY.split(',').includes(id))continue;
      await page.evaluate(async({name,label,src})=>{
        const main=document.querySelector('main'),img=document.querySelector('#art');
        img.src=src;
        main.textContent=name;
        document.querySelector('footer').textContent=label;
        main.style.fontSize='82px';
        await Promise.all([document.fonts.ready,img.decode(),document.querySelector('header img').decode()]);
        for(let size=82;size>46 && (main.scrollWidth>main.clientWidth||main.scrollHeight>main.clientHeight);)
          main.style.fontSize=(--size)+'px';
        if(main.scrollWidth>main.clientWidth||main.scrollHeight>main.clientHeight)throw Error(name);
      },{name,label,src:asset(library.find(g=>g.id===art).pic.slice('/assets/'.length))});
      await page.screenshot({path:'site/assets/share/'+id+'.jpg',quality:83});
    }
    console.log('Rendered social cards.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
