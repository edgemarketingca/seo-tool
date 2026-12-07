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
/* ---------- the SEO client bar never leaks into another pillar's top bar ---------- */
.eds-sbar[hidden]{display:none !important}
body:not(.os-sec-seo) .eds-sbar{display:none !important}

/* ---------- Google Ads / Social: the search bar stands on its own, under the numbers ---------- */
#adsStage .os-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:26px 0 4px;padding:12px 14px;background:#fff;border:1px solid #E8EBEE;border-radius:16px;box-shadow:0 10px 26px -22px rgba(16,24,40,.35)}
.os-search{display:flex;align-items:center;gap:9px;height:40px;min-width:min(340px,100%);padding:0 13px;border:1px solid #E1E5E8;border-radius:11px;background:#FAFBFB;color:#8A949C;transition:border-color .15s,box-shadow .15s,background .15s}
.os-search:focus-within{border-color:#0B7A85;background:#fff;box-shadow:0 0 0 4px rgba(11,122,133,.1)}
.os-search svg{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
html body:not(#_p1):not(#_p2):not(#_p3) .os-search input{flex:1;min-width:0;border:0 !important;outline:0 !important;background:transparent !important;font:500 13.5px var(--ui,Inter,sans-serif) !important;color:#1E2A32 !important;height:38px !important;box-shadow:none !important;padding:0 !important;border-radius:0 !important;width:auto !important}
html body:not(#_p1):not(#_p2):not(#_p3) .rh-q input{border:0 !important;outline:0 !important;background:transparent !important;box-shadow:none !important;padding:0 !important;border-radius:0 !important}
.os-search.wide{width:100%;margin-bottom:10px}
#adsStage .os-toolbar .os-btn{height:38px}
#adsStage .os-acct-h{position:relative}
html body #adsStage .os-head:has(+ [data-crhost]),html body #adsStage .os-head:has(+ .os-toolbar){min-height:0 !important;padding-bottom:34px !important}
#adsStage .os-kpis + [data-crhost]{margin-top:18px}
#adsStage .os-acct .grp-tags{margin:8px 0 0}
.os-soc-nm{flex:1;min-width:0}
.os-soc-nm b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.os-soc-nm .grp-tags{margin-top:4px}
.os-soc-wait{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:12px;border:1px dashed #DCE1E4;border-radius:12px;color:#6B7680;font-size:12.5px}
.os-pickl{display:flex;flex-direction:column;gap:2px;max-height:56vh;overflow:auto;margin-bottom:12px}
.os-pickl button{display:flex;align-items:center;gap:10px;border:0;background:none;border-radius:10px;padding:8px 10px;text-align:left;cursor:pointer;font:500 13px var(--ui,Inter,sans-serif);color:#1E2A32}
.os-pickl button:hover{background:#F4F6F7}
.os-pickl button b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.os-pickl button small{color:#8A949C;font-size:11.5px}
.rh-card .h .grp-mb{margin:-4px -6px 0 0}
.rh-card .grp-tags{margin:-2px 0 10px}
.eds-scard .eds-sc-foot .grp-mb{margin-left:2px;width:26px;height:26px}
.eds-scard .eds-sc-foot{align-items:center}
#seoStage .grp-bar.slim{margin:2px 0 10px}
.eds-sc-lbs .grp-tags{margin:4px 0 0}
.osh-checks{margin-top:18px}
.osh-checks .cr-panel{margin:0}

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
/* ---------- Social pillar (door 5 on Home; Live SERP is a tool inside SEO now) ---------- */
html body.os-on.eds:not(.report-mode):not(.embed-mode):not(#_eds):not(#_eds2) .os-sub-b[data-sub="serp"]{display:inline-flex !important}
html body.os-on.eds:not(.report-mode):not(.embed-mode):not(#_eds):not(#_eds2).eu-serp #osSub{display:flex !important}
html body.os-on.eds:not(.report-mode):not(.embed-mode):not(#_eds):not(#_eds2) .osh-t.social{order:5;--acc:#c2477b;--acc-1:#fbeef3;--glow:#f59ac0;animation-delay:.28s}
html body.os-on.eds:not(.report-mode):not(.embed-mode):not(#_eds):not(#_eds2) .osh-t.social .osh-k{font-size:0 !important}html body.os-on.eds:not(.report-mode):not(.embed-mode):not(#_eds):not(#_eds2) .osh-t.social .osh-k::after{content:"05";font-size:56px}
html body.os-on.eds:not(.report-mode):not(.embed-mode):not(#_eds):not(#_eds2) .osh-t.social .osh-th small{font-size:0 !important}html body.os-on.eds:not(.report-mode):not(.embed-mode):not(#_eds):not(#_eds2) .osh-t.social .osh-th small::after{content:"SOCIAL";font-size:11px}
.osh-t.social{background:linear-gradient(135deg,#FFF8FB,#FBEEF3)}
.osh-socnets{display:flex;gap:8px;margin:16px 0 4px}
.osh-socnets .os-chi{box-shadow:0 0 0 3px #fff,0 6px 14px -8px rgba(0,0,0,.35);border-radius:50%}
.osh-soc .osh-foot{display:flex;gap:12px;flex-wrap:wrap;margin-top:12px;font:600 12.5px var(--ui,Inter,sans-serif);color:#6b7680}
body.os-sec-social{--pillar:#9C2F5E;--pillar-2:#C2477B;--pillar-wash:#FBEEF3}
html body.os-on:not(.report-mode):not(.embed-mode).os-sec-social{--c-accent:#B03C6E;--c-accent-hi:#C2477B;--c-accent-deep:#7E2450;--c-accent-wash:#FBEEF3;--c-accent-ring:rgba(176,60,110,.18);--brand:#B03C6E;--brand-hi:#C2477B;--brand-deep:#7E2450;--brand-wash:#FBEEF3}
html body.os-on.eds:not(.report-mode):not(.embed-mode):not(#_eds):not(#_eds2).os-sec-social{--acc:#c2477b;--acc-6:#a8365f;--acc-1:#fbeef3;--acc-ring:rgba(194,71,123,.18);--glow:#f59ac0;--motif:repeating-linear-gradient(115deg,transparent 0 46px,rgba(245,154,192,.10) 46px 48px)}
.eu-portal.eu-social{--glow:#f59ac0}
#adsStage .os-soc-act{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:-2px 0 10px}
#adsStage .os-soc-paid{font:600 11.5px var(--ui,Inter,sans-serif);color:#a8365f;background:#fbeef3;border-radius:999px;padding:3px 9px}.eu-chip.eu-social{--c:#f59ac0}
.os-icpair .os-chi + .os-chi{margin-left:-8px}
/* network filter, the Create bar, clients waiting for a first read */
#adsStage .os-nets{display:flex;flex-wrap:wrap;gap:6px;margin:22px 0 0}
#adsStage .os-nets button{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 12px;border:1px solid #E3E6EA;border-radius:999px;background:#fff;font:600 13px var(--ui,Inter,sans-serif);color:#3b4650;cursor:pointer}
#adsStage .os-nets button i{font-style:normal;font-size:11.5px;color:#8a949c;background:#F3F5F7;border-radius:999px;padding:1px 7px}
#adsStage .os-nets button.on{background:#1E2A32;border-color:#1E2A32;color:#fff}#adsStage .os-nets button.on i{background:rgba(255,255,255,.16);color:#fff}
#adsStage .os-create{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:18px 0 0;padding:14px 16px;border-radius:16px;background:linear-gradient(135deg,#FFF7F0,#FFFFFF);border:1px solid #F3E2D3}
body.os-sec-social #adsStage .os-create{background:linear-gradient(135deg,#FFF5F9,#fff);border-color:#F2D9E4}
#adsStage .os-create b{display:block;font:700 14.5px var(--display,Inter,sans-serif);color:#1E2A32}
#adsStage .os-create small{display:block;font:500 12.5px var(--ui,Inter,sans-serif);color:#6b7680;margin-top:2px}
#adsStage .os-create .os-btn svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#adsStage .os-waitl{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}
#adsStage .os-waitl button{display:grid;grid-template-columns:36px 1fr;grid-template-rows:auto auto;column-gap:10px;align-items:center;text-align:left;padding:12px;border:1px dashed #E0C3D0;border-radius:14px;background:#fff;cursor:pointer}
#adsStage .os-waitl button .os-logo,#adsStage .os-waitl button img{grid-row:span 2;width:36px;height:36px}
#adsStage .os-waitl b{font:700 13.5px var(--ui,Inter,sans-serif);color:#1E2A32}#adsStage .os-waitl small{font:500 12px var(--ui,Inter,sans-serif);color:#8a949c}
.eds-mh{font:700 12px var(--ui,Inter,sans-serif);letter-spacing:.1em;text-transform:uppercase;color:#8a949c;margin:20px 0 4px}
.eds-adnet{padding:8px 0;border-top:1px solid #EEF0F2}.eds-adf[hidden]{display:none}

/* Google Ads and Social: hover and press feedback on the bars and cards */
#adsStage .os-nets button{transition:background .2s,border-color .2s,color .2s,transform .18s cubic-bezier(.2,.8,.2,1)}
#adsStage .os-nets button:hover:not(.on){border-color:#c9d1d7;transform:translateY(-1px)}#adsStage .os-nets button:active{transform:scale(.96)}
#adsStage .os-create{position:relative;overflow:hidden;transition:box-shadow .3s,transform .3s cubic-bezier(.2,.8,.2,1)}
#adsStage .os-create::after{content:"";position:absolute;inset:0;background:linear-gradient(110deg,transparent 30%,rgba(255,255,255,.7) 50%,transparent 70%);transform:translateX(-100%);transition:transform .9s cubic-bezier(.2,.8,.2,1);pointer-events:none}
#adsStage .os-create:hover::after{transform:translateX(100%)}
#adsStage .os-create:hover{box-shadow:0 18px 36px -30px rgba(232,119,34,.8)}
html body:not(#_p1):not(#_p2):not(#_p3) #adsStage .os-create .os-btn[data-create]{background:#E87722 !important;border-color:#E87722 !important;color:#fff !important}
html body:not(#_p1):not(#_p2):not(#_p3) #adsStage .os-create .os-btn[data-create]:hover{background:#d96a15 !important}
#adsStage .os-create [data-create]{transition:transform .18s cubic-bezier(.2,.8,.2,1),box-shadow .2s}
#adsStage .os-create [data-create]:hover{transform:translateY(-1px);box-shadow:0 10px 22px -12px rgba(232,119,34,.9)}
#adsStage .os-create [data-create]:active{transform:scale(.96)}
#adsStage .os-waitl button{transition:transform .3s cubic-bezier(.2,.8,.2,1),box-shadow .3s,border-color .3s}
#adsStage .os-waitl button:hover{transform:translateY(-2px);border-color:#C2477B;box-shadow:0 16px 30px -24px rgba(194,71,123,.7)}
#adsStage .os-acct,#adsStage .os-soc{transition:transform .3s cubic-bezier(.2,.8,.2,1),box-shadow .3s,border-color .3s}
#adsStage .os-acct:active,#adsStage .os-soc:active{transform:scale(.99)}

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
['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(k => window.addEventListener(k, () => { touched = true; }, {capture: true, once: true, passive: true}));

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
      let n = 0; const go = () => { if (touched) return; if (document.documentElement.scrollHeight >= w.y + innerHeight * 0.5 || n > 25){ window.scrollTo({top: w.y, behavior: 'auto'}); pin(w.y); return; } n++; setTimeout(go, 120); };
      setTimeout(go, 150);
    }
    return true;
  }catch(e){ console.warn('where', e); return false; }
}

/* While the page is still drawing (maps, charts, panels above the spot), keep the restored spot:
   the browser's scroll anchoring would otherwise push the view down each time something above grows.
   Stops as soon as you scroll, click or type, or once the spot is reached and the page has been still for a while (12 s at most;
   a page that is briefly too short to reach the spot keeps being held until it grows back). */
let pinOff = null;
function pin(y){
  if (pinOff) pinOff();
  /* only while you're still on the screen that was put back: moving to another screen lets go */
  const at = (() => { try{ const w = WHERE.read(); return [w.hub, w.sec, w.mod, w.seoTab, w.reportTab, w.reportHome, w.gbpGrid].join('|'); }catch(e){ return ''; } })();
  const moved = () => { try{ const w = WHERE.read(); return [w.hub, w.sec, w.mod, w.seoTab, w.reportTab, w.reportHome, w.gbpGrid].join('|') !== at; }catch(e){ return false; } };
  const root = document.documentElement, prev = root.style.overflowAnchor; root.style.overflowAnchor = 'none';
  let still = 0, lastH = root.scrollHeight, iv = 0, ro = null;
  const fix = () => { if (touched || moved()) return stop(); if (Math.abs((window.scrollY || 0) - y) > 4 && root.scrollHeight >= y + innerHeight * 0.5) window.scrollTo({top: y, behavior: 'auto'}); };
  const stop = () => { clearInterval(iv); if (ro) ro.disconnect(); root.style.overflowAnchor = prev; pinOff = null; };
  try{ ro = new ResizeObserver(fix); ro.observe(document.body); }catch(e){}
  const t0 = Date.now();
  iv = setInterval(() => { const h = root.scrollHeight; still = h === lastH ? still + 1 : 0; lastH = h; fix(); if (touched || moved() || (still >= 12 && Math.abs((window.scrollY || 0) - y) <= 4) || Date.now() - t0 > 12000) stop(); }, 150);
  pinOff = stop;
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
      else if (W0.y > 0 && Math.abs((window.scrollY || 0) - W0.y) > 40 && document.documentElement.scrollHeight >= W0.y + innerHeight * 0.5){ window.scrollTo({top: W0.y, behavior: 'auto'}); pin(W0.y); }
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
