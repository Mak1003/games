// The browser and origin share this allowlist. No account, room or leaderboard fields.
function progressRules(games,now=Date.now){
  const ids=games.map(g=>String(g.i));
  const scores=games.filter(g=>g.i<12||g.mini).map(g=>String(g.i)).concat('climb');
  const arcade=games.filter(g=>g.i<12).map(g=>String(g.i)).concat('climb');
  const valid=n=>Number.isSafeInteger(n)&&n>=0;
  const number=n=>valid(n)?n:0;
  // Favor the newest explicit heart change, including removals. An old browser
  // import has lower priority than any explicit change on a connected device.
  function merge(a={},b={}){
    const out={version:1,best:{},levels:{},hearts:{}};
    for(const id of ids){
      const x=a.hearts?.[id],y=b.hearts?.[id];
      const stamp=v=>Number.isSafeInteger(v)&&Math.abs(v)<=now()+300000?v:0;
      const left=stamp(x),right=stamp(y);
      const value=Math.abs(left)===Math.abs(right)?Math.min(left,right):Math.abs(left)>Math.abs(right)?left:right;
      if(value)out.hearts[id]=value;
    }
    for(const id of scores){
      const x=a.best?.[id],y=b.best?.[id];
      if(valid(x)||valid(y))out.best[id]=Math.max(number(x),number(y));
    }
    for(const id of arcade){
      const x=a.levels?.[id],y=b.levels?.[id];
      if(!x&&!y)continue;
      const bests=[];
      for(let i=0;i<5;i++){
        const l=x?.bests?.[i],r=y?.bests?.[i];
        if(valid(l)||valid(r))bests[i]=Math.max(number(l),number(r));
      }
      out.levels[id]={cleared:Math.min(5,Math.max(number(x?.cleared),number(y?.cleared))),
        longest:Math.max(number(x?.longest),number(y?.longest)),bests};
    }
    for(const record of [a,b]){
      const day=record.runDay;
      if(!valid(day)||day>Math.floor(now()/86400000)+1||!valid(record.runBest))continue;
      if(day>(out.runDay??-1)){out.runDay=day;out.runBest=record.runBest;}
      else if(day===out.runDay)out.runBest=Math.max(out.runBest,record.runBest);
    }
    return out;
  }
  function favoritesOf(record){
    return Object.keys(record.hearts).filter(k=>record.hearts[k]>0)
      .sort((a,b)=>record.hearts[b]-record.hearts[a]).map(Number);
  }
  return {merge,favoritesOf};
}
if(typeof module!=='undefined')module.exports=progressRules;
