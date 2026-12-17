// Only included in builds with a measurement ID. An explicit choice is required.
(() => {
  const id = document.currentScript.dataset.id;
  const key = 'pixelrush-analytics';
  const disabled = 'ga-disable-' + id;
  const status = document.querySelector('#analyticsStatus');
  const allow = document.querySelector('#analyticsAllow');
  const stop = document.querySelector('#analyticsStop');
  let started = false;

  function measure() {
    started = true;
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    gtag('js', new Date());
    gtag('config', id, {
      page_location: location.origin + location.pathname,
      page_referrer: document.referrer ? new URL(document.referrer).origin : '',
      allow_google_signals: false, allow_ad_personalization_signals: false,
      cookie_domain: location.hostname, cookie_expires: 60 * 60 * 24 * 90
    });
    const tag = document.createElement('script');
    tag.async = true;
    tag.referrerPolicy = 'no-referrer';
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(tag);
  }
  function sync() {
    let allowed = false;
    const blocked = !!navigator.globalPrivacyControl;
    try { allowed = !blocked && localStorage.getItem(key) === 'yes'; } catch {}
    window[disabled] = !allowed;
    if (status) {
      status.textContent = blocked ? 'Off because Global Privacy Control is on.' : allowed ? 'Analytics is on.' : 'Analytics is off.';
      allow.disabled = allowed || blocked;
      stop.disabled = !allowed;
    }
    if (allowed && !started) measure();
    if (!allowed) {
      for (const name of ['_ga', '_ga_' + id.slice(2)]) {
        if (document.cookie.split('; ').some(pair=>pair.startsWith(name+'=')))
          document.cookie = name+'=; Max-Age=0; Path=/; Domain='+location.hostname;
      }
      if (started) location.reload();
    }
  }
  function choose(value) {
    try { localStorage.setItem(key, value); }
    catch { status.textContent = 'Unable to save this choice. Check browser storage settings.'; return; }
    sync();
  }
  if (allow) {
    allow.onclick = () => choose('yes');
    stop.onclick = () => choose('no');
  }
  window.addEventListener('storage', e=>{ if (!e.key || e.key === key) sync(); });
  window.addEventListener('pageshow', sync);
  sync();
})();
