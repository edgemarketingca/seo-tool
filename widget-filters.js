/* ==========================================================================
   WIDGET FILTERS: narrow what one widget shows, saved with the widget.

   Each widget keeps its filter in it.cfg.flt, so it travels with the report:
   the editor, the published client link and a copy pushed from the team report
   all show the same narrowed numbers. The filter works on the data the widget
   is handed (reports.js calls EDGE_wfilter.apply just before drawing), so every
   widget reading the same source gets the same filters:

     GA4 (g4)            channel · source · event · landing page
     GA4 pages           page path
     Search Console      search contains · page contains · device · country
     Website forms /     form · channel · page · campaign
       Easyleads
     Paid / social       account · campaign (month totals rebuilt from the
       (chan)              matching campaigns)
     Rank tracker (kw)   keyword contains · location
     AgencyAnalytics     any text column the widget's rows have (channel,
       widgets (aa)        campaign, source / medium, page…)

   flt = {ch:[], src:[], ev:[], page:'a, b', q:'a, b', dev:[], ctry:[], form:[],
          camp:'a, b', acct:[], kw:'a, b', loc:[], aa:{field:[values]}}
   Text fields hold one or more comma-separated words; a row matches any of them.
   Leading "-" excludes ("-/blog" = everything but /blog).
   ========================================================================== */
(function () {
'use strict';
const lc = s => String(s == null ? '' : s).toLowerCase();
const terms = v => String(v || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
/* "a, b, -c": matches a or b, never c. Empty: everything. */
function textOk(val, spec){
  const t = terms(spec); if (!t.length) return true;
  const v = lc(val), inc = t.filter(x => x[0] !== '-'), exc = t.filter(x => x[0] === '-').map(x => x.slice(1)).filter(Boolean);
  if (exc.some(x => v.indexOf(x) > -1)) return false;
  return !inc.length || inc.some(x => v.indexOf(x) > -1);
}
const inSet = (val, arr) => !arr || !arr.length || arr.indexOf(String(val)) > -1;
const PAID = /paid|cpc|ppc|display|cross-network|shopping|video|affiliates|audio/i;

/* ---------- "Came from": GA4's channel + source sorted into the buckets people ask for ----------
   Built on GA4's own session attribution (default channel group, then the source to tell
   Google Ads from Microsoft Ads and Meta / LinkedIn ads), so the numbers add up to GA4's. */
const FROM = ['Google Ads', 'Microsoft Ads', 'Social ads', 'Other paid', 'Organic search', 'Social', 'Direct', 'Referral', 'Email', 'AI assistants', 'Other'];
const GOOGLE = /(^|[^a-z])(google|youtube|gmail|dv360|doubleclick|googleads|adwords)([^a-z]|$)/i;
const MSFT = /bing|microsoft|msn|duckduckgo|yahoo/i;
const SOCIAL = /facebook|instagram|meta|^fb$|^ig$|^m\.facebook|linkedin|lnkd|tiktok|twitter|^t\.co$|^x$|x\.com|pinterest|snapchat|reddit|threads|youtube\.com\/social|nextdoor/i;
function cameFrom(channel, source){
  const ch = String(channel || ''), src = String(source || '').split(' / ')[0].trim().toLowerCase(), med = String(source || '').split(' / ')[1] || '';
  if (/^AI:/i.test(ch) || /ai assistant/i.test(ch)) return 'AI assistants';
  if (/^paid social$/i.test(ch)) return 'Social ads';
  if (/^(paid search|paid shopping|paid video|display|cross-network|paid other)$/i.test(ch) || (/^(cpc|ppc|paid|paidsearch)$/i.test(med) && src)){
    if (SOCIAL.test(src)) return 'Social ads';
    if (MSFT.test(src)) return 'Microsoft Ads';
    if (GOOGLE.test(src) || /^(cross-network|display|paid video|paid shopping)$/i.test(ch) || !src) return 'Google Ads';
    return 'Other paid';
  }
  if (/^organic (search|shopping|video)$/i.test(ch)) return 'Organic search';
  if (/^organic social$/i.test(ch)) return 'Social';
  if (/^direct$/i.test(ch)) return 'Direct';
  if (/^referral$/i.test(ch)) return 'Referral';
  if (/^email$/i.test(ch)) return 'Email';
  if (/^paid/i.test(ch)) return 'Other paid';
  return 'Other';
}
const fromOk = (ch, src, f) => !f.from || !f.from.length || f.from.indexOf(cameFrom(ch, src)) > -1;

const active = f => !!f && Object.keys(f).some(k => k === 'aa' ? Object.keys(f.aa || {}).some(x => (f.aa[x] || []).length) : Array.isArray(f[k]) ? f[k].length : !!String(f[k] || '').trim());

/* ---------- per source ---------- */
const BY = {
  g4(d, f){
    if (!d || typeof d !== 'object') return d;
    const o = Object.assign({}, d);
    /* traffic rows carry no source: Paid Search there counts as Google Ads */
    if (Array.isArray(d.traffic)) o.traffic = d.traffic.filter(r => inSet(r[1], f.ch) && fromOk(r[1], '', f));
    if (Array.isArray(d.conv)) o.conv = d.conv.filter(r => inSet(r[1], f.ch) && inSet(r[2], f.src) && inSet(r[3], f.ev) && textOk(r[4], f.page) && fromOk(r[1], r[2], f));
    if (Array.isArray(d.events)) o.events = d.events.filter(r => inSet(r[1], f.ch) && inSet(r[4], f.ev) && textOk(r[3], f.camp) && fromOk(r[1], r[2], f));
    return o;
  },
  pages(d, f){
    if (!d || !Array.isArray(d.pages)) return d;
    return Object.assign({}, d, {pages: d.pages.filter(r => textOk(r[0], f.page)), sitemap: Array.isArray(d.sitemap) ? d.sitemap.filter(p => textOk(p, f.page)) : d.sitemap});
  },
  gsc(d, f){
    if (!d || typeof d !== 'object') return d;
    const o = Object.assign({}, d);
    const byQ = !!(terms(f.q).length || terms(f.page).length);
    if (Array.isArray(d.queries)) o.queries = d.queries.filter(r => textOk(r[0], f.q) && textOk(r[5], f.page));
    if (Array.isArray(d.pages)) o.pages = d.pages.filter(r => textOk(r[0], f.page));
    if (Array.isArray(d.devices) && f.dev && f.dev.length) o.devices = d.devices.filter(r => inSet(r[0], f.dev));
    if (Array.isArray(d.countries) && f.ctry && f.ctry.length) o.countries = d.countries.filter(r => inSet(String(r[0]).toUpperCase(), f.ctry.map(x => String(x).toUpperCase())));
    if (byQ && Array.isArray(o.queries)){
      /* totals from the matching searches (Google's private searches can't be filtered, so they drop out) */
      let c = 0, i = 0, pw = 0;
      o.queries.forEach(r => { const ci = Number(r[1]) || 0, ii = Number(r[2]) || 0; c += ci; i += ii; pw += (Number(r[4]) || 0) * ii; });
      o.totals = Object.assign({}, d.totals || {}, {clicks: c, impressions: i, ctr: i ? Math.round(c / i * 1000) / 10 : 0, position: i ? Math.round(pw / i * 10) / 10 : 0, queries: o.queries.length});
      delete o.previous; delete o.hidden;
    }
    return o;
  },
  forms(d, f){
    if (!d || !Array.isArray(d.rows)) return d;
    return Object.assign({}, d, {rows: d.rows.filter(r => inSet(r.form, f.form) && inSet(r.channel, f.ch) && textOk(r.page || r.land, f.page) && textOk(r.campaign, f.camp))});
  },
  chan(d, f){
    if (!d || typeof d !== 'object') return d;
    const camp = terms(f.camp).length, o = {};
    Object.keys(d).forEach(src => {
      const accts = Array.isArray(d[src]) ? d[src].filter(a => inSet(a.name || a.id || '', f.acct)) : d[src];
      o[src] = !camp || !Array.isArray(accts) ? accts : accts.map(a => {
        const months = {};
        Object.keys(a.months || {}).forEach(m => {
          const mo = a.months[m] || {}, cps = (mo.campaigns || []).filter(cp => textOk(cp.name, f.camp));
          if (!(mo.campaigns || []).length){ months[m] = Object.assign({}, mo, {campaigns: []}); ['spend', 'clicks', 'impressions', 'conversions'].forEach(k => { if (k in mo) months[m][k] = 0; }); return; }
          const sum = {}; cps.forEach(cp => Object.keys(cp).forEach(k => { if (typeof cp[k] === 'number') sum[k] = (sum[k] || 0) + cp[k]; }));
          months[m] = Object.assign({}, mo, sum, {campaigns: cps});
          ['spend', 'clicks', 'impressions', 'conversions'].forEach(k => { if (!(k in sum) && k in mo) months[m][k] = 0; });
        });
        return Object.assign({}, a, {months, daily: []});
      });
    });
    return o;
  },
  kw(d, f){ return Array.isArray(d) ? d.filter(r => textOk(r.kw, f.kw) && inSet(r.loc, f.loc)) : d; },
  aa(d, f, it){
    const AA = window.EDGE_AA; if (!d || !d.months || !AA || !AA.sigOf || !f.aa) return d;
    const sig = AA.sigOf(it.cfg || {}), want = f.aa, keys = Object.keys(want).filter(k => (want[k] || []).length);
    if (!keys.length) return d;
    const months = {};
    Object.keys(d.months).forEach(m => {
      const mm = d.months[m] || {}, e = mm[sig];
      if (!e){ months[m] = mm; return; }
      const rows = (e.rows || []).filter(r => keys.every(k => want[k].indexOf(String(r[k])) > -1));
      months[m] = Object.assign({}, mm, {[sig]: {rows, totals: null}});
    });
    return Object.assign({}, d, {months});
  }
};
BY.formsc = BY.forms; BY.easyleads = BY.forms; BY.people = BY.forms;

function apply(it, D){
  const f = it && it.cfg && it.cfg.flt;
  if (!active(f) || !D) return D;
  const out = Object.assign({}, D);
  Object.keys(D).forEach(n => { if (BY[n] && D[n] != null){ try{ out[n] = BY[n](D[n], f, it); }catch(e){ console.warn('filter', n, e); } } });
  return out;
}

/* ---------- what can be filtered, for the editor ---------- */
const uniq = a => Array.from(new Set(a.filter(x => x != null && String(x).trim() !== '').map(String))).sort((x, y) => x.localeCompare(y));
function fields(it, D){
  const out = [], needs = Object.keys(D || {});
  const has = n => needs.indexOf(n) > -1 && D[n] != null;
  if (has('g4')){
    const g = D.g4 || {};
    const seen = new Set([].concat((g.conv || []).map(r => cameFrom(r[1], r[2])), (g.events || []).map(r => cameFrom(r[1], r[2])), (g.traffic || []).map(r => cameFrom(r[1], ''))));
    if (it.type !== 'aa' || aaFromOk(it.cfg)) out.push({k: 'from', l: 'Came from', t: 'set', o: FROM.filter(x => seen.has(x)), note: 'Where the visit that led to it came from, as GA4 records it' + ((g.events || []).length ? '.' : ' (key events only until the tracker update is in).')});
    if (it.type === 'aa') return out.concat(aaFields(it, D));
    out.push({k: 'ch', l: 'Channel', t: 'set', o: uniq([].concat((g.traffic || []).map(r => r[1]), (g.conv || []).map(r => r[1]))), paid: true});
    if ((g.conv || []).length){
      out.push({k: 'src', l: 'Source', t: 'set', o: uniq(g.conv.map(r => r[2]))});
      out.push({k: 'ev', l: 'Event', t: 'set', o: uniq([].concat(g.conv.map(r => r[3]), (g.events || []).map(r => r[4])))});
      out.push({k: 'page', l: 'Landing page', t: 'text', ph: '/services, /contact', note: 'Applies to conversions (GA4 sessions have no page).'});
    }
  }
  if (has('pages')) out.push({k: 'page', l: 'Page', t: 'text', ph: '/services, -/blog'});
  if (has('gsc')){
    const g = D.gsc || {};
    out.push({k: 'q', l: 'Search contains', t: 'text', ph: 'plumber, -jobs', note: 'Totals come from the matching searches.'});
    out.push({k: 'page', l: 'Page', t: 'text', ph: '/services'});
    if ((g.devices || []).length) out.push({k: 'dev', l: 'Device', t: 'set', o: uniq(g.devices.map(r => r[0]))});
    if ((g.countries || []).length) out.push({k: 'ctry', l: 'Country', t: 'set', o: uniq(g.countries.map(r => String(r[0]).toUpperCase()))});
  }
  ['forms', 'formsc', 'easyleads', 'people'].forEach(n => {
    if (!has(n) || out.some(x => x.k === 'form')) return;
    const rows = (D[n] && D[n].rows) || [];
    out.push({k: 'form', l: 'Form', t: 'set', o: uniq(rows.map(r => r.form))});
    if (!out.some(x => x.k === 'ch')) out.push({k: 'ch', l: 'Channel', t: 'set', o: uniq(rows.map(r => r.channel)), paid: true});
    if (!out.some(x => x.k === 'page')) out.push({k: 'page', l: 'Page', t: 'text', ph: '/contact'});
    out.push({k: 'camp', l: 'Campaign', t: 'text', ph: 'brand, spring'});
  });
  if (has('chan')){
    const accts = []; Object.keys(D.chan || {}).forEach(s => (Array.isArray(D.chan[s]) ? D.chan[s] : []).forEach(a => accts.push(a.name || a.id || '')));
    if (uniq(accts).length > 1) out.push({k: 'acct', l: 'Account', t: 'set', o: uniq(accts)});
    out.push({k: 'camp', l: 'Campaign contains', t: 'text', ph: 'brand, -remarketing', note: 'Month totals are added up from the matching campaigns.'});
  }
  if (has('kw')){
    out.push({k: 'kw', l: 'Keyword contains', t: 'text', ph: 'calgary, -jobs'});
    const locs = uniq((D.kw || []).map(r => r.loc)); if (locs.length > 1) out.push({k: 'loc', l: 'Location', t: 'set', o: locs});
  }
  return out.concat(aaFields(it, D));
}
/* Imported GA4 event widgets can be split by where the visit came from (from the tool's own GA4 data). */
function aaFromOk(cfg){
  cfg = cfg || {};
  if (!/google-analytics/.test(cfg.p || '')) return false;
  const evDim = cfg.dim && /event/i.test(cfg.dim), noDim = !cfg.dim || cfg.dim === 'date';
  return !!(evDim || (noDim && (cfg.f || []).some(x => /event|conversion|key_?event/i.test(x))));
}
function aaFields(it, D){
  const out = [];
  if (D && D.aa && it.type === 'aa' && window.EDGE_AA){
    const sig = EDGE_AA.sigOf(it.cfg || {}), vals = {};
    Object.keys((D.aa && D.aa.months) || {}).forEach(m => { const e = (D.aa.months[m] || {})[sig]; (e && e.rows || []).forEach(r => Object.keys(r).forEach(k => { if (typeof r[k] === 'string' && k !== 'date' && !/(_id$|^id$|url|link|image|picture|comment|message|text|title_full)/.test(k)) (vals[k] = vals[k] || new Set()).add(r[k]); })); });
    Object.keys(vals).forEach(k => { const o = Array.from(vals[k]); if (o.length > 1 && o.length <= 200) out.push({k: 'aa.' + k, l: (EDGE_AA.label ? EDGE_AA.label(k) : k), t: 'set', o: uniq(o), paid: /channel|medium|source/.test(k)}); });
  }
  return out;
}
/* A short line describing a filter: "Paid Search · /services". */
function summary(f){
  if (!active(f)) return '';
  const parts = [];
  ['from', 'ch', 'src', 'ev', 'dev', 'ctry', 'form', 'acct', 'loc'].forEach(k => { if ((f[k] || []).length) parts.push(f[k].length > 2 ? f[k].slice(0, 2).join(', ') + ' +' + (f[k].length - 2) : f[k].join(', ')); });
  ['page', 'q', 'camp', 'kw'].forEach(k => { if (terms(f[k]).length) parts.push(String(f[k]).trim()); });
  Object.keys(f.aa || {}).forEach(k => { const v = f.aa[k] || []; if (v.length) parts.push(v.length > 2 ? v.slice(0, 2).join(', ') + ' +' + (v.length - 2) : v.join(', ')); });
  return parts.join(' · ');
}
window.EDGE_wfilter = {apply, fields, summary, active, PAID, textOk, cameFrom, FROM, aaFromOk};
})();
