// A local animation only. No typing events or message contents leave this module.
export function jungleChat(stage) {
  stage.innerHTML=`
    <div class="jungleTitle">Jungle <span>Chat</span></div>
    <div class="treetop">
      <svg class="banana" viewBox="0 0 44 44" fill="none">
        <path d="M7 31C21 34 31 20 29 10L26 6L31 4L33 10C49 24 25 48 7 34Z" fill="#ffb220" stroke="#512559" stroke-width="2"/>
        <path d="M8 32Q35 37 31 10Q41 38 8 32" fill="#fffda1"/>
        <path d="M7 32Q23 35 30 16Q30 30 7 32" fill="#ffeb43"/>
        <path d="M25 6l6-3M7 31l-1 4" stroke="#603031" stroke-width="3"/>
        <path d="M11 8l2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM37 29l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z" fill="#fffdd0"/>
      </svg>
      <div class="runner">
        <svg class="monkey" viewBox="0 0 76 68" fill="#7546c6" stroke="#19122d" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <g class="tail" fill="none">
            <path d="M37 52C13 72-3 39 14 38C24 38 20 49 15 46" stroke-width="8"/>
            <path d="M37 52C13 72-3 39 14 38C24 38 20 49 15 46" stroke="#985eea" stroke-width="4"/>
          </g>
          <g class="backArm"><path d="M47 39Q54 47 61 42L65 47Q54 58 46 50Z"/><circle cx="64" cy="43" r="5" fill="#ffcc88"/></g>
          <g class="backFoot"><path d="M42 53L54 51L55 62H47L40 58Z"/><path fill="#ffbd76" d="M48 60Q61 56 59 65H47Z"/></g>
          <path d="M36 36Q25 46 31 55Q37 62 49 55Q54 48 48 37Z"/>
          <path fill="#ffca8d" d="M46 41Q55 50 47 55Q36 52 46 41Z"/>
          <g class="frontFoot"><path d="M33 49Q25 47 27 57L32 63L39 60L40 54Z"/><path fill="#ffce8b" d="M31 60Q44 56 43 65H30Z"/></g>
          <g class="frontArm"><path d="M38 39Q31 35 21 46L26 51Q35 50 38 44"/><circle cx="23" cy="49" r="5.5" fill="#ffdd9d"/></g>
          <path stroke="#baff55" stroke-width="4" d="M35 39Q42 44 51 40"/>
          <image class="monkeyHead" href="/assets/playing-monkey.svg" x="20" y="0" width="46" height="46"/>
        </svg>
      </div>
    </div>`;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function reset() {
    stage.classList.remove('typing','running','far');
  }
  stage.addEventListener('animationend',e=>{
    if (e.animationName==='canopyDash') {
      stage.classList.toggle('far');
      stage.classList.remove('running');
    }
    if (e.animationName==='monkeyHop') stage.classList.remove('typing');
  });
  reduced.addEventListener('change',reset);
  return {
    reset,
    hop() {
      if (!reduced.matches && !stage.classList.contains('running')) stage.classList.add('typing');
    },
    run() {
      if (reduced.matches || document.hidden) return;
      stage.classList.remove('typing');
      stage.classList.add('running');
    }
  };
}
