(() => {
  'use strict';
  const frame = $('.boardArea iframe');
  const loader = $('#loader');
  const panel = $('.panel fieldset');
  const progressText = $('#progress');
  const preset = $('#preset');
  const deadline = Date.now() + 25000;
  function init() {
    const doc = frame.contentDocument;
    const puzzle = doc?.getElementById('puzzle');
    if (!puzzle || puzzle.style.display === 'none') {
      if (Date.now() < deadline && !doc?.documentElement?.dataset.error)
        return setTimeout(init,45);
      loader.textContent = 'The board could not load. Check your connection and reload.';
      return;
    }
    const canvas = doc.getElementById('puzzlecanvas');
    const focus = () => canvas.focus({preventScroll:true});
    doc.addEventListener('keydown',event => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      $('#searchBtn').click();
    },true);
    // Relay one pointer through the native mouse handlers. Preserve drag gestures
    // and the alternate button actions even on single-button touchscreens.
    let mode = 0, pointer = null, button;
    function forward(event,type) {
      event.preventDefault();
      canvas.dispatchEvent(new frame.contentWindow.MouseEvent(type, {
        button, clientX:event.clientX, clientY:event.clientY,
        bubbles:true, cancelable:true
      }));
    }
    canvas.onpointerdown = event => {
      if (pointer!==null) return;
      pointer=event.pointerId;
      canvas.setPointerCapture(pointer);
      button=event.shiftKey?1:event.ctrlKey?2:event.button||mode;
      forward(event,'mousedown');
    };
    canvas.onpointermove = event => {
      if(pointer===event.pointerId)forward(event,'mousemove');
    };
    canvas.onpointerup = canvas.onpointercancel = event => {
      if(pointer!==event.pointerId)return;
      pointer=null;
      forward(event,'mouseup');
    };
    function sync() {
      const text=doc.getElementById('statusbar')?.textContent || '';
      progressText.textContent=text;
      progressText.hidden=!text;
      for(const id of ['undo','redo'])
        panel.querySelector('[data-command="'+id+'"]').disabled=doc.getElementById(id).disabled;
    }
    new MutationObserver(sync).observe(puzzle,{
      attributes:true,attributeFilter:['disabled'],childList:true,subtree:true,characterData:true
    });
    const radios=[...doc.querySelectorAll('input[name=preset]')];
    for(const radio of radios) {
      const label=radio.closest('label').textContent.trim();
      if(/custom/i.test(label)) continue;
      const group=radio.closest('ul').parentElement;
      const title=group.tagName==='DIV'?group.childNodes[1].textContent.trim()+' · ':'';
      preset.add(new Option(title+label,radio.value,false,radio.checked));
    }
    preset.hidden=preset.options.length<2;
    preset.onchange=()=>{
      radios.find(r=>r.value===preset.value).click();
      sync(); focus();
    };
    panel.onclick=event=>{
      const btn=event.target.closest('button');
      if(!btn)return;
      if(btn.dataset.mode) {
        mode=+btn.dataset.mode;
        for(const item of panel.querySelectorAll('[data-mode]'))item.setAttribute('aria-pressed',item===btn);
      } else if(btn.dataset.command) doc.getElementById(btn.dataset.command).click();
      else if(btn.dataset.key) {
        const key=btn.dataset.key;
        canvas.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown',{
          key,code:key==='Backspace'?key:'Digit'+key,
          keyCode:key==='Backspace'?8:key.charCodeAt(0),bubbles:true,cancelable:true
        }));
      }
      sync(); focus();
    };
    panel.disabled=false;
    loader.hidden=true;
    sync();
  }
  init();
})();
