/* ==========================================================================
   EDGE AA: the Reporting section's report editor, set up the way
   AgencyAnalytics' report editor is.

     Top bar      report name · client · Design | Shares · Schedule · Share · close
     Tool bar     Live data · undo / redo · Page Setup · date range · Preview · Auto saved
     Pages        the report's pages (cover and every page title), drag to reorder, + Add
     Canvas       the report on a sheet: logo and client/month at the top, each page title
                  centred with a rule under it, a + on every edge to insert a widget there
     Library      search, Metrics / KPIs / Tables, connected sources, a preview pane with
                  the description, data assets and visualizations (also used for "+ Add
                  widget" on the Team report)

   Nothing about the saved report changes: the same widgets (reports.js), the same layout
   (a page is a page-title widget and what follows it), the same share link.
   Paid ads and social widgets read the Google Ads section's data (edge-os.js channels).
   ========================================================================== */
(function () {
'use strict';
if (typeof state === 'undefined' || !document.getElementById('appShell')) return;
const RA = () => window.EdgeReportsApp;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const RM = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const FX = () => window.EDGE_FX || {toast(){}, done(){}, flash(){}};
const SVG = p => '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
const I = {
  back: SVG('<path d="M15 18l-6-6 6-6"/>'), x: SVG('<path d="M6 6l12 12M18 6 6 18"/>'), plus: SVG('<path d="M12 5v14M5 12h14"/>'),
  undo: SVG('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'), redo: SVG('<path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>'),
  grid: SVG('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'),
  cal: SVG('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'), play: SVG('<path d="M7 5v14l11-7z"/>'),
  cloud: SVG('<path d="M7 18a4 4 0 0 1-.6-7.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1 0 9H7z"/><path d="m9.5 13.5 2 2 3.5-3.5"/>'),
  share: SVG('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>'),
  sched: SVG('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M12 14v3l2 1"/>'),
  drag: '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>',
  dots: SVG('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'),
  search: SVG('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  metrics: SVG('<path d="M4 20V4M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-3"/>'), text: '<b style="font:600 15px Georgia,serif;letter-spacing:-.02em">Aa</b>',
  image: SVG('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/>'),
  eye: SVG('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  pencil: SVG('<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/><path d="m15 5 4 4"/>'), check: SVG('<path d="m5 12 5 5L20 7"/>'), chev: SVG('<path d="m9 6 6 6-6 6"/>'),
  minus: SVG('<path d="M5 12h14"/>'), expand: SVG('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'), copy: SVG('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>')
};
const VIZ = {
  stat: '<b style="font:600 14px Inter,sans-serif">#</b>', column: SVG('<path d="M4 20h16"/><path d="M7 17v-6M11 17V7M15 17v-8M19 17v-4"/>'), line: SVG('<path d="M3 17l5-5 4 3 8-8"/>'),
  spark: SVG('<path d="M3 14c3 0 3-6 6-6s3 8 6 8 3-6 6-6"/>'), pie: SVG('<circle cx="12" cy="12" r="8"/><path d="M12 4v8l6 5"/>'), donut: SVG('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>'),
  map: SVG('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'), area: SVG('<path d="M3 18 8 11l4 3 8-7v11z"/>'),
  bar: SVG('<path d="M4 6h10M4 12h16M4 18h7"/>'), table: SVG('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 10v10"/>')
};

/* ---------- where each widget's data comes from (the library's "sources") ---------- */
const SOURCES = [
  {k: 'ga4', l: 'Google Analytics', logo: 'ga4', groups: ['traffic', 'conv', 'ai', 'overview'], assets: ['Conversions', 'Events', 'Pages', 'Traffic']},
  {k: 'gsc', l: 'Google Search Console', logo: 'gsc', groups: ['gsc', 'gai'], assets: ['Queries', 'Pages', 'Devices', 'AI impressions']},
  {k: 'kw', l: 'Rank Tracker', logo: 'google', groups: ['kw', 'rank'], assets: ['Keywords', 'Positions', 'Movers']},
  {k: 'gbp', l: 'Google Business Profile', logo: 'gbp', groups: ['gbp'], assets: ['Map grids', 'Calls', 'Directions']},
  {k: 'gads', l: 'Google Ads', logo: 'gads', re: /^(gads_|google_ads__)/, chan: 'google_ads', assets: ['Campaigns', 'Clicks', 'Conversions', 'Cost']},
  {k: 'meta', l: 'Meta Ads (Facebook & Instagram)', logo: 'facebook', re: /^(meta_|meta_ads__)/, chan: 'meta_ads', assets: ['Campaigns', 'Reach', 'Results', 'Amount spent']},
  {k: 'facebook', l: 'Facebook', logo: 'facebook', re: /^facebook__/, chan: 'facebook', assets: ['Followers', 'Reach', 'Engagement', 'Posts']},
  {k: 'instagram', l: 'Instagram', logo: 'instagram', re: /^instagram__/, chan: 'instagram', assets: ['Followers', 'Reach', 'Profile visits', 'Posts']},
  {k: 'linkedin', l: 'LinkedIn', logo: 'linkedin', re: /^linkedin__/, chan: 'linkedin', assets: ['Followers', 'Impressions', 'Clicks', 'Posts']},
  {k: 'youtube', l: 'YouTube', logo: 'youtube', re: /^youtube__/, chan: 'youtube', assets: ['Subscribers', 'Views', 'Watch time', 'Videos']},
  {k: 'x', l: 'X', logo: 'x', re: /^x__/, chan: 'x', assets: ['Followers', 'Impressions', 'Engagement', 'Posts']},
  {k: 'ytads', l: 'YouTube Ads', logo: 'youtube', re: /^youtube_ads__/, chan: 'youtube_ads', assets: ['Campaigns', 'Views', 'Results', 'Amount spent']},
  {k: 'liads', l: 'LinkedIn Ads', logo: 'linkedin', re: /^linkedin_ads__/, chan: 'linkedin_ads', assets: ['Campaigns', 'Reach', 'Results', 'Amount spent']},
  {k: 'xads', l: 'X Ads', logo: 'x', re: /^x_ads__/, chan: 'x_ads', assets: ['Campaigns', 'Reach', 'Results', 'Amount spent']},
  {k: 'social', l: 'Social Media (all networks)', logo: 'instagram', re: /^social_/, chan: ['facebook', 'instagram', 'youtube', 'linkedin', 'x'], assets: ['Followers', 'Reach', 'Engagement', 'Posts']},
  {k: 'forms', l: 'Website forms & Easyleads', logo: '', re: /^(forms|el_|easyleads|people)/, assets: ['Submissions', 'Sources', 'Locations']},
  {k: 'lh', l: 'Lighthouse (PageSpeed)', logo: 'google', groups: ['lh'], assets: ['Scores', 'Core Web Vitals', 'Opportunities']},
  {k: 'aiv', l: 'AI Visibility', logo: 'ChatGPT', groups: ['llm', 'bing'], assets: ['Prompts', 'Mentions', 'Citations']},
  {k: 'insight', l: 'Insights & goals', logo: '', groups: ['insight'], assets: ['Goals', 'Summary']}
];
const TEXT_TYPES = ['section', 'text', 'cover', 'insight_summary'];
const MEDIA_TYPES = ['embed', 'image', 'video'];
const sourceOf = k => { const W = RA().W, g = (W[k] || {}).g; return SOURCES.find(s => s.re && s.re.test(k)) || SOURCES.find(s => (s.groups || []).indexOf(g) > -1) || null; };
const kindOf = k => /kpis?$|_kpi$|headline|glance|at_a_glance|^gads_kpis|^meta_kpis/.test(k) ? 'kpis' : /table|campaigns|queries|pages$|posts|latest|inbox|history|catalog|list|movers|gaps|competitors/.test(k) ? 'tables' : 'metrics';
const vizOf = k => kindOf(k) === 'kpis' ? 'stat' : kindOf(k) === 'tables' ? 'table' : /trend|growth|visits|monthly|over|_line|history/.test(k) ? 'line' : /by_|channels|devices|assistants|dist|share|donut/.test(k) ? 'donut' : /grid|map|location/.test(k) ? 'map' : /bars|forms$|_rate/.test(k) ? 'column' : 'stat';
const VIZ_ALL = ['stat', 'column', 'line', 'spark', 'pie', 'donut', 'map', 'area', 'bar', 'table'];
const chanOf = c => { try{ return window.EDGE_OS && EDGE_OS.channels ? EDGE_OS.channels.forClient(c) : {}; }catch(e){ return {}; } };
const connected = (s, c) => { if (!s || !s.chan) return true; const ch = chanOf(c); return [].concat(s.chan).some(x => ch[x]); };
const srcLogo = (s, sz) => s && s.logo ? RA().logo(s.logo, sz || 14) : '<span class="aab-srcdot"></span>';

/* ======================================================================
   WIDGET LIBRARY (AgencyAnalytics' insert popover)
   opts: {items, mode, client, anchor (element to sit next to), onPick(type)}
   ====================================================================== */
let pickerEl = null;
function closePicker(){ if (pickerEl){ pickerEl.remove(); pickerEl = null; document.removeEventListener('mousedown', awayPicker, true); } }
function awayPicker(e){ if (pickerEl && !pickerEl.contains(e.target)) closePicker(); }
function openPicker(opts){
  closePicker();
  const W = RA().W, c = opts.client;
  const all = Object.keys(W).filter(k => !W[k].hidden && !(opts.mode !== 'team' && W[k].internal));
  let rail = 'metrics', tab = 'metrics', src = '', q = '', hover = '';
  const el = document.createElement('div'); el.className = 'aab-pick'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Add a widget');
  el.innerHTML = '<div class="aab-pick-s">' + I.search + '<input type="search" placeholder="Search, or type / to filter" aria-label="Search widgets"><button type="button" class="aab-ib" data-x aria-label="Close">' + I.x + '</button></div>' +
    '<div class="aab-pick-b"><div class="aab-pick-r"><button type="button" data-rail="metrics" title="Data" class="on">' + I.metrics + '</button><button type="button" data-rail="text" title="Text">' + I.text + '</button><button type="button" data-rail="media" title="Images and embeds">' + I.image + '</button><span style="flex:1"></span><button type="button" data-tpl title="Templates">' + I.plus + '</button></div>' +
    '<div class="aab-pick-l"><div data-head></div><div class="aab-pick-list" data-list></div></div><div class="aab-pick-p" data-prev></div></div>';
  document.body.appendChild(el); pickerEl = el;
  const listFor = () => {
    let ks = rail === 'text' ? all.filter(k => TEXT_TYPES.indexOf(k) > -1 || (W[k].g === 'content' && MEDIA_TYPES.indexOf(k) < 0 && TEXT_TYPES.indexOf(k) < 0 && !/embed|image|video/.test(k)))
      : rail === 'media' ? all.filter(k => MEDIA_TYPES.indexOf(k) > -1 || /embed|image|video/.test(k))
      : all.filter(k => W[k].g !== 'content' && TEXT_TYPES.indexOf(k) < 0);
    if (rail === 'metrics'){
      if (!q) ks = ks.filter(k => kindOf(k) === tab);
      if (src === 'custom') ks = [];
      else if (src) ks = ks.filter(k => (sourceOf(k) || {}).k === src);
    }
    if (q) ks = ks.filter(k => (W[k].t + ' ' + (W[k].d || '') + ' ' + ((sourceOf(k) || {}).l || '')).toLowerCase().indexOf(q) > -1);
    return ks.sort((a, b) => String(W[a].t).localeCompare(String(W[b].t)));
  };
  const head = () => {
    const h = el.querySelector('[data-head]');
    if (rail !== 'metrics'){ h.innerHTML = '<div class="aab-pick-h2">' + (rail === 'text' ? 'Text' : 'Images and embeds') + '</div>'; return; }
    const conn = SOURCES.filter(s => connected(s, c)), not = SOURCES.filter(s => !connected(s, c));
    h.innerHTML = '<div class="aab-sel"><select data-src aria-label="Source"><option value="">Connected sources</option><option value="custom">Custom</option>' +
      '<optgroup label="Connected">' + conn.map(s => '<option value="' + s.k + '"' + (src === s.k ? ' selected' : '') + '>' + esc(s.l) + '</option>').join('') + '</optgroup>' +
      (not.length ? '<optgroup label="Not connected">' + not.map(s => '<option value="' + s.k + '"' + (src === s.k ? ' selected' : '') + '>' + esc(s.l) + '</option>').join('') + '</optgroup>' : '') + '</select></div>' +
      '<div class="aab-tabs3">' + [['metrics', 'Metrics'], ['kpis', 'KPIs'], ['tables', 'Tables']].map(t => '<button type="button" data-tab="' + t[0] + '"' + (tab === t[0] ? ' class="on"' : '') + '>' + t[1] + '</button>').join('') + '</div>';
    h.querySelector('[data-src]').addEventListener('change', e => { src = e.target.value; list(); });
    h.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; head(); list(); }));
  };
  const list = () => {
    const ks = listFor(), L = el.querySelector('[data-list]');
    L.innerHTML = ks.length ? ks.map(k => { const s = sourceOf(k), off = s && !connected(s, c);
      return '<button type="button" class="aab-pi' + (off ? ' off' : '') + '" data-k="' + k + '">' + (rail === 'metrics' ? srcLogo(s, 14) : '<span class="aab-vz">' + VIZ[vizOf(k)] + '</span>') + '<span>' + esc(W[k].t) + '</span></button>'; }).join('')
      : '<div class="aab-pick-none">' + (src === 'custom' ? 'Custom metrics aren’t set up yet.' : 'Nothing matches.') + '</div>';
    L.querySelectorAll('[data-k]').forEach(b => {
      b.addEventListener('mouseenter', () => { hover = b.dataset.k; prev(); });
      b.addEventListener('focus', () => { hover = b.dataset.k; prev(); });
      b.addEventListener('click', () => pick(b.dataset.k, b));
    });
    if (!hover || ks.indexOf(hover) < 0){ hover = ''; prev(); }
  };
  const prev = () => {
    const P = el.querySelector('[data-prev]');
    if (!hover){ P.innerHTML = '<div class="aab-pick-hint">' + I.eye + '<span>Hover an item to preview it</span></div>'; return; }
    const d = W[hover], s = sourceOf(hover), off = s && !connected(s, c), vz = vizOf(hover);
    P.innerHTML = '<div class="aab-pp-h">' + (s ? srcLogo(s, 22) : '<span class="aab-vz">' + VIZ[vz] + '</span>') + '<div><b>' + esc(s ? s.l : 'Text and media') + '</b><small>' + esc(d.t) + '</small></div></div>' +
      '<div class="aab-pp-l">Description</div><p>' + esc(d.d || '') + '</p>' +
      (s ? '<div class="aab-pp-l">Data assets <span title="The kinds of data this source provides">ⓘ</span></div><div class="aab-chips">' + s.assets.map(a => '<span>' + esc(a) + '</span>').join('') + '</div>' : '') +
      '<div class="aab-pp-l">Visualizations</div><div class="aab-viz">' + VIZ_ALL.map(v => '<span class="' + (v === vz ? 'on' : '') + '" title="' + v + '">' + VIZ[v] + '</span>').join('') + '</div>' +
      (off ? '<div class="aab-pp-off">Not connected for this client yet. It fills in once the account is linked in Google Ads (Paid Social / Social).</div>' : '');
  };
  const pick = (k, b) => { closePicker(); opts.onPick(k, b); };
  el.querySelectorAll('[data-rail]').forEach(b => b.addEventListener('click', () => { rail = b.dataset.rail; el.querySelectorAll('[data-rail]').forEach(x => x.classList.toggle('on', x === b)); head(); list(); }));
  el.querySelector('[data-x]').addEventListener('click', closePicker);
  el.querySelector('[data-tpl]').addEventListener('click', () => { closePicker(); if (opts.onTemplates) opts.onTemplates(); });
  const inp = el.querySelector('input');
  inp.addEventListener('input', () => { q = inp.value.trim().toLowerCase().replace(/^\//, ''); list(); });
  el.addEventListener('keydown', e => { if (e.key === 'Escape'){ e.stopPropagation(); closePicker(); } });
  head(); list();
  /* Sit next to whatever opened it, inside the window. */
  const r = opts.anchor && opts.anchor.getBoundingClientRect ? opts.anchor.getBoundingClientRect() : {left: innerWidth / 2 - 280, top: 120, bottom: 120, right: innerWidth / 2};
  const w = Math.min(580, innerWidth - 24), h = 420;
  let left = Math.max(12, Math.min(innerWidth - w - 12, r.left - w / 2 + (r.right - r.left) / 2));
  let top = r.bottom + 8; if (top + h > innerHeight - 12) top = Math.max(12, r.top - h - 8);
  el.style.left = left + 'px'; el.style.top = top + 'px'; el.style.width = w + 'px';
  setTimeout(() => { try{ inp.focus({preventScroll: true}); }catch(e){} document.addEventListener('mousedown', awayPicker, true); }, 30);
}
/* reports.js calls this for "+ Add widget" on any report (openCatalog). */
window.EDGE_widgetPicker = {
  open(o, done){
    const btn = document.activeElement && document.activeElement.closest ? document.activeElement.closest('button') : null;
    openPicker({items: o.items, mode: o.mode, client: currentClient(), anchor: btn, onPick: k => {
      const A = RA(); o.items.push(A.newItem(k)); if (o.onItems) o.onItems(o.items); if (done) done();
      FX().toast('Added: ' + A.W[k].t, 'add');
    }});
  },
  close: closePicker
};
const currentClient = () => (state.seoClients || []).find(c => c.id === state.activeSeoClientId) || null;

/* ======================================================================
   THE EDITOR
   ====================================================================== */
const PAGE_TPL = [
  ['Blank page', []],
  ['Website Traffic', [['aa_users', 's', 4], ['aa_source_donut', 'l', 8], ['aa_users_line', 'l', 8], ['aa_source_bars', 's', 4]]],
  ['Website Events', [['aa_events', 's', 4], ['aa_events_donut', 'l', 8], ['aa_events_line', 'xl', 12]]],
  ['SEO Score', [['kw_public', 'xl']]],
  ['AI Traffic', [['aivr_kpi-visits', 's', 4], ['aivr_kpi-conv', 's', 4], ['aivr_kpi-gimpr', 's', 4], ['aivr_conv-types', 'xl'], ['aivr_visits-3m', 'xl'], ['aivr_pages', 'xl']]],
  ['Google Business Profile', [['gbp_glance', 'xl'], ['gbp_grids', 'xl']]],
  ['Search Console', [['gsc_kpis', 'xl'], ['gsc_queries', 'l', 6], ['gsc_pages', 'l', 6]]],
  ['Website Speed (Lighthouse)', [['lh_scores', 'xl', 12], ['lh_vitals', 'xl', 12], ['lh_audits', 'xl', 12]]]
];
/* Paid and social pages come from the report's own channel pages (Google Ads, Meta Ads, Facebook, Instagram, LinkedIn). */
(() => { const add = () => { const RA = window.EdgeReportsApp; if (!RA || !RA.CH_PAGES){ setTimeout(add, 400); return; } const P = RA.CH_PAGES();
  Object.keys(P).forEach(src => { if (PAGE_TPL.some(t => t[0] === P[src][0])) return; PAGE_TPL.push([P[src][0], P[src][1].map(([t, c]) => [t, c === 12 ? 'xl' : c >= 8 ? 'l' : 's', c])]); }); }; add(); })();
const ED = {v: null, c: null, ctx: null, R: null, undo: [], redo: [], tab: 'design', preview: false, zoom: 1, saving: 0, lastSaved: 0};

const D = () => ED.mode === 'team' ? ED.R.team : ED.R.client;
const periodsOf = () => { const A = RA(); return ED.mode === 'team' ? A.PERIODS.map(p => String(p[0])).filter(p => A.validPeriod(p)) : A.clientPeriods(ED.R); };
const TEAM = () => ED.mode === 'team';
function draw(v, c, ctx, R, mode){
  const A = RA(); if (!A) return;
  mode = mode || 'client';
  const same = ED.c && ED.c.id === c.id && ED.mode === mode;
  Object.assign(ED, {v, c, ctx, R, mode});
  if (TEAM()) ED.tab = 'design';
  if (!same){ ED.undo = []; ED.redo = []; ED.preview = false; ED.tab = 'design'; }
  document.body.classList.add('aab-on');
  const L = A.logosFor(c, D()), periods = periodsOf();
  const per = periods.indexOf(String(D().period)) > -1 ? String(D().period) : (TEAM() && periods.indexOf('30') > -1 ? '30' : periods[0]);
  const plabel = k => (A.PERIODS.find(p => p[0] === String(k)) || [0, k])[1];
  const title = TEAM() ? c.name + ' — Team report' : (D().title || (c.name + ' — Report'));
  v.innerHTML = '<div class="aab' + (ED.preview ? ' preview' : '') + (TEAM() ? ' team' : ' client') + '">' +
    '<div class="aab-top"><div class="aab-tl"><span class="aab-name" contenteditable="true" spellcheck="false" data-title title="Rename the report">' + esc(title) + '</span>' +
      '<span class="aab-client">' + (L.clientLogo ? '<img alt="" src="' + esc(L.clientLogo) + '" onerror="this.remove()">' : '') + esc(c.name) + '<em' + (TEAM() ? ' class="team"' : '') + '>' + (TEAM() ? 'Team · internal' : 'Client') + '</em></span></div>' +
      (TEAM() ? '<div class="aab-tc"><button type="button" class="on">Design</button></div>' : '<div class="aab-tc"><button type="button" data-tab="design" class="' + (ED.tab === 'design' ? 'on' : '') + '">Design</button><button type="button" data-tab="shares" class="' + (ED.tab === 'shares' ? 'on' : '') + '">Shares</button></div>') +
      '<div class="aab-tr">' + (TEAM() ? '<button type="button" class="aab-b" data-reset>Reset layout</button><button type="button" class="aab-b dark" data-tlink>' + I.share + 'Copy team link</button>' : '<button type="button" class="aab-b" data-sched>' + I.sched + 'Schedule</button><button type="button" class="aab-b dark" data-share>' + I.share + 'Share</button>') + '</div></div>' +
    '<div class="aab-bar"><span class="aab-live"><i></i>Live data</span><button type="button" class="aab-ib" data-undo title="Undo (Ctrl+Z)"' + (ED.undo.length ? '' : ' disabled') + '>' + I.undo + '</button><button type="button" class="aab-ib" data-redo title="Redo"' + (ED.redo.length ? '' : ' disabled') + '>' + I.redo + '</button>' +
      '<span style="flex:1"></span><button type="button" class="aab-b ghost" data-setup>' + I.grid + 'Page Setup</button><button type="button" class="aab-b ghost" data-tpls>' + I.copy + 'Templates</button>' +
      '<div class="aab-dd"><button type="button" class="aab-b ghost" data-per>' + I.cal + esc(plabel(per)) + ' <span class="car">▾</span></button></div>' +
      (ED.preview ? '<button type="button" class="aab-b dark aab-editb" data-prev>' + I.pencil + 'Edit</button>' : '<button type="button" class="aab-b ghost" data-prev>' + I.play + 'Preview</button><button type="button" class="aab-b dark aab-saveb" data-save title="Save the report and see it as the client will">' + I.check + 'Save</button>') + '<span class="aab-saved" data-saved>' + I.cloud + 'Auto saved</span>' + (ED.preview ? '' : '<button type="button" class="aab-b ghost aab-libt' + (libOpen() ? ' on' : '') + '" data-libt title="Show or hide the widget panel">' + I.metrics + 'Widgets</button>') + '</div>' +
    '<div class="aab-body' + (!ED.preview && libOpen() ? ' has-lib' : '') + '" data-design' + (ED.tab === 'design' ? '' : ' hidden') + '><aside class="aab-pages"><div class="aab-ph"><b>Pages</b><button type="button" class="aab-b small" data-addpage>' + I.plus + 'Add</button></div><div class="aab-pl" data-pages></div></aside>' +
      '<div class="aab-canvas" data-canvas><div class="aab-panel" data-panel></div><div class="aab-sheet" data-sheet style="--z:' + ED.zoom + '"><div class="aab-shead">' + (L.agencyLogo ? '<img alt="EDGE" src="' + esc(L.agencyLogo) + '" onerror="this.remove()">' : '<b>EDGE</b>') +
        '<div><div>' + esc(c.name) + '</div><div data-month></div></div></div><div data-board></div></div></div>' +
      (ED.preview ? '' : '<aside class="aab-lib" data-lib' + (libOpen() ? '' : ' hidden') + '></aside>') + '</div>' +
    (ED.preview && ED.tab === 'design' ? '<button type="button" class="aab-fab" data-fab title="Edit this report">' + I.pencil + '<span>Edit report</span></button>' : '') +
    '<div class="aab-shares" data-shares' + (ED.tab === 'shares' ? '' : ' hidden') + '></div>' +
    '<div class="aab-zoom"><button type="button" class="aab-ib" data-z="-">' + I.minus + '</button><span data-zl>' + Math.round(ED.zoom * 100) + '%</span><button type="button" class="aab-ib" data-z="+">' + I.plus + '</button><button type="button" class="aab-ib" data-z="fit" title="Fit">' + I.expand + '</button></div>' +
  '</div>';
  v.querySelector('[data-month]').textContent = monthLabel(A.rangeOf(per));
  board(per);
  wire(per, periods, plabel);
  if (ED.tab === 'shares') shares();
}
const monthLabel = R => { try{ const d = new Date(String(R.end).slice(0, 10) + 'T12:00:00'); return d.toLocaleDateString('en-CA', {month: 'long', year: 'numeric'}); }catch(e){ return ''; } };

function persistDoc(A){ if (TEAM()) A.persistTeam(ED.c); else A.persistClient(ED.c); }
function snapshot(){ return JSON.stringify(D().items); }
function remember(){ ED.undo.push(ED._last || snapshot()); if (ED.undo.length > 60) ED.undo.shift(); ED.redo = []; }
function saved(){
  const A = RA(); persistDoc(A);
  const s = ED.v && ED.v.querySelector('[data-saved]');
  if (s){ s.classList.add('busy'); s.innerHTML = I.cloud + 'Saving…'; clearTimeout(ED._st); ED._st = setTimeout(() => { if (s.isConnected){ s.classList.remove('busy'); s.innerHTML = I.cloud + 'Auto saved'; } }, 700); }
  const u = ED.v && ED.v.querySelector('[data-undo]'), r = ED.v && ED.v.querySelector('[data-redo]');
  if (u) u.disabled = !ED.undo.length; if (r) r.disabled = !ED.redo.length;
}

function board(per){
  const A = RA(), host = ED.v.querySelector('[data-board]'), R = ED.R, c = ED.c;
  const L = A.logosFor(c, D());
  ED._last = snapshot();
  const team = TEAM();
  A.renderBoard(host, Object.assign({mode: ED.mode, aa: true, bare: true, title: D().title, items: D().items, period: per, ctx: ED.ctx,
    editable: !ED.preview, startEditing: !ED.preview, periods: periodsOf(), showDates: false, brand: D().brand, clientName: c.name,
    pushed: team ? new Set(R.client.items.map(x => x.from).filter(Boolean)) : undefined,
    onPush: team && A.pushToClient ? it => A.pushToClient(c, it) : undefined,
    onShareWidget: team && A.shareWidget ? it => A.shareWidget(c, it, per) : undefined,
    emptyHtml: '<h3>Start your ' + (team ? 'team ' : '') + 'report</h3><div>Add a page from the left, use the ' + (team ? 'standard team layout' : 'monthly template') + ', or insert a single widget.</div><div style="margin-top:14px;display:flex;gap:8px;justify-content:center"><button class="aiv-btn go" type="button" data-aab-tpl>' + (team ? 'Use the standard layout' : 'Use the monthly template') + '</button><button class="aiv-btn" type="button" data-aab-ins>+ Add a widget</button></div>',
    autoFit: true, onAutoFit: () => { ED.fitOnce = false; persistDoc(A); ED._last = snapshot(); },
    onDeleted: t => FX().toast(t + ' removed', 'del', {label: 'Undo', key: 'Ctrl+Z', fn: () => undo(-1)}),
    onItems: () => { remember(); ED._last = snapshot(); saved(); pages(); },
    onPeriod: () => {}}, L));
  const t = host.querySelector('[data-aab-tpl]'); if (t) t.addEventListener('click', e => { remember(); if (TEAM()){ R.team.items = A.teamDefault(); delete R.team.free; persistDoc(A); redrawBoard(); FX().done(e.target, 'Standard team layout added'); } else if (window.EDGE_OS && EDGE_OS.reporting) { ED.fitOnce = true; EDGE_OS.reporting.buildTemplate(c, true); draw(ED.v, c, ED.ctx, A.reportsOf(c), 'client'); } });
  const ins = host.querySelector('[data-aab-ins]'); if (ins) ins.addEventListener('click', e => insertAt(null, e.currentTarget));
  pages();
  handles();
  Lib.mount();
}

/* Pages: the cover and every page title, in the order they appear. */
function pageList(){
  const items = D().items.filter(it => it && it.y != null).slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const out = []; let cur = null;
  items.forEach(it => {
    if (it.type === 'section' || it.type === 'cover'){
      cur = {anchor: it, label: it.type === 'cover' ? 'Cover Page' : ((it.cfg || {}).heading || (it.cfg || {}).title || 'Untitled page'), items: [it]};
      out.push(cur);
    } else {
      if (!cur){ cur = {anchor: null, label: 'Page 1', items: []}; out.push(cur); }
      cur.items.push(it);
    }
  });
  out.forEach(p => { p.top = Math.min.apply(null, p.items.map(i => i.y)); p.bottom = Math.max.apply(null, p.items.map(i => i.y + i.h)); });
  return out;
}
function pages(){
  const host = ED.v && ED.v.querySelector('[data-pages]'); if (!host) return;
  const P = pageList();
  host.innerHTML = P.length ? P.map((p, i) => '<div class="aab-pg" draggable="true" data-i="' + i + '"><span class="aab-grip">' + I.drag + '</span><button type="button" class="aab-pgn" data-go="' + i + '">' + esc(p.label) + '</button>' +
    (p.anchor ? '<button type="button" class="aab-ib tiny" data-pm="' + i + '" title="Page options">' + I.dots + '</button>' : '') + '</div>').join('') : '<div class="aab-pg-none">No pages yet</div>';
  host.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
    const p = P[+b.dataset.go], el = p.anchor ? ED.v.querySelector('.rp-w[data-id="' + p.anchor.id + '"]') : ED.v.querySelector('[data-sheet]');
    host.querySelectorAll('.aab-pg').forEach(x => x.classList.toggle('on', x === b.parentNode));
    if (el){ el.scrollIntoView({behavior: RM() ? 'auto' : 'smooth', block: 'start'}); FX().flash(el); }
  }));
  host.querySelectorAll('[data-pm]').forEach(b => b.addEventListener('click', e => pageMenu(P[+b.dataset.pm], e.currentTarget)));
  /* Drag a page to move it and everything on it. */
  let from = -1;
  host.querySelectorAll('.aab-pg').forEach(row => {
    row.addEventListener('dragstart', e => { from = +row.dataset.i; row.classList.add('drag'); try{ e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(from)); }catch(err){} });
    row.addEventListener('dragend', () => row.classList.remove('drag'));
    row.addEventListener('dragover', e => { e.preventDefault(); row.classList.add('over'); });
    row.addEventListener('dragleave', () => row.classList.remove('over'));
    row.addEventListener('drop', e => { e.preventDefault(); row.classList.remove('over'); const to = +row.dataset.i; if (from < 0 || from === to) return; movePage(P, from, to); });
  });
}
function restack(P){
  const GAP = RA().GAP || 16; let y = 0;
  P.forEach(p => { const d = y - p.top; p.items.forEach(it => { it.y += d; }); y = p.bottom + d + GAP; });
}
function movePage(P, from, to){
  remember();
  const m = P.splice(from, 1)[0]; P.splice(to, 0, m);
  restack(P);
  D().items.sort((a, b) => a.y - b.y || a.x - b.x);
  saved(); redrawBoard();
  FX().toast('Moved “' + m.label + '”', 'ok');
}
function pageMenu(p, btn){
  closeMenus();
  const m = document.createElement('div'); m.className = 'aab-menu';
  m.innerHTML = '<button type="button" data-a="rename">Rename</button><button type="button" data-a="add">Add a widget to this page</button><button type="button" data-a="del" class="bad">Delete page</button>';
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(); m.style.left = r.left + 'px'; m.style.top = (r.bottom + 4) + 'px';
  m.addEventListener('click', e => {
    const a = (e.target.closest('[data-a]') || {}).dataset; if (!a) return; closeMenus();
    if (a.a === 'rename'){ const el = ED.v.querySelector('.rp-w[data-id="' + p.anchor.id + '"]'); const n = prompt('Page name', p.label); if (n == null || !n.trim()) return; remember(); p.anchor.cfg = Object.assign({}, p.anchor.cfg, p.anchor.type === 'cover' ? {heading: n.trim()} : {heading: n.trim()}); saved(); redrawBoard(); }
    if (a.a === 'add'){ const last = p.items.slice().sort((x, y) => (x.y + x.h) - (y.y + y.h)).pop(); insertAt(last, btn); }
    if (a.a === 'del'){
      if (!confirm('Delete the page “' + p.label + '” and the ' + (p.items.length - 1) + ' widget' + (p.items.length === 2 ? '' : 's') + ' on it? You can undo this.')) return;
      remember(); const gone = new Set(p.items.map(i => i.id));
      D().items = D().items.filter(i => !gone.has(i.id));
      restack(pageList()); saved(); redrawBoard(); FX().toast('Page deleted', 'del');
    }
  });
  setTimeout(() => document.addEventListener('mousedown', awayMenu, true), 0);
}
function closeMenus(){ document.querySelectorAll('.aab-menu').forEach(m => m.remove()); document.removeEventListener('mousedown', awayMenu, true); }
function awayMenu(e){ if (!e.target.closest('.aab-menu')) closeMenus(); }
function addPage(btn){
  closeMenus();
  const A = RA();
  const m = document.createElement('div'); m.className = 'aab-menu wide';
  m.innerHTML = '<div class="aab-menu-h">Add a page</div>' + PAGE_TPL.map((t, i) => { const ok = t[1].every(x => A.W[x[0]]); return ok ? '<button type="button" data-t="' + i + '">' + esc(t[0]) + (t[1].length ? '<small>' + t[1].length + ' widgets</small>' : '') + '</button>' : ''; }).join('');
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(); m.style.left = r.left + 'px'; m.style.top = (r.bottom + 4) + 'px';
  m.addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (!b) return; closeMenus();
    const t = PAGE_TPL[+b.dataset.t], name = t[0] === 'Blank page' ? (prompt('Page name', 'New page') || '').trim() : t[0];
    if (!name) return;
    remember();
    const items = D().items, GAP = A.GAP || 16;
    let y = items.length ? Math.max.apply(null, items.map(i => (i.y || 0) + (i.h || 0))) + GAP : 0;
    const sec = A.newItem('section', 'xl', {heading: name}); Object.assign(sec, {x: 0, y, cols: 12, h: 70, __new: 1}); items.push(sec); y += 70 + GAP;
    let cx = 0, rowH = 0;
    t[1].forEach(d => { const it = A.newItem(d[0], d[1]); const cols = d[2] || A.SIZE_COLS[d[1]] || 6, h = A.defH(it);
      if (cx + cols > 12){ y += rowH + GAP; cx = 0; rowH = 0; }
      Object.assign(it, {x: cx, y, cols, h, __new: 1}); items.push(it); cx += cols; rowH = Math.max(rowH, h); });
    saved(); redrawBoard();
    setTimeout(() => { const el = ED.v.querySelector('.rp-w[data-id="' + sec.id + '"]'); if (el){ el.scrollIntoView({behavior: RM() ? 'auto' : 'smooth', block: 'start'}); FX().done(el, 'Page added: ' + name); } }, 120);
  });
  setTimeout(() => document.addEventListener('mousedown', awayMenu, true), 0);
}

/* The + on every widget's bottom edge: insert right below it. */
function handles(){
  const sheet = ED.v.querySelector('[data-sheet]'), grid = sheet.querySelector('[data-grid]');
  if (!grid || ED.preview) return;
  let plus = sheet.querySelector('.aab-plus');
  if (!plus){ plus = document.createElement('button'); plus.type = 'button'; plus.className = 'aab-plus'; plus.title = 'Insert a widget here'; plus.innerHTML = I.plus; sheet.appendChild(plus); }
  let target = null;
  grid.addEventListener('mousemove', e => {
    const w = e.target.closest('.rp-w'); if (!w || w === target) return;
    target = w;
    const sr = sheet.getBoundingClientRect(), r = w.getBoundingClientRect(), z = ED.zoom || 1;
    plus.style.left = ((r.left + r.width / 2 - sr.left) / z) + 'px'; plus.style.top = ((r.bottom - sr.top) / z + 8) + 'px';
    plus.classList.add('on');
  });
  sheet.addEventListener('mouseleave', () => { plus.classList.remove('on'); target = null; });
  plus.onclick = () => { if (!target) return; const it = D().items.find(i => i.id === target.dataset.id); insertAt(it, plus); };
}
function insertAt(after, anchor){
  openPicker({items: D().items, mode: ED.mode, client: ED.c, anchor, onTemplates: () => addPage(anchor), onPick: k => {
    const A = RA(); remember();
    const it = A.newItem(k), items = D().items, GAP = A.GAP || 16;
    const cols = A.SIZE_COLS[it.size] || 6, h = A.defH(it);
    const y = after ? after.y + after.h + 1 : (items.length ? Math.max.apply(null, items.map(i => (i.y || 0) + (i.h || 0))) + GAP : 0);
    Object.assign(it, {x: 0, y, cols, h, __new: 1});
    items.push(it);
    saved(); redrawBoard();
    setTimeout(() => { const el = ED.v.querySelector('.rp-w[data-id="' + it.id + '"]'); if (el){ el.scrollIntoView({behavior: RM() ? 'auto' : 'smooth', block: 'center'}); FX().done(el, 'Added: ' + A.W[k].t); } }, 150);
  }});
}
function redrawBoard(){ const periods = periodsOf(); const per = periods.indexOf(String(D().period)) > -1 ? String(D().period) : (TEAM() && periods.indexOf('30') > -1 ? '30' : periods[0]); board(per); }

function wire(per, periods, plabel){
  const v = ED.v, A = RA(), c = ED.c, R = ED.R;
  const tEl = v.querySelector('[data-title]');
  if (tEl){
    tEl.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); tEl.blur(); } });
    tEl.addEventListener('blur', () => { const t = tEl.textContent.trim(); if (t && t !== (D().title || '')){ D().title = t; saved(); FX().toast('Report renamed', 'ok'); } });
  }
  const re = (m) => draw(v, c, ED.ctx, R, ED.mode);
  v.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { ED.tab = b.dataset.tab; re(); }));
  const sch = v.querySelector('[data-sched]'); if (sch) sch.addEventListener('click', () => { if (window.EDGE_OS && EDGE_OS.reporting) EDGE_OS.reporting.drawer(c); });
  const sh = v.querySelector('[data-share]'); if (sh) sh.addEventListener('click', () => { ED.tab = 'shares'; re(); });
  const tl = v.querySelector('[data-tlink]'); if (tl) tl.addEventListener('click', async e => { const u = A.teamUrl ? A.teamUrl(c, 'rteam') : location.href; try{ await navigator.clipboard.writeText(u); }catch(err){} FX().done(e.currentTarget, 'Team link copied'); });
  const rs = v.querySelector('[data-reset]'); if (rs) rs.addEventListener('click', () => { if (!confirm('Put the team report back to the standard widgets and layout? You can undo this.')) return; remember(); R.team.items = A.teamDefault(); delete R.team.free; persistDoc(A); redrawBoard(); FX().toast('Team report reset', 'sync'); });
  v.querySelector('[data-undo]').addEventListener('click', () => undo(-1));
  v.querySelector('[data-redo]').addEventListener('click', () => undo(1));
  v.querySelector('[data-addpage]').addEventListener('click', e => addPage(e.currentTarget));
  v.querySelector('[data-tpls]').addEventListener('click', () => A.openTemplates(c));
  v.querySelector('[data-prev]').addEventListener('click', () => { ED.preview = !ED.preview; re(); });
  const sv = v.querySelector('[data-save]'); if (sv) sv.addEventListener('click', e => { const b = e.currentTarget; persistDoc(A); ED.preview = true; re(); setTimeout(() => FX().done(ED.v.querySelector('[data-prev]') || b, 'Report saved'), 40); });
  const fab = v.querySelector('[data-fab]'); if (fab) fab.addEventListener('click', () => { ED.preview = false; re(); });
  const lt = v.querySelector('[data-libt]'); if (lt) lt.addEventListener('click', () => { libOpen(!libOpen()); lt.classList.toggle('on', libOpen()); const a = v.querySelector('[data-lib]'); if (a) a.hidden = !libOpen(); v.querySelector('.aab-body').classList.toggle('has-lib', libOpen()); if (libOpen()) Lib.mount(); });
  v.querySelector('[data-setup]').addEventListener('click', () => {
    const host = v.querySelector('[data-panel]');
    A.brandPanel(host, Object.assign({brand: D().brand, onBrand: b => { D().brand = b; saved(); re(); }}, A.logosFor(c, D())));
  });
  const pb = v.querySelector('[data-per]');
  pb.addEventListener('click', e => {
    e.stopPropagation(); closeMenus();
    const m = document.createElement('div'); m.className = 'aab-menu';
    m.innerHTML = periods.map(p => '<button type="button" data-p="' + p + '"' + (p === per ? ' class="on"' : '') + '>' + esc(plabel(p)) + '</button>').join('');
    document.body.appendChild(m); const r = pb.getBoundingClientRect(); m.style.left = r.left + 'px'; m.style.top = (r.bottom + 4) + 'px';
    m.addEventListener('click', ev => { const b = ev.target.closest('[data-p]'); if (!b) return; closeMenus(); D().period = b.dataset.p; saved(); re(); });
    setTimeout(() => document.addEventListener('mousedown', awayMenu, true), 0);
  });
  v.querySelectorAll('[data-z]').forEach(b => b.addEventListener('click', () => {
    const z = b.dataset.z; ED.zoom = z === 'fit' ? 1 : Math.max(0.5, Math.min(1.5, Math.round((ED.zoom + (z === '+' ? 0.1 : -0.1)) * 10) / 10));
    v.querySelector('[data-sheet]').style.setProperty('--z', ED.zoom); v.querySelector('[data-zl]').textContent = Math.round(ED.zoom * 100) + '%';
  }));
}
function undo(dir){
  const from = dir < 0 ? ED.undo : ED.redo, to = dir < 0 ? ED.redo : ED.undo;
  if (!from.length) return;
  to.push(snapshot());
  D().items = JSON.parse(from.pop());
  persistDoc(RA());
  redrawBoard(); saved();
  FX().toast(dir < 0 ? 'Undone' : 'Redone', 'sync');
}
document.addEventListener('keydown', e => {
  if (!ED.v || !ED.v.isConnected || !ED.v.offsetParent || !document.body.classList.contains('aab-on')) return;
  const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
  if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')){ e.preventDefault(); undo(e.shiftKey ? 1 : -1); }
});

/* Shares: the client link (unchanged), embed code, a new link, and when it next goes out. */
function shares(){
  const host = ED.v.querySelector('[data-shares]'), A = RA(), c = ED.c, pub = A.isPublished(c);
  host.innerHTML = '<div class="aab-sh"><h2>Shares</h2><p>The client sees this report at its own link. It updates by itself whenever the report changes.</p>' +
    '<div class="aab-sh-card"><div class="aab-sh-row"><div><b>Client link</b><small>' + (pub ? 'Live · last published ' + new Date(A.publishedAt(c)).toLocaleString('en-CA', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : 'Not shared yet') + '</small></div>' +
      '<button type="button" class="aab-b dark" data-pub>' + I.share + (pub ? 'Update & copy link' : 'Share report') + '</button>' + (pub ? '<button type="button" class="aab-b" data-open>Open</button><button type="button" class="aab-b" data-new>New link</button>' : '') + '</div>' +
      '<div data-sharebox></div></div>' +
    '<div class="aab-sh-card"><div class="aab-sh-row"><div><b>Scheduled email</b><small>Sent on the 1st of each month from your own Gmail, once you switch it on.</small></div><button type="button" class="aab-b" data-sched2>' + I.sched + 'Schedule</button></div></div></div>';
  host.querySelector('[data-pub]').addEventListener('click', async e => { const b = e.currentTarget; b.disabled = true; try{ await A.share(host, c); try{ await navigator.clipboard.writeText(A.url(c)); }catch(err){} FX().done(b, 'Report link copied'); }catch(err){ FX().toast('Couldn’t share: ' + err.message, 'del'); } b.disabled = false; });
  const o = host.querySelector('[data-open]'); if (o) o.addEventListener('click', () => window.open(A.url(c), '_blank', 'noopener'));
  const n = host.querySelector('[data-new]'); if (n) n.addEventListener('click', () => A.regenerate(host, c));
  host.querySelector('[data-sched2]').addEventListener('click', () => ED.v.querySelector('[data-sched]').click());
}

/* Leaving the client report tab: put the page back to normal. */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#seoModes .seo-mode');
  if (b && !/^(rclient|rteam)$/.test(b.dataset.seoview)) document.body.classList.remove('aab-on');
}, true);

/* ======================================================================
   THE WIDGET PANEL (right side of the editor)
   Add:      every widget, by source and kind, searchable. Drag one onto the
             report to drop it exactly there, or click it to add it under the
             selected widget (or at the end).
   Selected: click a widget on the report to select it. The panel shows its
             formats (number, columns, line, area, pie, donut, bars, table…);
             every format that fits its data can be picked, and the widget
             turns into that format in place, same spot and size.
   ====================================================================== */
const libOpen = v => { try{ if (v === undefined){ const x = localStorage.getItem('aabLib'); return x == null ? innerWidth > 1180 : x === '1'; } localStorage.setItem('aabLib', v ? '1' : '0'); return v; }catch(e){ return true; } };
const VIZ_NAME = {stat: 'Number', column: 'Columns', line: 'Line', spark: 'Sparkline', pie: 'Pie', donut: 'Donut', map: 'Map', area: 'Area', bar: 'Bars', table: 'Table'};
/* Widgets that show the same numbers in different shapes. */
const FAMILIES = (() => {
  const F = [
    [['aa_users', 'stat'], ['aa_users_line', 'line']],
    [['aa_source_donut', 'donut'], ['aa_source_bars', 'bar'], ['traffic_channels', 'table']],
    [['aa_events', 'stat'], ['aa_events_donut', 'donut'], ['aa_events_line', 'line']],
    [['traffic_kpis', 'stat'], ['traffic_trend', 'area']],
    [['conv_kpi', 'stat'], ['conv_trend', 'line'], ['conv_list', 'table']],
    [['forms_kpi', 'stat'], ['forms_latest', 'table']],
    [['el_kpi', 'stat'], ['el_trend', 'line'], ['el_channels', 'donut'], ['el_inbox', 'table']],
    [['gsc_kpis', 'stat'], ['gsc_trend', 'line'], ['gsc_queries', 'table']],
    [['kw_kpis', 'stat'], ['kw_dist', 'column'], ['kw_cards', 'spark'], ['kw_table', 'table']],
    [['aivr_kpi-visits', 'stat'], ['ai_visits', 'line'], ['aivr_visits-3m', 'column']],
    [['aivr_kpi-gimpr', 'stat'], ['gai_impr', 'line'], ['aivr_gimpr-3m', 'column']],
    [['aivr_kpi-conv', 'stat'], ['aivr_conv-types', 'bar'], ['aivr_conv-sources', 'table']],
    [['ai_assistants', 'donut'], ['aivr_sources', 'table']],
    [['gbp_glance', 'stat'], ['gbp_grids', 'map']],
    [['google_ads__spend', 'stat'], ['google_ads__months', 'column'], ['google_ads__cost_campaign', 'bar']],
    [['google_ads__conversions', 'stat'], ['google_ads__conv_campaign', 'bar'], ['google_ads__actions', 'table']],
    [['gads_kpis', 'stat'], ['gads_trend', 'line'], ['gads_campaigns', 'table']],
    [['meta_ads__spend', 'stat'], ['meta_ads__months', 'column']],
    [['meta_ads__conversions', 'stat'], ['meta_ads__results_campaign', 'bar']],
    [['meta_kpis', 'stat'], ['meta_campaigns', 'table']],
    [['social_kpis', 'stat'], ['social_posts', 'table']],
    [['lh_scores', 'stat'], ['lh_vitals', 'column'], ['lh_audits', 'table']]
  ];
  ['facebook', 'instagram', 'linkedin'].forEach(n => {
    F.push([[n + '__followers', 'stat'], [n + '__growth', 'line']]);
    F.push([[n + (n === 'linkedin' ? '__impressions' : '__reach'), 'stat'], [n + '__reach_months', 'column']]);
    F.push([[n + '__postcount', 'stat'], [n + '__posts', 'table']]);
  });
  return F;
})();
const familyOf = t => FAMILIES.find(f => f.some(m => m[0] === t)) || null;
/* AgencyAnalytics widgets carry their own chart type: any shape that fits the data can be used. */
function aaViz(cfg){
  if (cfg.wt === 'stat') return 'stat';
  if (cfg.wt === 'table') return 'table';
  if (cfg.wt === 'horizontal-bar') return 'bar';
  const ch = cfg.ch;
  if (ch === 'pie' || ch === 'donut' || ch === 'area' || ch === 'line') return ch;
  if (ch === 'column' || ch === 'bar') return cfg.dim && cfg.dim !== 'date' ? 'bar' : 'column';
  if (ch === 'funnel' || ch === 'gauge') return ch;
  return cfg.dim && cfg.dim !== 'date' ? 'donut' : 'line';
}
function formatsOf(it){
  const W = RA().W;
  if (!it) return {now: '', list: []};
  if (it.type === 'aa'){
    const cfg = it.cfg || {}, now = aaViz(cfg);
    const fields = (cfg.f || []).filter(x => x !== 'date' && x !== 'field_status' && !/_id$/.test(x));
    const timed = cfg.dim === 'date' || ((cfg.f || []).indexOf('date') > -1 && (!cfg.dim || cfg.dim === 'date'));
    const cat = cfg.dim && cfg.dim !== 'date';
    let list;
    if (now === 'funnel' || now === 'gauge') list = ['stat'];
    else if (cfg.wt === 'table' && fields.length > 3 && !cat && !timed) list = ['table'];
    else if (timed) list = ['stat', 'line', 'area', 'column', 'table'];
    else if (cat) list = ['stat', 'donut', 'pie', 'bar', 'column', 'table'];
    else list = ['stat', 'table'];
    if (list.indexOf(now) < 0 && VIZ[now]) list.unshift(now);
    return {now, list, aa: true};
  }
  const fam = familyOf(it.type);
  if (!fam) return {now: vizOf(it.type), list: [vizOf(it.type)]};
  const mem = fam.filter(m => W[m[0]]);
  return {now: (mem.find(m => m[0] === it.type) || [0, vizOf(it.type)])[1], list: mem.map(m => m[1]), fam: mem};
}
function setFormat(it, v){
  const A = RA(), W = A.W;
  const f = formatsOf(it); if (f.list.indexOf(v) < 0 || f.now === v) return false;
  remember();
  if (f.aa){
    const cfg = it.cfg = Object.assign({}, it.cfg);
    if (cfg.wt0 == null){ cfg.wt0 = cfg.wt || ''; cfg.ch0 = cfg.ch || ''; }
    if (v === 'stat') cfg.wt = 'stat';
    else if (v === 'table') cfg.wt = 'table';
    else if (v === 'bar') cfg.wt = 'horizontal-bar';
    else { cfg.wt = 'chart'; cfg.ch = v; }
  } else {
    const m = f.fam.find(x => x[1] === v); if (!m) return false;
    const oldT = W[it.type] && W[it.type].t;
    it.type = m[0];
    if (it.cfg && it.cfg.title && it.cfg.title === oldT) delete it.cfg.title;
  }
  saved(); redrawBoard();
  return true;
}

const Lib = {
  tab: 'add', q: '', src: '', kind: 'metrics', sel: '',
  host(){ return ED.v && ED.v.querySelector('[data-lib]'); },
  mount(){
    const h = this.host(); if (!h || h.hidden) { this.wireSheet(); return; }
    if (this.sel && !D().items.some(i => i.id === this.sel)){ this.sel = ''; if (this.tab === 'sel') this.tab = 'add'; }
    h.innerHTML = '<div class="aab-lt"><button type="button" data-lt="add"' + (this.tab === 'add' ? ' class="on"' : '') + '>Add widgets</button><button type="button" data-lt="sel"' + (this.tab === 'sel' ? ' class="on"' : '') + (this.sel ? '' : ' disabled title="Click a widget on the report to select it"') + '>Selected</button>' +
      '<button type="button" class="aab-ib" data-lx title="Hide the panel">' + I.x + '</button></div><div class="aab-lb" data-lb></div>';
    h.querySelectorAll('[data-lt]').forEach(b => b.addEventListener('click', () => { if (b.disabled) return; this.tab = b.dataset.lt; this.mount(); }));
    h.querySelector('[data-lx]').addEventListener('click', () => { const t = ED.v.querySelector('[data-libt]'); if (t) t.click(); });
    if (this.tab === 'sel' && this.sel) this.paintSel(); else { this.tab = 'add'; this.paintAdd(); }
    this.wireSheet();
    this.mark();
  },
  /* ---------- Add ---------- */
  paintAdd(){
    const box = this.host().querySelector('[data-lb]'), W = RA().W, c = ED.c;
    const conn = SOURCES.filter(s => connected(s, c));
    box.innerHTML = '<label class="aab-ls">' + I.search + '<input type="search" placeholder="Search widgets" value="' + esc(this.q) + '" aria-label="Search widgets"></label>' +
      '<div class="aab-lk">' + [['metrics', 'Metrics'], ['kpis', 'KPIs'], ['tables', 'Tables'], ['text', 'Text'], ['media', 'Media']].map(k => '<button type="button" data-k="' + k[0] + '"' + (this.kind === k[0] ? ' class="on"' : '') + '>' + k[1] + '</button>').join('') + '</div>' +
      (this.kind === 'text' || this.kind === 'media' ? '' : '<div class="aab-lsrc"><button type="button" data-s=""' + (!this.src ? ' class="on"' : '') + '>All</button>' + conn.map(s => '<button type="button" data-s="' + s.k + '"' + (this.src === s.k ? ' class="on"' : '') + ' title="' + esc(s.l) + '">' + srcLogo(s, 14) + '<span>' + esc(s.l.replace(/ \(.*\)$/, '').replace(/^Google /, '')) + '</span></button>').join('') + '</div>') +
      '<div class="aab-ll" data-ll></div><div class="aab-lhint">Drag a widget onto the report, or click to add it' + (this.sel ? ' under the selected one' : ' at the end') + '.</div>';
    const inp = box.querySelector('input');
    inp.addEventListener('input', () => { this.q = inp.value.trim().toLowerCase(); this.list(); });
    box.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => { this.kind = b.dataset.k; this.paintAdd(); }));
    box.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => { this.src = b.dataset.s; this.paintAdd(); }));
    this.list();
  },
  keys(){
    const W = RA().W, team = TEAM();
    let ks = Object.keys(W).filter(k => !W[k].hidden && !(!team && W[k].internal));
    if (this.kind === 'text') ks = ks.filter(k => TEXT_TYPES.indexOf(k) > -1 || (W[k].g === 'content' && !/embed|image|video/.test(k)));
    else if (this.kind === 'media') ks = ks.filter(k => MEDIA_TYPES.indexOf(k) > -1 || /embed|image|video/.test(k));
    else {
      ks = ks.filter(k => W[k].g !== 'content' && TEXT_TYPES.indexOf(k) < 0);
      if (!this.q) ks = ks.filter(k => kindOf(k) === this.kind);
      if (this.src) ks = ks.filter(k => (sourceOf(k) || {}).k === this.src);
    }
    if (this.q) ks = ks.filter(k => (W[k].t + ' ' + (W[k].d || '') + ' ' + ((sourceOf(k) || {}).l || '')).toLowerCase().indexOf(this.q) > -1);
    return ks.sort((a, b) => String(W[a].t).localeCompare(String(W[b].t)));
  },
  list(){
    const L = this.host().querySelector('[data-ll]'); if (!L) return;
    const W = RA().W, c = ED.c, ks = this.keys();
    /* grouped by source, connected sources first */
    const groups = {}; ks.forEach(k => { const s = sourceOf(k); const g = s ? s.k : '_'; (groups[g] = groups[g] || []).push(k); });
    const order = Object.keys(groups).sort((a, b) => { const sa = SOURCES.find(s => s.k === a), sb = SOURCES.find(s => s.k === b); const ca = sa ? connected(sa, c) : true, cb = sb ? connected(sb, c) : true; return (cb - ca) || SOURCES.indexOf(sa) - SOURCES.indexOf(sb); });
    /* groups fold; the open ones are remembered (searching opens them all) */
    let open; try{ open = JSON.parse(localStorage.getItem('aabLibOpen') || 'null'); }catch(e){ open = null; }
    if (!Array.isArray(open)) open = order.slice(0, 1);
    const isOpen = g => !!this.q || order.length === 1 || open.indexOf(g) > -1;
    L.innerHTML = ks.length ? order.map(g => { const s = SOURCES.find(x => x.k === g), off = s && !connected(s, c);
      return '<div class="aab-lg' + (isOpen(g) ? ' open' : '') + '" data-g="' + esc(g) + '"><button type="button" class="aab-lgh" data-gh>' + (s ? srcLogo(s, 14) + '<span>' + esc(s.l) + '</span>' : '<span>Text and media</span>') + '<b>' + groups[g].length + '</b>' + (off ? '<em>not connected</em>' : '') + '<i class="aab-chev">' + I.chev + '</i></button><div class="aab-lgi"><div>' +
        groups[g].map(k => '<button type="button" class="aab-li' + (off ? ' off' : '') + '" draggable="true" data-k="' + k + '" title="' + esc(W[k].d || W[k].t) + '"><span class="aab-vz">' + VIZ[vizOf(k)] + '</span><span class="t">' + esc(W[k].t) + '</span><span class="aab-grip">' + I.drag + '</span></button>').join('') + '</div></div></div>'; }).join('')
      : '<div class="aab-pick-none">Nothing matches.</div>';
    L.querySelectorAll('[data-gh]').forEach(b => b.addEventListener('click', () => {
      const box = b.parentNode, g = box.dataset.g, now = !box.classList.contains('open');
      box.classList.toggle('open', now);
      open = open.filter(x => x !== g); if (now) open.push(g);
      try{ localStorage.setItem('aabLibOpen', JSON.stringify(open)); }catch(e){}
    }));
    L.querySelectorAll('[data-k]').forEach(b => {
      b.addEventListener('click', () => this.add(b.dataset.k));
      b.addEventListener('dragstart', e => { this.dragK = b.dataset.k; b.classList.add('drag'); document.body.classList.add('aab-dragging'); try{ e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', 'aab:' + b.dataset.k); const g = b.cloneNode(true); g.classList.add('aab-dragimg'); document.body.appendChild(g); e.dataTransfer.setDragImage(g, 20, 18); setTimeout(() => g.remove(), 0); }catch(err){} });
      b.addEventListener('dragend', () => { this.dragK = ''; b.classList.remove('drag'); document.body.classList.remove('aab-dragging'); this.unmarkDrop(); });
    });
  },
  /* a new widget, x/y in the free layout */
  place(k, x, y){
    const A = RA(); remember();
    const it = A.newItem(k), items = D().items, GAP = A.GAP || 16;
    const cols = A.SIZE_COLS[it.size] || 6, h = A.defH(it);
    if (y == null){
      const after = this.sel ? items.find(i => i.id === this.sel) : null;
      y = after ? after.y + after.h + 1 : (items.length ? Math.max.apply(null, items.map(i => (i.y || 0) + (i.h || 0))) + GAP : 0);
      x = after ? Math.min(after.x, 12 - cols) : 0;
    }
    Object.assign(it, {x: Math.max(0, Math.min(12 - cols, x || 0)), y: Math.max(0, y), cols, h, __new: 1});
    items.push(it);
    saved(); redrawBoard();
    this.sel = it.id;
    setTimeout(() => { const el = ED.v.querySelector('.rp-w[data-id="' + it.id + '"]'); if (el){ el.scrollIntoView({behavior: RM() ? 'auto' : 'smooth', block: 'nearest'}); FX().flash(el); } this.mark(); }, 140);
    FX().toast('Added: ' + A.W[k].t, 'add');
  },
  add(k){ this.place(k); },
  /* ---------- dropping onto the report ---------- */
  dropAt(ev){
    const grid = ED.v.querySelector('[data-grid]'); if (!grid) return null;
    const A = RA(), GAP = A.GAP || 16, gr = grid.getBoundingClientRect(), colW = (grid.clientWidth - GAP * 11) / 12;
    const k = this.dragK, it0 = k ? A.newItem(k) : null, cols = it0 ? (A.SIZE_COLS[it0.size] || 6) : 6;
    const x = Math.max(0, Math.min(12 - cols, Math.round((ev.clientX - gr.left - cols * (colW + GAP) / 2) / (colW + GAP))));
    const ws = [...grid.querySelectorAll(':scope > .rp-w')];
    let best = null;
    ws.forEach(w => { const r = w.getBoundingClientRect(); const d = ev.clientY < r.top ? r.top - ev.clientY : ev.clientY > r.bottom ? ev.clientY - r.bottom : 0; const dx = ev.clientX < r.left ? r.left - ev.clientX : ev.clientX > r.right ? ev.clientX - r.right : 0; const sc = d * 3 + dx; if (!best || sc < best.sc) best = {w, r, sc}; });
    if (!best) return {x, y: 0, line: {left: gr.left, top: gr.top, width: gr.width}};
    const it = D().items.find(i => i.id === best.w.dataset.id); if (!it) return null;
    const top = ev.clientY < best.r.top + best.r.height / 2;
    const y = top ? Math.max(0, it.y - 1) : it.y + it.h + 1;
    const lineY = top ? best.r.top - GAP / 2 : best.r.bottom + GAP / 2;
    return {x, y, line: {left: gr.left + x * (colW + GAP), top: lineY, width: cols * (colW + GAP) - GAP}};
  },
  markDrop(d){
    let m = document.querySelector('.aab-dropline');
    if (!m){ m = document.createElement('div'); m.className = 'aab-dropline'; m.innerHTML = '<span>Drop here</span>'; document.body.appendChild(m); }
    m.style.left = d.line.left + 'px'; m.style.top = d.line.top + 'px'; m.style.width = d.line.width + 'px';
    m.classList.add('on');
  },
  unmarkDrop(){ const m = document.querySelector('.aab-dropline'); if (m) m.remove(); },
  wireSheet(){
    const sheet = ED.v && ED.v.querySelector('[data-sheet]'); if (!sheet || sheet.__lib) return;
    sheet.__lib = 1;
    sheet.addEventListener('dragover', e => { if (!this.dragK) return; e.preventDefault(); try{ e.dataTransfer.dropEffect = 'copy'; }catch(err){} const d = this.dropAt(e); if (d) this.markDrop(d); });
    sheet.addEventListener('dragleave', e => { if (!sheet.contains(e.relatedTarget)) this.unmarkDrop(); });
    sheet.addEventListener('drop', e => { if (!this.dragK) return; e.preventDefault(); const d = this.dropAt(e), k = this.dragK; this.dragK = ''; this.unmarkDrop(); document.body.classList.remove('aab-dragging'); if (d) this.place(k, d.x, d.y); });
    /* selecting a widget */
    sheet.addEventListener('click', e => {
      if (ED.preview) return;
      if (e.target.closest('button,select,input,textarea,a,label,[contenteditable=true],.rp-rz,.rp-form')) return;
      const w = e.target.closest('.rp-w'); if (!w) { if (this.sel){ this.sel = ''; if (this.tab === 'sel') this.tab = 'add'; this.mount(); } return; }
      this.select(w.dataset.id);
    });
  },
  select(id){
    this.sel = id;
    if (!libOpen()){ const t = ED.v.querySelector('[data-libt]'); if (t) t.click(); }
    this.tab = 'sel'; this.mount();
  },
  mark(){
    if (!ED.v) return;
    ED.v.querySelectorAll('.rp-w.aab-picked').forEach(x => x.classList.toggle('aab-picked', x.dataset.id === this.sel));
    if (this.sel){ const el = ED.v.querySelector('.rp-w[data-id="' + this.sel + '"]'); if (el) el.classList.add('aab-picked'); }
  },
  /* ---------- Filter (widget-filters.js): saved in it.cfg.flt ---------- */
  paintFilter(host, it, def){
    const F = window.EDGE_wfilter, ctx = ED.ctx;
    const needs = (def.needs || []).concat(it.type === 'aa' && F && F.aaFromOk && F.aaFromOk(it.cfg) ? ['g4'] : []);
    if (!F || !ctx || !ctx.get) return;
    const tok = this._ft = {};
    const lim = n => new Promise(res => { const t = setTimeout(() => res([n, null]), 20000); ctx.get(n).then(v => { clearTimeout(t); res([n, v]); }, () => { clearTimeout(t); res([n, null]); }); });
    Promise.all(needs.map(lim)).then(rs => {
      if (this._ft !== tok || !host.isConnected) return;
      const D = {}; rs.forEach(r => { if (r[1] != null) D[r[0]] = r[1]; });
      const fs = F.fields(it, D);
      if (!fs.length){ host.innerHTML = '<p class="aab-lnote">' + (Object.keys(D).length ? 'Nothing to filter in this widget’s data.' : 'Filters appear once this widget’s data has loaded.') + '</p>'; return; }
      const flt = (it.cfg && it.cfg.flt) || {};
      const get = k => k.indexOf('aa.') === 0 ? ((flt.aa || {})[k.slice(3)] || []) : flt[k];
      const cnt = host.parentNode && host.parentNode.querySelector('[data-fltn]'); if (cnt) cnt.textContent = F.active(flt) ? 'on' : '';
      host.innerHTML = fs.map((x, i) => {
        if (x.t === 'text') return '<label class="aab-fl"><span>' + esc(x.l) + '</span><input type="text" data-ft="' + esc(x.k) + '" value="' + esc(get(x.k) || '') + '" placeholder="' + esc(x.ph || '') + '">' + (x.note ? '<small>' + esc(x.note) + '</small>' : '') + '</label>';
        const on = get(x.k) || [], many = x.o.length > 10;
        return '<div class="aab-fl" data-fs="' + esc(x.k) + '"><span>' + esc(x.l) + (x.paid && x.o.some(v => F.PAID.test(v)) ? '<button type="button" class="aab-fq" data-paid>Paid only (PPC)</button>' : '') + '</span>' +
          (many ? '<input type="search" class="aab-fsrch" placeholder="Find…" data-fsq>' : '') +
          '<div class="aab-fchips' + (many ? ' many' : '') + '"><button type="button" data-fv=""' + (on.length ? '' : ' class="on"') + '>All</button>' + x.o.map(v => '<button type="button" data-fv="' + esc(v) + '"' + (on.indexOf(v) > -1 ? ' class="on"' : '') + ' title="' + esc(v) + '">' + esc(v.length > 34 ? v.slice(0, 32) + '…' : v) + '</button>').join('') + '</div>' + (x.note ? '<small>' + esc(x.note) + '</small>' : '') + '</div>';
      }).join('') + (F.active(flt) ? '<button type="button" class="aab-b aab-fclr" data-fclr>Clear filter</button>' : '');
      const commit = (k, v) => {
        remember();
        const cfg = it.cfg = Object.assign({}, it.cfg), nf = Object.assign({}, cfg.flt || {});
        if (k.indexOf('aa.') === 0){ nf.aa = Object.assign({}, nf.aa || {}); if (v && v.length) nf.aa[k.slice(3)] = v; else delete nf.aa[k.slice(3)]; if (!Object.keys(nf.aa).length) delete nf.aa; }
        else if (Array.isArray(v) ? v.length : String(v || '').trim()) nf[k] = v; else delete nf[k];
        if (Object.keys(nf).length) cfg.flt = nf; else delete cfg.flt;
        const lb = this.host() && this.host().querySelector('[data-lb]'), top = lb ? lb.scrollTop : 0;
        saved(); redrawBoard();
        setTimeout(() => { const lb2 = this.host() && this.host().querySelector('[data-lb]'); if (lb2) lb2.scrollTop = top; const el = ED.v.querySelector('.rp-w[data-id="' + it.id + '"]'); if (el) FX().flash(el); }, 60);
      };
      host.querySelectorAll('[data-fs]').forEach(g => {
        const k = g.dataset.fs, x = fs.find(y => y.k === k);
        g.querySelectorAll('[data-fv]').forEach(b => b.addEventListener('click', () => {
          const v = b.dataset.fv; let cur = (get(k) || []).slice();
          if (!v) cur = []; else if (cur.indexOf(v) > -1) cur = cur.filter(z => z !== v); else cur.push(v);
          commit(k, cur);
        }));
        const pd = g.querySelector('[data-paid]'); if (pd) pd.addEventListener('click', () => commit(k, x.o.filter(v => F.PAID.test(v))));
        const q = g.querySelector('[data-fsq]'); if (q) q.addEventListener('input', () => { const t = q.value.trim().toLowerCase(); g.querySelectorAll('[data-fv]').forEach(b => { if (b.dataset.fv) b.style.display = !t || b.dataset.fv.toLowerCase().indexOf(t) > -1 ? '' : 'none'; }); });
      });
      host.querySelectorAll('[data-ft]').forEach(inp => {
        let t = 0; const go = () => { clearTimeout(t); if ((get(inp.dataset.ft) || '') !== inp.value.trim()) commit(inp.dataset.ft, inp.value.trim()); };
        inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); go(); } });
        inp.addEventListener('change', go);
      });
      const clr = host.querySelector('[data-fclr]'); if (clr) clr.addEventListener('click', () => { remember(); it.cfg = Object.assign({}, it.cfg); delete it.cfg.flt; saved(); redrawBoard(); FX().toast('Filter cleared', 'sync'); });
    });
  },
  /* ---------- Selected ---------- */
  paintSel(){
    const box = this.host().querySelector('[data-lb]'), A = RA(), W = A.W;
    const it = D().items.find(i => i.id === this.sel); if (!it){ this.tab = 'add'; return this.paintAdd(); }
    const def = W[it.type] || {}, s = it.type === 'aa' ? null : sourceOf(it.type), f = formatsOf(it);
    const title = (it.cfg && it.cfg.title) || def.t || 'Widget';
    const name = v => f.fam ? (W[(f.fam.find(m => m[1] === v) || [])[0]] || {}).t || VIZ_NAME[v] : VIZ_NAME[v];
    const sizes = [['s', 'Quarter', 3], ['m', 'Third', 4], ['l', 'Half', 6], ['xl', 'Full', 12]];
    const dated = !def.sec && !def.form && (def.needs || []).length > 0 && A.PERIODS && A.rangeOf;
    const ownP = it.cfg && A.validPeriod && A.validPeriod(it.cfg.period) ? String(it.cfg.period) : '';
    box.innerHTML = '<div class="aab-sh2">' + (s ? srcLogo(s, 22) : '<span class="aab-vz">' + (VIZ[f.now] || VIZ.stat) + '</span>') + '<div><b>' + esc(title) + '</b><small>' + esc(s ? s.l : it.type === 'aa' ? 'Imported from AgencyAnalytics' : 'Text and media') + '</small></div></div>' +
      '<div class="aab-pp-l">Format</div><div class="aab-fmt">' + VIZ_ALL.map(v => { const ok = f.list.indexOf(v) > -1; return '<button type="button" data-v="' + v + '" class="' + (v === f.now ? 'on' : '') + '"' + (ok ? '' : ' disabled') + ' title="' + esc(ok ? name(v) : VIZ_NAME[v] + ' doesn’t fit this widget’s data') + '">' + VIZ[v] + '<small>' + VIZ_NAME[v] + '</small></button>'; }).join('') + '</div>' +
      (f.list.length < 2 ? '<p class="aab-lnote">This widget comes in one format.</p>' : '') +
      (dated ? '<div class="aab-pp-l">Period</div><div class="aab-lk sz aab-per">' + [['', 'Follow report'], ['lastMonth', 'Last month'], ['thisMonth', 'This month'], ['30', '30 days']].map(z => '<button type="button" data-per="' + z[0] + '"' + (ownP === z[0] ? ' class="on"' : '') + '>' + z[1] + '</button>').join('') + '</div>' +
        '<select class="aab-persel" data-persel aria-label="Other periods"><option value="">More periods…</option>' + A.PERIODS.map(x => '<option value="' + x[0] + '"' + (ownP === x[0] ? ' selected' : '') + '>Always ' + esc(x[1].toLowerCase()) + '</option>').join('') + '</select>' +
        '<p class="aab-lnote">' + (ownP ? 'This widget always shows <b>' + esc(A.rangeOf(ownP).label.toLowerCase()) + '</b> (' + esc(A.rangeOf(ownP).text) + '), whatever the report is on. Its Share link moves on by itself' + (ownP === 'lastMonth' ? ': next month it shows the month just ended, with the same link.' : '.') : 'Uses the report’s dates. Pick <b>Last month</b> to keep it on the month just ended: a copied Share link then moves on by itself each month.') + '</p>' : '') +
      (it.type === 'forms_table' && A.FT_COLS ? '<div class="aab-pp-l">Columns <small class="aab-ftc-n">what the client sees</small></div><div class="aab-ftc">' + A.FT_COLS.map(col => {
          const cur = (it.cfg && it.cfg.cols && it.cfg.cols[col[0]]) || 'full', opts = col[2] ? ['full', 'short', 'hide'] : ['full', 'hide'];
          const lab = {full: 'Show', short: col[0] === 'det' ? '“1 message”' : '“✓ Given”', hide: 'Hide'};
          return '<div class="aab-ftc-r"><span>' + esc(col[1]) + '</span><div class="aab-lk sz">' + opts.map(o => '<button type="button" data-ftc="' + col[0] + '" data-m="' + o + '"' + (cur === o ? ' class="on"' : '') + ' title="' + esc(A.FT_MODES[o]) + '">' + lab[o] + '</button>').join('') + '</div></div>';
        }).join('') + '</div><p class="aab-lnote">You always see everything. Hide any submission (spam, tests) with <b>× Hide</b> on its row in the table; hidden ones leave every report and link.</p>' : '') +
      ((def.needs || []).length && window.EDGE_wfilter ? '<div class="aab-pp-l">Filter <span class="aab-fltn" data-fltn></span></div><div class="aab-flt" data-flt><div class="aab-lnote"><span class="aiv-spin"></span> Reading what this widget can be filtered by…</div></div>' : '') +
      '<div class="aab-pp-l">Width</div><div class="aab-lk sz">' + sizes.map(z => '<button type="button" data-z="' + z[2] + '"' + (it.cols === z[2] ? ' class="on"' : '') + '>' + z[1] + '</button>').join('') + '</div>' +
      '<div class="aab-pp-l">Height</div><div class="aab-lk sz"><button type="button" data-fit>Fit to content</button>' + (it.type === 'cover' || it.type === 'kw_public' ? '<button type="button" data-fullp>Full page</button>' : '') + '</div>' +
      (def.d ? '<div class="aab-pp-l">About</div><p class="aab-lnote">' + esc(def.d) + '</p>' : '') +
      '<div class="aab-lacts"><button type="button" class="aab-b" data-ren>Rename' + (def.form ? ' / edit' : '') + '</button><button type="button" class="aab-b" data-dup>' + I.copy + 'Duplicate</button><button type="button" class="aab-b bad" data-del>Remove</button></div>';
    if (box.querySelector('[data-flt]')) this.paintFilter(box.querySelector('[data-flt]'), it, def);
    box.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => { if (!b.disabled && setFormat(it, b.dataset.v)){ FX().toast('Now showing as ' + VIZ_NAME[b.dataset.v].toLowerCase(), 'ok'); setTimeout(() => { this.mount(); const el = ED.v.querySelector('.rp-w[data-id="' + it.id + '"]'); if (el) FX().flash(el); }, 60); } }));
    const setPer = v => { if ((v || '') === ownP) return; remember(); it.cfg = Object.assign({}, it.cfg); if (v && A.validPeriod(v)) it.cfg.period = v; else delete it.cfg.period; saved(); redrawBoard(); FX().toast(v ? 'This widget now always shows ' + A.rangeOf(v).label.toLowerCase() : 'This widget follows the report’s dates again', 'ok'); setTimeout(() => this.mount(), 60); };
    box.querySelectorAll('[data-ftc]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.ftc, m = b.dataset.m, cur = (it.cfg && it.cfg.cols && it.cfg.cols[k]) || 'full'; if (m === cur) return;
      remember(); it.cfg = Object.assign({}, it.cfg); it.cfg.cols = Object.assign({}, it.cfg.cols); if (m === 'full') delete it.cfg.cols[k]; else it.cfg.cols[k] = m;
      saved(); redrawBoard(); FX().toast('Client sees ' + (m === 'hide' ? 'no ' : m === 'short' ? 'a short note in ' : 'everything in ') + b.closest('.aab-ftc-r').firstChild.textContent, 'ok'); setTimeout(() => this.mount(), 60);
    }));
    box.querySelectorAll('[data-per]').forEach(b => b.addEventListener('click', () => setPer(b.dataset.per)));
    const ps = box.querySelector('[data-persel]'); if (ps) ps.addEventListener('change', () => { if (ps.value) setPer(ps.value); });
    box.querySelectorAll('[data-z]').forEach(b => b.addEventListener('click', () => { const n = +b.dataset.z; if (it.cols === n) return; remember(); it.cols = n; it.size = sizes.find(z => z[2] === n)[0]; it.x = Math.min(it.x || 0, 12 - n); saved(); redrawBoard(); this.mount(); }));
    const el = () => ED.v.querySelector('.rp-w[data-id="' + it.id + '"]');
    box.querySelector('[data-fit]').addEventListener('click', () => { const e = el(); const b = e && e.querySelector('[data-rz="s"]'); if (b) b.dispatchEvent(new MouseEvent('dblclick', {bubbles: true})); });
    const fp = box.querySelector('[data-fullp]'); if (fp) fp.addEventListener('click', () => { remember(); delete it.hm; saved(); redrawBoard(); this.mount(); });
    box.querySelector('[data-ren]').addEventListener('click', () => { const e = el(); const b = e && e.querySelector('[data-cfg]'); if (b) b.click(); });
    box.querySelector('[data-del]').addEventListener('click', () => { const e = el(); const b = e && e.querySelector('[data-del]'); if (b){ b.click(); setTimeout(() => { if (!D().items.some(i => i.id === it.id)){ this.sel = ''; this.tab = 'add'; this.mount(); } }, 80); } });
    box.querySelector('[data-dup]').addEventListener('click', () => {
      remember(); const cp = JSON.parse(JSON.stringify(it)); cp.id = A.newItem(it.type).id; cp.y = it.y + it.h + 1; cp.__new = 1; D().items.push(cp); saved(); redrawBoard(); this.sel = cp.id; setTimeout(() => this.mount(), 120); FX().toast('Duplicated', 'add');
    });
  }
};

/* ---------- panel styles ---------- */
if (!document.getElementById('aabLibCss')){
  const st = document.createElement('style'); st.id = 'aabLibCss';
  st.textContent = `
.aab{overflow:clip !important}
.aab-body.has-lib{grid-template-columns:200px minmax(0,1fr) 300px !important}
.aab-lib{background:#fff;border-left:1px solid var(--ln);position:sticky;top:calc(var(--topnav-h,54px) + 6px);align-self:start;max-height:calc(100vh - var(--topnav-h,54px) - 12px);display:flex;flex-direction:column;min-height:0;animation:aabLibIn .28s cubic-bezier(.2,.8,.2,1)}
@keyframes aabLibIn{from{opacity:0;transform:translateX(14px)}to{opacity:1;transform:none}}
.aab-lib[hidden]{display:none !important}
.aab-lt{display:flex;align-items:center;gap:4px;padding:10px 10px 0;border-bottom:1px solid var(--ln2)}
.aab-lt > button[data-lt]{flex:1;border:0;background:none;padding:9px 4px 11px;font:600 12.5px inherit;font-family:inherit;color:var(--ink3);border-bottom:2px solid transparent;cursor:pointer;transition:color .15s,border-color .15s}
.aab-lt > button[data-lt].on{color:var(--ink);border-bottom-color:var(--blk)}
.aab-lt > button[data-lt]:disabled{opacity:.45;cursor:default}
.aab-lb{padding:12px;overflow:auto;flex:1;min-height:0;overscroll-behavior:contain}
.aab-ls{display:flex;align-items:center;gap:8px;border:1px solid var(--ln);border-radius:9px;padding:0 10px;height:36px;color:var(--ink3);transition:border-color .15s,box-shadow .15s}
.aab-ls:focus-within{border-color:#c9cdd2;box-shadow:0 0 0 3px rgba(23,22,20,.06)}
.aab-ls input{border:0 !important;outline:0;flex:1;min-width:0;font:inherit;color:var(--ink);background:transparent !important;height:34px !important;padding:0 !important;box-shadow:none !important;border-radius:0 !important}
.aab-lk{display:flex;gap:4px;margin:10px 0 0;padding:3px;background:var(--bg);border-radius:9px}
.aab-lk button{flex:1;border:0;background:none;border-radius:7px;padding:6px 4px;font:600 11.5px inherit;font-family:inherit;color:var(--ink2);cursor:pointer;transition:background .15s,color .15s,box-shadow .15s;white-space:nowrap}
.aab-lk button.on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.aab-lk.sz{margin-top:6px}
.aab-ftc{display:flex;flex-direction:column;gap:6px;margin-top:6px}
.aab-ftc-r{display:grid;grid-template-columns:96px 1fr;align-items:center;gap:8px}
.aab-ftc-r > span{font-size:12px;font-weight:600;color:var(--ink2)}
.aab-ftc-r .aab-lk{margin:0}
.aab-ftc-n{font-weight:500;text-transform:none;letter-spacing:0;color:var(--ink3);margin-left:4px}
.aab-persel{width:100%;margin-top:6px;height:32px;border:1px solid var(--ln);border-radius:8px;padding:0 8px;font:500 12px inherit;font-family:inherit;color:var(--ink2);background:#fff;cursor:pointer}
.aab-lsrc{display:flex;gap:6px;overflow-x:auto;margin:10px -12px 2px;padding:0 12px 6px;scrollbar-width:none}
.aab-lsrc::-webkit-scrollbar{display:none}
.aab-lsrc button{flex:none;display:inline-flex;align-items:center;gap:6px;border:1px solid var(--ln);background:#fff;border-radius:999px;padding:5px 10px;font:500 11.5px inherit;font-family:inherit;color:var(--ink2);cursor:pointer;transition:border-color .15s,background .15s}
.aab-lsrc button.on{border-color:var(--blk);color:var(--ink);background:#fafafa}
.aab-lsrc img,.aab-lsrc svg{width:14px;height:14px}
.aab-ll{margin-top:8px}
.aab-lg{margin-top:12px}
.aab-lgh{display:flex;align-items:center;gap:7px;font:600 10.5px inherit;font-family:inherit;letter-spacing:.06em;text-transform:uppercase;color:var(--ink3);margin:0 2px 6px}
.aab-lgh em{margin-left:auto;font-style:normal;text-transform:none;letter-spacing:0;font-weight:500;color:#b0b6bc}
.aab-lb .aab-li{min-height:0 !important;margin:0 0 2px !important}
.aab-li{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:1px solid transparent;background:#fff;border-radius:10px;padding:8px 8px 8px 6px;font:500 12.5px inherit;font-family:inherit;color:var(--ink);cursor:grab;transition:background .15s,border-color .15s,transform .15s,box-shadow .15s}
.aab-li:hover{background:#fafbfb;border-color:var(--ln);box-shadow:0 4px 12px -8px rgba(0,0,0,.25)}
.aab-li:active{cursor:grabbing;transform:scale(.985)}
.aab-li.off{opacity:.6}
.aab-li.drag{opacity:.4}
.aab-li .aab-vz{flex:none;width:30px;height:30px;border-radius:8px;background:var(--bg);display:grid;place-items:center;color:var(--ink2)}
.aab-li .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aab-li .aab-grip{opacity:0;color:var(--ink3);transition:opacity .15s}
.aab-li:hover .aab-grip{opacity:1}
.aab-dragimg{position:fixed;top:-200px;left:0;width:240px;background:#fff !important;border:1px solid var(--ln,#EBEDF0) !important;box-shadow:0 14px 30px -12px rgba(0,0,0,.35) !important;border-radius:10px}
.aab-lhint,.aab-lnote{font-size:11.5px;color:var(--ink3);line-height:1.5;margin:12px 2px 0}
body.aab-dragging .aab-sheet{outline:2px dashed rgba(23,22,20,.12);outline-offset:6px}
.aab-dropline{position:fixed;height:4px;margin-top:-2px;border-radius:4px;background:#E87722;box-shadow:0 0 0 4px rgba(232,119,34,.18);z-index:2000;pointer-events:none;opacity:0;transition:left .12s cubic-bezier(.2,.8,.2,1),top .12s cubic-bezier(.2,.8,.2,1),width .12s,opacity .12s}
.aab-dropline.on{opacity:1}
.aab-dropline span{position:absolute;left:50%;top:-26px;transform:translateX(-50%);background:#E87722;color:#fff;font:600 11px Inter,sans-serif;padding:3px 9px;border-radius:999px;white-space:nowrap}
.aab-sh2{display:flex;align-items:center;gap:10px;padding:4px 2px 4px}
.aab-sh2 b{display:block;font-size:13.5px;line-height:1.3}
.aab-sh2 small{display:block;color:var(--ink3);font-size:11.5px;margin-top:1px}
.aab-fmt{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.aab-fmt button{display:flex;flex-direction:column;align-items:center;gap:4px;border:1px solid var(--ln);background:#fff;border-radius:10px;padding:9px 2px 7px;color:var(--ink2);cursor:pointer;transition:border-color .15s,background .15s,transform .15s,color .15s}
.aab-fmt button small{font-size:9.5px;font-weight:600;letter-spacing:.01em}
.aab-fmt button:hover:not(:disabled){border-color:#bfc4c9;transform:translateY(-1px)}
.aab-fmt button.on{border-color:var(--blk);background:var(--blk);color:#fff}
.aab-fmt button:disabled{opacity:.32;cursor:not-allowed}
.aab-lacts{display:flex;flex-wrap:wrap;gap:6px;margin-top:18px;padding-top:14px;border-top:1px solid var(--ln2)}
.aab-lacts .bad{color:#c2302e}
.aab-libt.on{background:var(--bg)}

/* the widget's own buttons: one small floating row on hover, never wrapping into the title */
.aab .rp.editing .rp-w > .rp-wh{position:static}
.aab .rp.editing .rp-w .rp-acts{position:absolute;top:8px;right:8px;z-index:7;display:flex;flex-wrap:nowrap;align-items:center;gap:2px;padding:3px;background:#fff;border:1px solid var(--ln);border-radius:10px;box-shadow:0 8px 22px -12px rgba(0,0,0,.3);opacity:0;transform:translateY(-3px);pointer-events:none;transition:opacity .16s,transform .16s cubic-bezier(.2,.8,.2,1)}
.aab .rp.editing .rp-w:hover .rp-acts,.aab .rp.editing .rp-w.aab-picked .rp-acts,.aab .rp.editing .rp-w:focus-within .rp-acts{opacity:1;transform:none;pointer-events:auto}
.aab .rp.editing .rp-w .rp-acts .rp-ib{margin:0 !important;border:0 !important;background:transparent !important;box-shadow:none !important;height:26px !important;padding:0 8px !important;border-radius:7px !important;font-size:11.5px !important;white-space:nowrap}
.aab .rp.editing .rp-w .rp-acts .rp-ib:hover{background:var(--bg) !important}
.aab .rp.editing .rp-w .rp-acts .rp-ib:has(select){display:none !important}
.aab .rp.editing .rp-w.nar .rp-acts [data-fit]{display:none !important}
body.rp-moving .aab .rp-acts,body.rp-resizing .aab .rp-acts{opacity:0 !important}

/* the editor uses the whole width of the window */
html body.aab-on.os-sec-report:not(.os-rhome):not(#_p1):not(#_p2) #seoStage > .panels{max-width:none !important;margin-left:0 !important;margin-right:0 !important;padding-left:20px !important;padding-right:20px !important}
/* wider panel, wrapped source chips, folding groups, cards in columns when there's room */
.aab-body.has-lib{grid-template-columns:200px minmax(0,1fr) clamp(320px,26vw,520px) !important}
html body:not(#_p1):not(#_p2):not(#_p3) .aab-lib .aab-ls input{border:0 !important;box-shadow:none !important;background:transparent !important;padding:0 !important;height:34px !important;border-radius:0 !important;outline:0 !important}
.aab-lsrc{flex-wrap:wrap;overflow:visible !important;margin:10px 0 2px !important;padding:0 !important}
.aab-lg{margin-top:8px;border:1px solid var(--ln2);border-radius:12px;background:#fff;overflow:hidden}
html body:not(#_p1):not(#_p2):not(#_p3) .aab-lib .aab-lgh{display:flex;align-items:center;gap:8px;width:100%;margin:0;padding:10px 12px;border:0;background:#fbfbfc;cursor:pointer;font:600 11px inherit;font-family:inherit;letter-spacing:.05em;text-transform:uppercase;color:var(--ink2);text-align:left;border-radius:0;box-shadow:none;height:auto}
.aab-lgh span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aab-lgh b{font-weight:600;letter-spacing:0;color:var(--ink3);background:#fff;border:1px solid var(--ln);border-radius:999px;padding:1px 7px;font-size:10.5px}
.aab-lgh em{margin-left:0 !important}
.aab-chev{display:grid;place-items:center;transition:transform .22s cubic-bezier(.2,.8,.2,1);color:var(--ink3)}
.aab-lg.open .aab-chev{transform:rotate(90deg)}
.aab-lgi{display:grid;grid-template-rows:0fr;transition:grid-template-rows .26s cubic-bezier(.2,.8,.2,1)}
.aab-lg.open .aab-lgi{grid-template-rows:1fr}
.aab-lgi > div{min-height:0;overflow:hidden;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:2px 6px;padding:0 6px}
.aab-lg.open .aab-lgi > div{padding:6px}
/* filter controls */
.aab-fltn{font-size:10px;color:#E87722;letter-spacing:0;text-transform:none;margin-left:4px}
.aab-flt{display:flex;flex-direction:column;gap:12px}
.aab-fl{display:flex;flex-direction:column;gap:6px}
.aab-fl > span{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:600;color:var(--ink2)}
.aab-fl small{font-size:11px;color:var(--ink3);line-height:1.45}
html body:not(#_p1):not(#_p2):not(#_p3) .aab-lib .aab-fl input{height:34px !important;border:1px solid var(--ln) !important;border-radius:9px !important;padding:0 10px !important;font:inherit !important;font-size:12.5px !important;background:#fff !important;box-shadow:none !important;color:var(--ink) !important;width:100% !important}
html body:not(#_p1):not(#_p2):not(#_p3) .aab-lib .aab-fl input:focus{border-color:#bfc4c9 !important;box-shadow:0 0 0 3px rgba(23,22,20,.06) !important}
.aab-fchips{display:flex;flex-wrap:wrap;gap:5px}
.aab-fchips.many{max-height:150px;overflow:auto;padding:2px}
html body:not(#_p1):not(#_p2):not(#_p3) .aab-lib .aab-fchips button{border:1px solid var(--ln);background:#fff;border-radius:999px;padding:4px 10px;font:500 11.5px inherit;font-family:inherit;color:var(--ink2);cursor:pointer;height:auto;min-height:0;box-shadow:none;transition:background .15s,border-color .15s,color .15s;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
html body:not(#_p1):not(#_p2):not(#_p3) .aab-lib .aab-fchips button.on{background:#171614;border-color:#171614;color:#fff}
html body:not(#_p1):not(#_p2):not(#_p3) .aab-lib .aab-fq{border:0;background:#FFF1E6;color:#C35A10;border-radius:999px;padding:3px 9px;font:600 10.5px inherit;font-family:inherit;cursor:pointer;height:auto;box-shadow:none}
.aab-fclr{align-self:flex-start}
/* save / edit */
.aab-saveb,.aab-editb{gap:6px}
.aab-saveb{animation:aabPop .3s cubic-bezier(.2,.9,.3,1.3)}
.aab-fab{position:fixed;right:34px;bottom:104px;z-index:1500;display:inline-flex;align-items:center;gap:8px;border:0;border-radius:999px;padding:12px 18px 12px 14px;background:#171614;color:#fff;font:600 13px Geist,Inter,sans-serif;cursor:pointer;box-shadow:0 18px 40px -16px rgba(0,0,0,.55),0 0 0 4px rgba(255,255,255,.7);animation:aabFab .45s cubic-bezier(.2,.9,.3,1.25) both;transition:transform .18s,box-shadow .18s}
.aab-fab:hover{transform:translateY(-2px) scale(1.03);box-shadow:0 22px 46px -16px rgba(0,0,0,.6),0 0 0 4px rgba(255,255,255,.8)}
.aab-fab svg{width:16px;height:16px}
@keyframes aabFab{from{opacity:0;transform:translateY(16px) scale(.9)}to{opacity:1;transform:none}}
@keyframes aabPop{from{transform:scale(.92);opacity:.4}to{transform:none;opacity:1}}
.rp-w.aab-picked{box-shadow:0 0 0 2px #171614,0 14px 34px -22px rgba(0,0,0,.35) !important}
.aab:not(.preview) .rp.editing .rp-w{cursor:pointer}
@media (max-width:1180px){.aab-body.has-lib{grid-template-columns:minmax(0,1fr) 280px !important}.aab-body.has-lib .aab-pages{display:none}}
@media (max-width:900px){.aab-body.has-lib{grid-template-columns:1fr !important}.aab-lib{position:static;max-height:none}}
`;
  document.head.appendChild(st);
}

window.EDGE_aaBuilder = {draw, openPicker, pages: () => pageList(), fitNext: () => { ED.fitOnce = true; }, formatsOf, setFormat: (it, v) => setFormat(it, v), lib: Lib};
})();
