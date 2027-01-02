'use strict';
// Keep the existing game, iframe and room alive when the viewport changes.
const playScreen = (() => {
  const button = $('#full, #miniFull, #expandBoard, #expandGuest');
  if (!button) return; // Games launched in a new tab control their own display.
  const board = button.id === 'expandBoard';
  const area = board ? button.closest('.game') : button.closest('#stage, #mini, #session');
  const label = board ? 'Expand board' : 'Full screen';
  const exitLabel = board ? 'Exit expanded board' : 'Exit full screen';
  const outside = [];
  let active = false;
  function layout(on) {
    if (on === active) return;
    active = on;
    area.classList.toggle('playFocus',on);
    document.body.classList.toggle('inGame',on);
    if (board) document.body.classList.toggle('bigBoard',on);
    button.setAttribute('aria-pressed',String(on));
    button.title = on ? exitLabel : label;
    button.setAttribute('aria-label',button.title);
    if (button.id === 'expandGuest') button.textContent = on ? 'Exit' : label;
    if (on) {
      // Keep Tab inside the game on browsers without native fullscreen.
      for (let el=area; el!==document.body; el=el.parentElement) {
        for (const sibling of el.parentElement.children) {
          if (sibling !== el && !sibling.inert && !sibling.matches('script,dialog,#toast')) {
            sibling.inert = true;
            outside.push(sibling);
          }
        }
      }
      area.scrollTop = 0;
    } else {
      for (const el of outside.splice(0)) el.inert = false;
    }
    if (!board && !area.hidden) area.querySelector('canvas')?.focus({preventScroll:true});
  }
  function exit() {
    layout(false);
    if (document.fullscreenElement === area) document.exitFullscreen().catch(()=>{});
  }
  button.setAttribute('aria-pressed','false');
  button.onclick = () => {
    if (active) return exit();
    layout(true);
    if (document.fullscreenEnabled && area.requestFullscreen) {
      // Embedded browsers can deny the request. The CSS layout remains usable.
      try { area.requestFullscreen().catch(()=>{}); } catch {}
    }
  };
  document.addEventListener('fullscreenchange',()=>{
    if (active && !document.fullscreenElement) layout(false);
    else if (!active && document.fullscreenElement === area) exit();
  });
  function escape(e) {
    if (active && e.key === 'Escape' && !$('dialog[open]')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      exit();
      if (board) button.focus({preventScroll:true});
    }
  }
  document.addEventListener('keydown',escape,true);
  const frame = $('.boardArea iframe');
  if (frame) {
    const listen = () => frame.contentDocument?.addEventListener('keydown',escape,true);
    frame.addEventListener('load',listen);
    listen();
  }
  window.addEventListener('pagehide',exit);
  return {exit};
})();
