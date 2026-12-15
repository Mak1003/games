// The host consent manager must grant advertising consent before any Google request.
function loadAdvertising(){
  const ad=document.querySelector('#ad');
  if(!ad || !ad.hidden || navigator.globalPrivacyControl) return;
  const code=document.createElement('script');
  code.async=true;
  code.crossOrigin='anonymous';
  code.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+ad.querySelector('ins').dataset.adClient;
  code.onload=()=>{ad.hidden=false;(window.adsbygoogle=window.adsbygoogle||[]).push({})};
  document.head.append(code);
}
if(window.pixelRushAdsAllowed===true)loadAdvertising();
else window.addEventListener('pixelrush:ads-allowed',loadAdvertising,{once:true});
