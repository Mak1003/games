// Only included in builds with a measurement ID. An explicit choice is required.
(() => {
  const id = document.currentScript.dataset.id;
  const key = 'pixelrush-analytics';
  const disabled = 'ga-disable-' + id;
  const status = document.querySelector('#analyticsStatus');
  const allow = document.querySelector('#analyticsAllow');
  const stop = document.querySelector('#analyticsStop');
  const prompt = document.querySelector('#analyticsPrompt');
  const deferred = key + '-later';
  const day = 24 * 60 * 60 * 1000;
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
    let choice;
    const blocked = !!navigator.globalPrivacyControl;
    try { choice = localStorage.getItem(key); } catch { choice = 'unavailable'; }
    // Keep the deadline in the same key so an explicit yes or no replaces it atomically.
    const until = choice?.startsWith('later:') ? Number(choice.slice(6)) : 0;
    const snoozed = until > Date.now();
    if (choice?.startsWith('later:') && !snoozed) choice = null;
    const allowed = !blocked && choice === 'yes';
    if (prompt?.open && (blocked || choice)) {
      try { sessionStorage.removeItem(deferred); } catch {}
      prompt.close();
    }
    window[disabled] = !allowed;
    if (status) {
      status.textContent = blocked ? 'Off because Global Privacy Control is on.' : allowed ? 'Analytics is on.' : 'Analytics is off.';
      if (!blocked && snoozed) status.textContent = 'Analytics is off. We’ll ask again after ' + new Date(until).toLocaleString() + '.';
      if (choice === 'unavailable') status.textContent = 'Analytics is off because browser storage is unavailable.';
      allow.disabled = allowed || blocked || choice === 'unavailable';
      stop.textContent = allowed ? 'Turn off' : 'Always off';
      stop.disabled = blocked || choice === 'no' || choice === 'unavailable';
    }
    if (allowed && !started) measure();
    if (!allowed) {
      for (const name of ['_ga', '_ga_' + id.slice(2)]) {
        if (document.cookie.split('; ').some(pair=>pair.startsWith(name+'=')))
          document.cookie = name+'=; Max-Age=0; Path=/; Domain='+location.hostname;
      }
      if (started) location.reload();
    }
    return !blocked && choice === null;
  }
  function choose(value) {
    try { localStorage.setItem(key, value); }
    catch {
      const message = status || prompt.querySelector('[role="status"]');
      message.hidden = false;
      message.textContent = 'Unable to save this choice. Check browser storage settings.';
      return;
    }
    sync();
  }
  if (allow) {
    allow.onclick = () => choose('yes');
    stop.onclick = () => choose('no');
  }
  function shouldAsk() {
    const type = performance.getEntriesByType('navigation')[0]?.type;
    if (!type || type === 'reload') return true;
    if (type !== 'back_forward' && !document.referrer.startsWith(location.origin + '/')) return true;
    try { return !sessionStorage.getItem(deferred); } catch { return false; }
  }
  window.addEventListener('storage', e=>{ if (!e.key || e.key === key) sync(); });
  window.addEventListener('pageshow', sync);
  if (sync() && prompt?.showModal && shouldAsk()) {
    // A dismissal only defers this question during in-site navigation.
    function later() {
      try { sessionStorage.setItem(deferred, '1'); } catch {}
    }
    prompt.addEventListener('cancel', later);
    prompt.querySelector('a').onclick = later;
    prompt.querySelector('#analyticsLater').onclick = () => { later(); prompt.close(); };
    prompt.querySelector('#analyticsYes').onclick = () => choose('yes');
    prompt.querySelector('#analyticsNo').onclick = () => choose('no');
    prompt.querySelector('#analyticsSnooze').onclick = () => choose('later:' + (Date.now() + day));
    // Space and the search shortcut must not trigger games behind the dialog.
    prompt.addEventListener('keydown', e=>e.stopPropagation());
    prompt.showModal();
  }
})();
