/* ==========================================================================
   SMOOTH NAVIGATION: the tool behaves like one screen.

   Why it blinked: every section, tool and tab switch hid the screen, rebuilt
   it, jumped to the top and played an entrance animation from invisible
   (os-enter, plus some 30 "rise in" animations from the design layers). The
   same animations replayed whenever a screen was redrawn, including each time
   a teammate's change synced in, so the page kept flashing.

   Now:
   · the entrance animations play once, when the tool first opens; after that
     content just appears where it belongs (spinners and progress keep moving,
     and dialogs and toasts keep their small pop)
   · clicking a section, a tool or a tab cross-fades from one screen to the
     next (the browser's view transitions), with the top bar holding still
   · each tool remembers where you had scrolled to, instead of jumping to the top
   · respects "reduce motion": then there is no fade at all
   ========================================================================== */
(function () {
'use strict';
if (typeof document === 'undefined' || !document.getElementById('appShell')) return;
if (typeof isPublicView === 'function' && isPublicView()) return;

const RM = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const VT = typeof document.startViewTransition === 'function';

/* ---------- styles (added after edge.css so they have the last word) ---------- */
const css = `
/* after the first paint, content inside the screens no longer animates in */
body.sn-calm #appShell :not([class*=spin]):not([class*=busy]):not([class*=load]):not([class*=pulse]):not([class*=shimmer]):not([class*=skel]):not([class*=prog]):not([class*=live]):not([class*=dot]):not(svg *):not(:is([role=dialog],[aria-modal=true],[class*=modal],[class*=toast],[class*=popover],[class*=menu],.trk-panel,.claude-acts) *):not(:is([role=dialog],[aria-modal=true],[class*=modal],[class*=toast],[class*=popover],[class*=menu])),
body.sn-calm .os-enter{animation:none !important;}
/* the screen swap itself: one short cross-fade, the top bar stays put */
::view-transition-old(root),::view-transition-new(root){animation-duration:.18s;animation-timing-function:cubic-bezier(.2,.8,.2,1);}
#topNav{view-transition-name:sn-topnav;}
::view-transition-old(sn-topnav),::view-transition-new(sn-topnav){animation:none;mix-blend-mode:normal;}
::view-transition-group(sn-topnav){animation-duration:0s;}
@media (prefers-reduced-motion:reduce){::view-transition-old(root),::view-transition-new(root){animation:none;}}
`;
const st = document.createElement('style');
st.id = 'smoothNavCss';
st.textContent = css;
(document.body || document.documentElement).appendChild(st);

/* The opening entrance plays; once the first screen has settled, it never replays. */
function settle(){ document.body.classList.add('sn-calm'); }
const shell = document.getElementById('appShell');
const whenShown = () => {
  if (!shell.classList.contains('hidden')){ setTimeout(settle, 1600); return true; }
  return false;
};
if (!whenShown()){
  const mo = new MutationObserver(() => { if (whenShown()) mo.disconnect(); });
  mo.observe(shell, {attributes: true, attributeFilter: ['class']});
  setTimeout(settle, 20000);   /* whatever happens, never later than this */
}

/* ---------- each tool keeps its own scroll position ---------- */
const scrolls = {};
if (typeof setModule === 'function'){
  const orig = setModule;
  window.setModule = function (m){
    const cur = (typeof state !== 'undefined' && state && state.seoModule) || '';
    if (cur) scrolls[cur] = window.scrollY;
    const r = orig.apply(this, arguments);
    const back = scrolls[m] || 0;
    if (back) requestAnimationFrame(() => window.scrollTo({top: back, behavior: 'auto'}));
    return r;
  };
  try{ setModule = window.setModule; }catch(e){}
}

/* ---------- cross-fade between screens on a click ----------
   The click is held for one frame while the browser takes a picture of the
   screen as it is, then the same click goes through and the new screen fades
   in over the old one. Only clicks on navigation (sections, tools, tabs). */
const NAV = [
  '.os-sec', '.os-sub-b', '.tn-mod', '#tnHome', '.rail-home', '.hub-card',
  '.rail-nav-btn', '.serp-mode', '.seo-mode', '.seo-tab', '.eds-back-btn', '.os-tab', '[data-tab]', '[data-seotab]'
].join(',');
let replaying = false;
document.addEventListener('click', e => {
  if (!VT || RM() || replaying || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const el = e.target && e.target.closest && e.target.closest(NAV);
  if (!el || el.disabled || el.closest('[role=dialog],.modal,.claude-acts,.trk-panel') || !document.body.contains(el)) return;
  if (el.classList.contains('on') && !el.classList.contains('os-sub-trk')) return;   /* already here: nothing to fade */
  e.preventDefault(); e.stopImmediatePropagation();
  /* The same click goes through as a fresh event, a moment later. el.click() was not enough: Chrome can run
     the transition's callback while the first click is still being handled, and then ignores a click() on an
     element that is already mid-click, so the button did nothing (Dec 1, 2026: Team tracker wouldn't open). */
  const replay = () => {
    replaying = true;
    try{ el.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, composed: true, view: window, detail: 1})); }
    finally{ replaying = false; }
  };
  let t;
  try{
    t = document.startViewTransition(() => new Promise(res => setTimeout(() => { try{ replay(); }finally{ res(); } }, 0)));
  }catch(err){
    setTimeout(replay, 0);
    return;
  }
  /* a transition the browser skips (tab hidden, another one running) still happens, just without the fade */
  if (t) ['ready', 'finished', 'updateCallbackDone'].forEach(k => { if (t[k] && t[k].catch) t[k].catch(() => {}); });
}, true);

window.EDGE_smoothNav = {settle, scrolls};
})();
