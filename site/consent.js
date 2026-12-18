// Only included on enabled browse pages. Keep Auto ads OFF in AdSense.
// The Google tag starts Privacy & messaging. Only a separate manual unit
// is requested after the configured consent signals are available.
(() => {
  const ad = document.querySelector('#ad');
  const choices = document.querySelector('#adChoices');
  if (!ad || !choices || navigator.globalPrivacyControl) return;

  function start() {
    if (navigator.globalPrivacyControl) return;
    const fc = window.googlefc = window.googlefc || {};
    fc.callbackQueue = fc.callbackQueue || [];
    let requested = false;
    let withdrawn = false;
    function clear() {
      ad.hidden = true;
      ad.querySelector('ins')?.remove();
    }
    function checkConsent() {
      const api = window.googlefc;
      const granted = api?.ConsentModePurposeStatusEnum?.GRANTED;
      const canChange = typeof api?.showRevocationMessage === 'function';
      choices.hidden = !canChange;
      let values;
      try { values = api?.getGoogleConsentModeValues?.(); }
      catch { clear(); return; }
      if (withdrawn || navigator.globalPrivacyControl || !canChange || granted !== 1 ||
          values?.adStoragePurposeConsentStatus !== granted ||
          values?.adUserDataPurposeConsentStatus !== granted) {
        clear();
        return;
      }
      if (requested || !ad.parentElement.clientWidth) return;
      requested = true;
      const unit = document.createElement('ins');
      unit.className = 'adsbygoogle';
      // Apply teen treatment for everyone, even if Google reports personalization consent.
      Object.assign(unit.dataset, {adClient:ad.dataset.client, adSlot:ad.dataset.slot,
        adFormat:'auto', fullWidthResponsive:'false', tagForAgeTreatment:'2'});
      ad.append(unit);
      ad.hidden = false;
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); }
      catch { clear(); }
    }
    choices.onclick = () => {
      withdrawn = true;
      clear();
      window.googlefc.showRevocationMessage();
    };
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
    fc.callbackQueue.push({CONSENT_MODE_DATA_READY: checkConsent});
    const tag = document.createElement('script');
    tag.async = true;
    tag.crossOrigin = 'anonymous';
    tag.referrerPolicy = 'strict-origin';
    tag.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ad.dataset.client;
    document.head.append(tag);
  }
  // GA4 permission is separate. Avoid presenting two dialogs at once.
  const prompt = document.querySelector('#analyticsPrompt');
  if (prompt?.open) prompt.addEventListener('close', start, {once:true});
  else start();
})();
