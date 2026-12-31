// Never contact a game host until the player explicitly follows its launch link.
(() => {
  const link = document.querySelector('#loadGuest');
  if (!link) return;
  const intro = link.closest('.launch');
  const session = document.querySelector('#session');
  const viewport = document.querySelector('#viewport');
  const expand = document.querySelector('#expandGuest');
  expand.hidden = !document.fullscreenEnabled;
  expand.onclick = async () => {
    try { await viewport.requestFullscreen(); }
    catch { expand.hidden = true; }
  };
  function closeGame() {
    viewport.replaceChildren();
    session.hidden = true;
    intro.hidden = false;
    link.focus({preventScroll:true});
  }
  document.querySelector('#exitGuest').onclick = closeGame;
  window.addEventListener('pagehide', () => { if (!session.hidden) closeGame(); });
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const frame = document.createElement('iframe');
    frame.title = document.querySelector('.game h1').textContent;
    frame.allow = 'fullscreen; gamepad';
    frame.referrerPolicy = 'strict-origin';
    frame.sandbox = 'allow-scripts allow-same-origin allow-pointer-lock allow-orientation-lock';
    frame.src = link.href;
    intro.hidden = true;
    session.hidden = false;
    viewport.replaceChildren(frame);
    frame.focus({preventScroll:true});
  });
})();
