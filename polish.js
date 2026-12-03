/* ==========================================================================
   POLISH: small fixes across the tool's screens, loaded last so it has the
   final word.

   · A refresh stays where it started: the section, the tool, the client, the
     tab, the open report or maintenance site, and the scroll position. Kept
     per browser tab (sessionStorage), so two tabs never pull each other around,
     and never synced to the team (state.seoModule is shared through the cloud,
     which is why a refresh used to land on whatever a teammate last opened).
   · SEO: the Ranking match card is gone; the add-keyword bar no longer sticks
     over the list while scrolling; the four number tiles sit inside the page.
   · GBP Tracker: "What to do next" and "Who owns this area" sit side by side at
     the same height and start folded; a click opens either.
   · Maps never draw over the team tracker or anything else that floats above
     the page (Leaflet's panes used to escape into the page's stacking order).
   ========================================================================== */
(function () {
'use strict';
if (typeof document === 'undefined' || !document.getElementById('appShell')) return;
if (typeof isPublicView === 'function' && isPublicView()) return;

const $ = id => document.getElementById(id);
const X = 'html body.os-on';   /* outranks the design layers without !important wars on every line */

const css = `
/* ---------- maps stay inside their own box ---------- */
.leaflet-container{isolation:isolate;z-index:0}
body.trk-open #appShell .leaflet-container{visibility:hidden}

/* ---------- SEO: Ranking match removed ---------- */
#seoMatchCard{display:none !important}
/* with it gone, the right-hand panels (automatic scans, quick links) sit side by side across the page */
${X} #seoDashboardView .seo-dash-cols.pl-solo{grid-template-columns:minmax(0,1fr) !important}
${X} #seoDashboardView .seo-dash-cols.pl-solo > .seo-dash-main{display:none !important}
${X} #seoDashboardView .seo-dash-cols.pl-solo > .seo-dash-side{position:static !important;display:grid !important;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));align-items:stretch}

/* ---------- SEO: the add-keyword bar scrolls with the page (it used to stick halfway down, over the rows) ---------- */
${X} .seo-kw-toolbar{position:relative !important;top:auto !important;z-index:auto !important}

/* ---------- SEO: the four number tiles line up inside the page ---------- */
${X} #seoStatsGrid{display:grid !important;grid-template-columns:repeat(4,minmax(0,1fr)) !important;gap:14px !important;margin:16px 0 0 !important;padding:0 !important;background:none !important;border:0 !important;box-shadow:none !important;width:auto !important}
${X} #seoStatsGrid .seo-stat{margin:0 !important;min-width:0;display:flex;flex-direction:column;justify-content:center;min-height:112px}
${X} #seoStatsGrid .seo-stat-value{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media (max-width:900px){${X} #seoStatsGrid{grid-template-columns:repeat(2,minmax(0,1fr)) !important}}

/* ---------- SEO pictures: rows of equal height, nothing empty under the keyword map ---------- */
${X} .ev{align-items:stretch !important}
${X} .ev > .ev-card{display:flex;flex-direction:column;min-width:0}
${X} .ev-map{align-self:stretch !important}
${X} .ev-map .ev-track{flex:1 1 auto;min-height:120px}
${X} .ev-trendc .ev-tw{flex:1 1 auto}

/* ---------- GBP: the two lower panels, side by side, folded at first ---------- */
${X} .ws-lower{align-items:start !important}
@media (min-width:1100px){${X} .ws-lower{grid-template-columns:minmax(0,1fr) minmax(0,1fr) !important}}
#tipsBox.pl-fold > header, #compWrap.pl-fold > h4{cursor:pointer;user-select:none;position:relative;padding-right:44px !important}
#tipsBox.pl-fold > header::after, #compWrap.pl-fold > h4::after{content:"";position:absolute;right:18px;top:50%;width:8px;height:8px;margin-top:-6px;border-right:2px solid #87959C;border-bottom:2px solid #87959C;transform:rotate(45deg);transition:transform .25s cubic-bezier(.2,.8,.2,1),margin .25s}
#tipsBox.pl-fold.pl-shut > header::after, #compWrap.pl-fold.pl-shut > h4::after{transform:rotate(-45deg);margin-top:-4px}
#tipsBox.pl-fold.pl-shut > :not(header), #compWrap.pl-fold.pl-shut > :not(h4){display:none !important}
#tipsBox.pl-fold.pl-shut > header p{display:none}
#tipsBox.pl-fold > header .pl-count, #compWrap.pl-fold > h4 .pl-count{margin-left:10px;font:600 11.5px var(--ui,Inter,sans-serif);color:#87959C;background:#F2F5F5;border-radius:999px;padding:2px 9px;vertical-align:2px}
#tipsBox.pl-fold.pl-shut, #compWrap.pl-fold.pl-shut{min-height:0}
${X} #tipsBox.pl-fold > header, ${X} #compWrap.pl-fold > h4{min-height:62px;display:flex !important;flex-direction:column;justify-content:center;margin:0 !important;box-sizing:border-box}
${X} #tipsBox.pl-fold > header h3{margin:0 !important}
${X} #compWrap.pl-fold > h4{flex-direction:row;align-items:center;justify-content:flex-start;padding:0 44px 0 18px !important}
`;
const st = document.createElement('style'); st.id = 'polishCss'; st.textContent = css;
(document.body || document.documentElement).appendChild(st);

/* ======================================================================
   SEO dashboard: the right-hand panels take the whole width when nothing
   is left in the main column.
   ====================================================================== */
function solo(){
  const cols = document.querySelector('#seoDashboardView .seo-dash-cols'); if (!cols) return;
  const main = cols.querySelector('.seo-dash-main');
  const shown = main ? [...main.children].some(ch => ch.id !== 'seoMatchCard' && ch.offsetParent !== null && ch.getBoundingClientRect().height > 4) : false;
  /* measure with the main column visible, otherwise it never comes back */
  if (cols.classList.contains('pl-solo')){
    cols.classList.remove('pl-solo');
    const again = main ? [...main.children].some(ch => ch.id !== 'seoMatchCard' && ch.offsetParent !== null && ch.getBoundingClientRect().height > 4) : false;
    cols.classList.toggle('pl-solo', !again);
    return;
  }
  cols.classList.toggle('pl-solo', !shown);
}

/* ======================================================================
   GBP lower panels: folded until clicked.
   ====================================================================== */
function folds(){
  const tips = $('tipsBox'), comp = $('compWrap');
  [tips, comp].forEach(b => { if (b && !b.classList.contains('pl-fold')){ b.classList.add('pl-fold', 'pl-shut'); } });
  if (tips){ const h = tips.querySelector(':scope > header h3'); const n = tips.querySelectorAll('.tip').length; if (h){ let c = h.querySelector('.pl-count'); if (!c){ c = document.createElement('span'); c.className = 'pl-count'; h.appendChild(c); } c.textContent = n ? n + ' step' + (n === 1 ? '' : 's') : ''; } }
  if (comp){ const h = comp.querySelector(':scope > h4'); const n = comp.querySelectorAll('#compBody tr').length; if (h){ let c = h.querySelector('.pl-count'); if (!c){ c = document.createElement('span'); c.className = 'pl-count'; h.appendChild(c); } c.textContent = n ? n + ' business' + (n === 1 ? '' : 'es') : ''; } }
}
document.addEventListener('click', e => {
  const h = e.target.closest && e.target.closest('#tipsBox.pl-fold > header, #compWrap.pl-fold > h4');
  if (!h) return;
  h.parentNode.classList.toggle('pl-shut');
});

let paintT = 0;
const soon = () => { clearTimeout(paintT); paintT = setTimeout(() => { try{ solo(); }catch(e){} try{ folds(); }catch(e){} }, 120); };
const stage = $('appShell');
if (stage) new MutationObserver(soon).observe(stage, {childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class']});
soon();

/* ======================================================================
   WHERE YOU ARE: a refresh comes back to the same screen.
   ====================================================================== */
const KEY = 'edgeWhere';
const WHERE = {
  read(){
    const b = document.body.classList;
    const os = window.EDGE_OS, sec = os && os.section ? os.section() : '';
    const tabOn = document.querySelector('#seoModes .seo-mode.on');
    const w = {
      at: Date.now(),
      hub: !!($('hubScreen') && $('hubScreen').classList.contains('on')),
      sec, mod: (typeof state !== 'undefined' && state) ? state.seoModule : '',
      seoClient: state.activeSeoClientId || null, seoTab: window.EDGE && EDGE.seo && EDGE.seo.tab ? EDGE.seo.tab() : '',
      gbpClient: state.activeClientId || null, gbp: state.activeGbpId || null, view: state.view || '',
      reportTab: tabOn ? tabOn.dataset.seoview : '', reportHome: b.contains('os-rhome'),
      maintSite: window.EDGE_maint && EDGE_maint.where ? EDGE_maint.where() : '',
      trk: b.contains('trk-open'),
      gbpGrid: window.EDGE_DS && EDGE_DS.gbp ? !!EDGE_DS.gbp.grid : true,
      y: Math.round(window.scrollY || 0)
    };
    return w;
  },
  save(){ try{ sessionStorage.setItem(KEY, JSON.stringify(this.read())); }catch(e){} },
  get(){ try{ return JSON.parse(sessionStorage.getItem(KEY) || 'null'); }catch(e){ return null; } }
};
window.addEventListener('pagehide', () => WHERE.save());
window.addEventListener('beforeunload', () => WHERE.save());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') WHERE.save(); });

const has = (list, id) => id != null && Array.isArray(list) && list.some(x => x && x.id === id);
let touched = false;
['pointerdown', 'keydown', 'wheel'].forEach(k => window.addEventListener(k, () => { touched = true; }, {capture: true, once: true, passive: true}));

function apply(w){
  if (!w || !window.EDGE_OS || !window.EDGE) return false;
  try{
    if (has(state.seoClients, w.seoClient)) state.activeSeoClientId = w.seoClient;
    if (has(state.clients, w.gbpClient)){
      state.activeClientId = w.gbpClient;
      const c = state.clients.find(x => x && x.id === w.gbpClient);
      if (c && has(c.gbps, w.gbp)) state.activeGbpId = w.gbp;
      if (w.view) state.view = w.view;
    }
    if (w.hub){ EDGE_showHub(true); return true; }
    try{ EDGE_showHub(false); }catch(e){}
    const sec = w.sec || (w.mod === 'maint' ? 'maint' : 'seo');
    if (sec === 'seo') EDGE_OS.go('seo', ['seo', 'gbp', 'serp'].indexOf(w.mod) > -1 ? w.mod : 'seo');
    else EDGE_OS.go(sec);
    const DS = window.EDGE_DS;
    if (sec === 'seo' && w.mod === 'seo'){
      /* the client page keeps its own place (open client and tab) per tab; it only needs drawing again */
      if (DS && DS.seo && DS.seo.apply) DS.seo.apply(true);
      else if (w.seoTab && w.seoTab !== 'dashboard' && EDGE.seo.showTab) EDGE.seo.showTab(w.seoTab);
    }
    if (sec === 'seo' && w.mod === 'gbp' && DS && DS.gbp){
      const g = (state.clients || []).find(x => x && x.id === w.gbpClient);
      if (!w.gbpGrid && g && (g.gbps || []).length){
        DS.gbp.open(g);
        if (has(g.gbps, w.gbp) && state.activeGbpId !== w.gbp){ state.activeGbpId = w.gbp; try{ renderAll(); }catch(e){} DS.gbp.at = state.activeGbpId + '|' + state.view; DS.gbp.apply(true); }
      }
    }
    if (sec === 'report'){
      if (!w.reportHome && /^(rclient|rteam)$/.test(w.reportTab || '') && EDGE_OS.reportOpen){
        try{ localStorage.setItem('osPref:reportTab', w.reportTab); }catch(e){}
        setTimeout(() => EDGE_OS.reportOpen(state.activeSeoClientId), 80);
      }
    }
    if (sec === 'maint' && w.maintSite && window.EDGE_maint && EDGE_maint.open) setTimeout(() => { try{ EDGE_maint.open(w.maintSite); }catch(e){} }, 60);
    if (w.trk) setTimeout(() => { const b = document.querySelector('.os-sub-trk'); if (b && !document.body.classList.contains('trk-open')) b.click(); }, 200);
    if (w.y > 0){
      /* content draws in over a moment; follow it down until the page is tall enough */
      let n = 0; const go = () => { if (touched) return; if (document.documentElement.scrollHeight >= w.y + innerHeight * 0.5 || n > 25){ window.scrollTo({top: w.y, behavior: 'auto'}); return; } n++; setTimeout(go, 120); };
      setTimeout(go, 150);
    }
    return true;
  }catch(e){ console.warn('where', e); return false; }
}

/* Once the workspace is up (after sign-in), put the screen back; again shortly after,
   in case the first cloud copy re-drew something — unless you have already clicked. */
const W0 = WHERE.get();
if (W0 && Date.now() - (W0.at || 0) < 12 * 3600 * 1000){
  const shell = $('appShell');
  let done = false;
  const tryIt = () => {
    if (done || !shell || shell.classList.contains('hidden') || !window.EDGE_OS) return;
    done = true;
    apply(W0);
    [900, 2600, 4500].forEach(t => setTimeout(() => {
      if (touched) return;
      const now = WHERE.read();
      const off = (W0.hub !== now.hub) || (!W0.hub && (W0.sec !== now.sec || (W0.sec === 'seo' && W0.mod !== now.mod) || (W0.sec === 'seo' && W0.mod === 'seo' && W0.seoTab && W0.seoTab !== now.seoTab) || (W0.sec === 'report' && W0.reportHome !== now.reportHome) || (W0.sec === 'seo' && W0.mod === 'gbp' && W0.gbpGrid !== now.gbpGrid)));
      if (off) apply(Object.assign({}, W0, {y: touched ? 0 : W0.y}));
      else if (W0.y > 0 && Math.abs((window.scrollY || 0) - W0.y) > 40 && document.documentElement.scrollHeight >= W0.y + innerHeight * 0.5) window.scrollTo({top: W0.y, behavior: 'auto'});
    }, t));
  };
  if (shell){ new MutationObserver(tryIt).observe(shell, {attributes: true, attributeFilter: ['class']}); }
  setTimeout(tryIt, 400); setTimeout(tryIt, 1500);
}
window.EDGE_where = WHERE;
})();

/* ======================================================================
   REPORTS LOAD AHEAD: the moment a client's report is likely to open
   (pointing at its card on the Reporting home, or entering Reporting),
   its numbers start loading, so the widgets fill in almost at once.
   ====================================================================== */
(function () {
'use strict';
const warmed = {};
function warm(c){
  const A = window.EdgeReportsApp; if (!A || !c || !A.ctxFor || !A.reportsOf) return;
  if (warmed[c.id] && Date.now() - warmed[c.id] < 10 * 60 * 1000) return;
  warmed[c.id] = Date.now();
  try{
    const R = A.reportsOf(c), per = (R.client && R.client.period) || 'lastMonth';
    const ctx = A.ctxFor(c); ctx.R = A.rangeOf(A.validPeriod(per) ? per : 'lastMonth');
    const needs = new Set();
    (R.client.items || []).forEach(it => ((A.W[it.type] || {}).needs || []).forEach(n => needs.add(n)));
    needs.forEach(n => { try{ const p = ctx.get(n); if (p && p.catch) p.catch(() => {}); }catch(e){} });
  }catch(e){}
}
document.addEventListener('pointerover', e => {
  const card = e.target.closest && e.target.closest('[data-cid]');
  if (!card || !document.body.classList.contains('os-sec-report')) return;
  const c = (state.seoClients || []).find(x => x && x.id === card.dataset.cid); if (c) setTimeout(() => warm(c), 120);
}, {passive: true});
const mo = new MutationObserver(() => { if (document.body.classList.contains('os-sec-report')){ const c = (state.seoClients || []).find(x => x && x.id === state.activeSeoClientId); if (c) warm(c); } });
mo.observe(document.body, {attributes: true, attributeFilter: ['class']});
})();
