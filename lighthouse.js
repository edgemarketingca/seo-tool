/* ==========================================================================
   LIGHTHOUSE: Google PageSpeed Insights in the reports, from our own data.

   Three widgets read Google's free PageSpeed Insights API (the same Lighthouse
   run AgencyAnalytics' "Google PageSpeed" integration shows) for the client's
   website:
     lh_scores   Performance, Accessibility, Best practices and SEO, out of 100
     lh_vitals   Core Web Vitals: real-visitor numbers from Chrome when Google
                 has them, otherwise the lab run (LCP, INP / TBT, CLS, FCP, SI)
     lh_audits   What would make the site faster, biggest saving first
   Imported AgencyAnalytics PageSpeed widgets (provider google-page-speed-v-1)
   also fall back to this when the month has no saved numbers (aa-mirror.js).

   No sign-in. A run takes 10 to 30 seconds, so each result is kept in this
   browser for 12 hours. An optional API key (settings.psiKey) lifts Google's
   anonymous rate limit.
   ========================================================================== */
(function () {
'use strict';
const ER = window.EdgeReports; if (!ER || !ER.W) return;
const W = ER.W;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const normDomain = v => String(v || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[\/?#:]/)[0];
const KEEP = 12 * 3600 * 1000;
const inflight = {};

function key(){ try{ return (window.state && state.settings && state.settings.psiKey) || ''; }catch(e){ return ''; } }
function cacheGet(k){ try{ const o = JSON.parse(localStorage.getItem(k) || 'null'); return o && Date.now() - o.at < KEEP ? o : null; }catch(e){ return null; } }
function cacheSet(k, v){ try{ localStorage.setItem(k, JSON.stringify({at: Date.now(), v})); }catch(e){} }

/* Only what the widgets show is kept: a run's full JSON is several hundred KB. */
function slim(j){
  const lr = j.lighthouseResult || {}, cats = lr.categories || {}, au = lr.audits || {};
  const sc = k => cats[k] && cats[k].score != null ? Math.round(cats[k].score * 100) : null;
  const a = k => au[k] ? {v: au[k].numericValue, d: au[k].displayValue || '', s: au[k].score} : null;
  const field = {}; const le = (j.loadingExperience && j.loadingExperience.metrics) || {};
  [['LARGEST_CONTENTFUL_PAINT_MS', 'lcp'], ['INTERACTION_TO_NEXT_PAINT', 'inp'], ['CUMULATIVE_LAYOUT_SHIFT_SCORE', 'cls'], ['FIRST_CONTENTFUL_PAINT_MS', 'fcp'], ['EXPERIMENTAL_TIME_TO_FIRST_BYTE', 'ttfb']].forEach(([g, k]) => {
    if (le[g]) field[k] = {p: le[g].percentile, c: le[g].category};
  });
  const opps = Object.keys(au).map(k => au[k]).filter(x => x && x.details && x.details.type === 'opportunity' && x.score != null && x.score < 0.9)
    .map(x => ({t: x.title, d: x.displayValue || '', ms: (x.details && x.details.overallSavingsMs) || 0, s: x.score}))
    .sort((p, q) => q.ms - p.ms).slice(0, 10);
  const diags = Object.keys(au).map(k => au[k]).filter(x => x && x.details && x.details.type === 'table' && x.score != null && x.score < 0.5 && x.scoreDisplayMode !== 'informative')
    .map(x => ({t: x.title, d: x.displayValue || '', ms: 0, s: x.score})).slice(0, 6);
  return {
    url: lr.finalUrl || lr.requestedUrl || j.id || '', at: Date.parse(lr.fetchTime || '') || Date.now(),
    scores: {performance: sc('performance'), accessibility: sc('accessibility'), best_practices: sc('best-practices'), seo: sc('seo')},
    lab: {fcp: a('first-contentful-paint'), lcp: a('largest-contentful-paint'), tbt: a('total-blocking-time'), cls: a('cumulative-layout-shift'), si: a('speed-index'), tti: a('interactive')},
    field, fieldOrigin: !!(j.loadingExperience && j.loadingExperience.origin_fallback), opps: opps.concat(diags).slice(0, 12)
  };
}

/* One PageSpeed run for a site and device ('mobile' or 'desktop'), shared by every widget asking. */
function run(site, strategy, fresh){
  const dom = normDomain(site); if (!dom || dom.indexOf('.') < 0) return Promise.reject(new Error('Add this client’s website first.'));
  strategy = strategy === 'desktop' ? 'desktop' : 'mobile';
  const ck = 'psi:' + dom + ':' + strategy;
  if (!fresh){ const had = cacheGet(ck); if (had) return Promise.resolve(had.v); }
  if (inflight[ck]) return inflight[ck];
  const q = ['url=' + encodeURIComponent('https://' + dom + '/'), 'strategy=' + strategy].concat(['performance', 'accessibility', 'best-practices', 'seo'].map(c => 'category=' + c));
  if (key()) q.push('key=' + encodeURIComponent(key()));
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const to = ac ? setTimeout(() => ac.abort(), 90000) : 0;
  const p = fetch('https://www.googleapis.com/pagespeedonline/v5/runPagespeed?' + q.join('&'), ac ? {signal: ac.signal} : {})
    .then(r => r.json().then(j => {
      if (!r.ok || j.error){
        const m = (j.error && j.error.message) || ('HTTP ' + r.status);
        throw new Error(/quota|rate/i.test(m) ? 'Google’s PageSpeed limit for now was reached. It refills within a minute or two.' : /unable|FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT/i.test(m) ? 'Google couldn’t load ' + dom + ' to test it.' : 'PageSpeed: ' + m);
      }
      const v = slim(j); cacheSet(ck, v); return v;
    }))
    .catch(e => { if (e && e.name === 'AbortError') throw new Error('PageSpeed took too long. Try again in a moment.'); throw e; })
    .finally(() => { clearTimeout(to); delete inflight[ck]; });
  inflight[ck] = p;
  return p;
}
window.EDGE_PSI = {run, slim};

/* ---------- drawing ---------- */
const col = s => s == null ? '#C9D2D6' : s >= 90 ? '#0CCE6B' : s >= 50 ? '#FFA400' : '#FF4E42';
const ring = (s, label) => {
  const C = 2 * Math.PI * 40, p = s == null ? 0 : s / 100;
  return '<div class="lh-ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="' + col(s) + '" stroke-opacity=".14" stroke-width="9"/><circle cx="50" cy="50" r="40" fill="none" stroke="' + col(s) + '" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + (C * p).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 50 50)" class="lh-arc"/></svg><b style="color:' + col(s) + '">' + (s == null ? '—' : s) + '</b><span>' + esc(label) + '</span></div>';
};
const RATE = {FAST: 'good', AVERAGE: 'ok', SLOW: 'poor'};
const labRate = (k, v) => { if (v == null) return ''; const T = {lcp: [2500, 4000], fcp: [1800, 3000], tbt: [200, 600], cls: [0.1, 0.25], si: [3400, 5800], inp: [200, 500], ttfb: [800, 1800]}[k]; if (!T) return ''; return v <= T[0] ? 'good' : v <= T[1] ? 'ok' : 'poor'; };
const fmtMs = v => v == null ? '—' : v >= 1000 ? (v / 1000).toFixed(1) + ' s' : Math.round(v) + ' ms';
function shell(h, cfg, title, body, d){
  const strat = cfg.strategy === 'desktop' ? 'desktop' : 'mobile';
  h.innerHTML = '<div class="lh"><div class="lh-h"><span class="lh-t">' + esc(title) + '</span><span class="lh-dev">' + (strat === 'desktop' ? 'Desktop' : 'Mobile') + (d && d.at ? ' · tested ' + esc(new Date(d.at).toLocaleDateString('en-CA', {month: 'short', day: 'numeric'})) : '') + '</span></div>' + body + '</div>';
}
function withRun(h, ctx, it, title, draw){
  const cfg = it.cfg || {};
  const site = ctx.domain || '';
  const had = (() => { try{ const dom = normDomain(site); const o = JSON.parse(localStorage.getItem('psi:' + dom + ':' + (cfg.strategy === 'desktop' ? 'desktop' : 'mobile')) || 'null'); return o && o.v; }catch(e){ return null; } })();
  if (had) shell(h, cfg, title, draw(had), had);
  else shell(h, cfg, title, '<div class="lh-wait"><span class="aiv-spin"></span><small>Running Lighthouse on ' + esc(normDomain(site) || 'the site') + '… this takes about 20 seconds.</small></div>');
  if (had && Date.now() - (had.at || 0) < KEEP) return;
  run(site, cfg.strategy).then(d => { if (h.isConnected) shell(h, cfg, title, draw(d), d); }, e => { if (h.isConnected && !had) shell(h, cfg, title, '<div class="lh-err">' + esc(e.message || String(e)) + ' <button type="button" class="rp-retry" data-lhr>Try again</button></div>'); const b = h.querySelector('[data-lhr]'); if (b) b.onclick = () => { run(site, cfg.strategy, true).then(d => { if (h.isConnected) shell(h, cfg, title, draw(d), d); }, () => {}); h.querySelector('.lh-err').innerHTML = '<span class="aiv-spin"></span>'; }; });
}

const FORM = it => { const v = (it.cfg && it.cfg.strategy) === 'desktop' ? 'desktop' : 'mobile'; return '<label>Device</label><select data-c="strategy"><option value="mobile"' + (v === 'mobile' ? ' selected' : '') + '>Mobile</option><option value="desktop"' + (v === 'desktop' ? ' selected' : '') + '>Desktop</option></select>'; };
W.lh_scores = {g: 'lh', t: 'Lighthouse scores', d: 'Google Lighthouse (PageSpeed Insights) scores out of 100 for the client’s website: Performance, Accessibility, Best practices and SEO. Mobile or desktop.', size: 'l', needs: [], src: ['google'], plain: true, ownHead: true, form: FORM, h0: 300,
  render(h, ctx, it){ withRun(h, ctx, it, (it.cfg && it.cfg.title) || 'Lighthouse scores', d => '<div class="lh-rings">' + ring(d.scores.performance, 'Performance') + ring(d.scores.accessibility, 'Accessibility') + ring(d.scores.best_practices, 'Best practices') + ring(d.scores.seo, 'SEO') + '</div>'); }};
W.lh_vitals = {g: 'lh', t: 'Core Web Vitals', d: 'How fast the site feels: Largest Contentful Paint, Interaction to Next Paint, Cumulative Layout Shift and more, from real Chrome visitors when Google has enough of them, otherwise from the Lighthouse test.', size: 'xl', needs: [], src: ['google'], plain: true, ownHead: true, form: FORM, h0: 260,
  render(h, ctx, it){ withRun(h, ctx, it, (it.cfg && it.cfg.title) || 'Core Web Vitals', d => {
    const F = d.field || {}, L = d.lab || {}, real = !!(F.lcp || F.inp || F.cls);
    const card = (lab, k, val, rate, note) => '<div class="lh-v ' + rate + '"><small>' + lab + '</small><b>' + esc(val) + '</b><span>' + note + '</span></div>';
    const cards = real ? [
      card('Largest Contentful Paint', 'lcp', F.lcp ? fmtMs(F.lcp.p) : '—', F.lcp ? RATE[F.lcp.c] || '' : '', 'main content shows'),
      card('Interaction to Next Paint', 'inp', F.inp ? fmtMs(F.inp.p) : '—', F.inp ? RATE[F.inp.c] || '' : '', 'reacts to a tap or click'),
      card('Cumulative Layout Shift', 'cls', F.cls ? (F.cls.p / 100).toFixed(2) : '—', F.cls ? RATE[F.cls.c] || '' : '', 'page stays put'),
      card('First Contentful Paint', 'fcp', F.fcp ? fmtMs(F.fcp.p) : '—', F.fcp ? RATE[F.fcp.c] || '' : '', 'first thing appears')]
      : [
      card('Largest Contentful Paint', 'lcp', L.lcp ? fmtMs(L.lcp.v) : '—', labRate('lcp', L.lcp && L.lcp.v), 'main content shows'),
      card('Total Blocking Time', 'tbt', L.tbt ? fmtMs(L.tbt.v) : '—', labRate('tbt', L.tbt && L.tbt.v), 'busy, can’t respond'),
      card('Cumulative Layout Shift', 'cls', L.cls ? Number(L.cls.v).toFixed(2) : '—', labRate('cls', L.cls && L.cls.v), 'page stays put'),
      card('First Contentful Paint', 'fcp', L.fcp ? fmtMs(L.fcp.v) : '—', labRate('fcp', L.fcp && L.fcp.v), 'first thing appears'),
      card('Speed Index', 'si', L.si ? fmtMs(L.si.v) : '—', labRate('si', L.si && L.si.v), 'how quickly it fills in')];
    return '<div class="lh-vs">' + cards.join('') + '</div><div class="lh-src">' + (real ? 'Real Chrome visitors over the last 28 days' + (d.fieldOrigin ? ' (whole site)' : '') : 'Lighthouse test run (Google has too few real visits for this site to report them)') + '</div>';
  }); }};
W.lh_audits = {g: 'lh', t: 'What would make the site faster', d: 'Lighthouse’s list of fixes for the client’s website, the biggest time saving first.', size: 'l', needs: [], src: ['google'], plain: true, ownHead: true, form: FORM, h0: 380,
  render(h, ctx, it){ withRun(h, ctx, it, (it.cfg && it.cfg.title) || 'What would make the site faster', d => (d.opps || []).length
    ? '<table class="lh-tbl"><thead><tr><th>Fix</th><th class="n">Saves</th></tr></thead><tbody>' + d.opps.map(o => '<tr><td><i style="background:' + col(Math.round((o.s || 0) * 100)) + '"></i>' + esc(o.t) + '</td><td class="n">' + esc(o.ms ? fmtMs(o.ms) : o.d || '') + '</td></tr>').join('') + '</tbody></table>'
    : '<div class="lh-ok">Nothing big left to fix. Lighthouse found no opportunities worth flagging.</div>'); }};

/* ---------- AgencyAnalytics PageSpeed widgets, live ---------- */
/* Field names vary by widget; each is matched by what it measures. */
function aaRows(cfg, d){
  const pick = f => {
    const s = String(f).toLowerCase();
    if (/perf/.test(s)) return d.scores.performance;
    if (/access/.test(s)) return d.scores.accessibility;
    if (/best/.test(s)) return d.scores.best_practices;
    if (/seo/.test(s)) return d.scores.seo;
    const L = d.lab || {}, sec = x => x && x.v != null ? x.v / 1000 : null;
    if (/largest|lcp/.test(s)) return sec(L.lcp);
    if (/first_contentful|fcp/.test(s)) return sec(L.fcp);
    if (/blocking|tbt/.test(s)) return L.tbt ? L.tbt.v : null;
    if (/layout|cls/.test(s)) return L.cls ? L.cls.v : null;
    if (/speed_index|speedindex/.test(s)) return sec(L.si);
    if (/interactive|tti/.test(s)) return sec(L.tti);
    return null;
  };
  const row = {}; (cfg.f || []).forEach(f => { const v = pick(f); if (v != null) row[f] = v; });
  if (!Object.keys(row).length) return null;
  row.date = new Date(d.at || Date.now()).toISOString().slice(0, 10);
  return {rows: [row], totals: Object.assign({}, row)};
}
window.EDGE_PSI.aaRows = aaRows;

/* ---------- styles ---------- */
if (!document.getElementById('lhCss')){
  const st = document.createElement('style'); st.id = 'lhCss';
  st.textContent = `
.lh{display:flex;flex-direction:column;height:100%;min-height:0;font-family:var(--ui,Geist,Inter,sans-serif)}
.lh-h{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:12px}
.lh-t{font-weight:600;font-size:calc(14px * var(--t,1));color:#171614}
.lh-dev{font-size:11.5px;color:#8B9096;white-space:nowrap}
.lh-rings{flex:1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;align-items:center}
.lh-ring{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0}
.lh-ring svg{width:min(112px,100%);aspect-ratio:1;display:block}
.lh-arc{animation:lhArc 1.1s cubic-bezier(.2,.8,.2,1) both}
@keyframes lhArc{from{stroke-dasharray:0 999}}
.lh-ring b{position:absolute;top:0;left:0;right:0;aspect-ratio:1;max-width:112px;margin:0 auto;display:grid;place-items:center;font:700 calc(26px * var(--t,1))/1 var(--ui,Geist,Inter,sans-serif);letter-spacing:-.03em}
.lh-ring span{font-size:12px;color:#55606A;text-align:center}
.lh-vs{flex:1;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.lh-v{border-radius:12px;padding:12px 14px;background:#F7F8F9;border-left:4px solid #C9D2D6;display:flex;flex-direction:column;gap:3px;min-width:0}
.lh-v.good{border-left-color:#0CCE6B}.lh-v.ok{border-left-color:#FFA400}.lh-v.poor{border-left-color:#FF4E42}
.lh-v small{font-size:11.5px;color:#55606A;font-weight:600}
.lh-v b{font:700 calc(24px * var(--t,1))/1.1 var(--ui,Geist,Inter,sans-serif);letter-spacing:-.02em;color:#171614}
.lh-v span{font-size:11px;color:#8B9096}
.lh-src{margin-top:10px;font-size:11px;color:#8B9096}
.lh-tbl{width:100%;border-collapse:collapse;font-size:12.5px}
.lh-tbl th{text-align:left;font-size:11px;color:#8B9096;font-weight:600;padding:6px 8px;border-bottom:1px solid #ECEDEE}
.lh-tbl td{padding:8px;border-bottom:1px solid #F2F3F5;color:#222A30}
.lh-tbl td i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:8px;vertical-align:1px}
.lh-tbl .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.lh-wait,.lh-err,.lh-ok{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;font-size:12.5px;color:#8B9096;padding:20px}
.lh-err{color:#b04a3c}
@media (max-width:640px){.lh-rings{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;
  document.head.appendChild(st);
}
})();
