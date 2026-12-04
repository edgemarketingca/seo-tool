/* ==========================================================================
   AA MIRROR: the Reporting section's AgencyAnalytics mirror and importer.

   1. The "aa" widget. One widget type that draws any AgencyAnalytics report
      widget from its own definition (provider, asset, fields, dimension, sort,
      limit, chart type, title), the way AgencyAnalytics draws it: a number, a
      donut, a line or area chart, a column chart, a funnel, ranked bars, a
      gauge or a table. Imported reports keep every page, widget, width, height
      and title, so they read exactly as they did in AgencyAnalytics.

   2. Where its numbers come from, in this order:
        • the AgencyAnalytics numbers saved with the client, by month
          (users/{uid}/edgeAAData/{clientId}; filled by the import and by the
          monthly read in Chrome, tools/aa-export.js), exactly the numbers
          AgencyAnalytics showed;
        • for Google Analytics widgets with no saved month (e.g. a month after
          the switch), the tool's own live GA4 data (users by day and by
          channel, key events), so those widgets keep working on their own.
      A published link carries the months it shows (doc.aa), never logins.

   3. Reporting › Import from AgencyAnalytics. Paste the export, check how each
      AgencyAnalytics client matches an EDGE client (website first, then name),
      and import: each client's report pages and widgets, its monthly email
      (recipients, subject, message) set up PAUSED so nobody gets a second
      email while AgencyAnalytics still sends, and its numbers. Anything a
      client report already had is kept as a backup and can be put back
      ("Undo import"). Nothing is published by the import.

   Loaded by index.html (tool) and client-report.html (public link) after
   reports.js. On the public page only part 1 runs.
   ========================================================================== */
(function () {
'use strict';
const ER = window.EdgeReports;
if (!ER || !ER.W) return;
const W = ER.W;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
const isTool = typeof state !== 'undefined' && !!document.getElementById('appShell') && !(typeof isPublicView === 'function' && isPublicView());

/* ---------- the widget's identity: the same signature the export uses ---------- */
const sigOf = cfg => [cfg.p, cfg.a, (cfg.f || []).slice().sort().join(','), cfg.dim || '', cfg.sm || '', cfg.sd || '', cfg.lim || ''].join('|');

/* ---------- look ---------- */
const PAL = ['#5CBAE6', '#B6D957', '#FAC364', '#8CD3FF', '#D998CB', '#F2D54B', '#9DB4C4', '#E8A87C', '#7FC8A9', '#C3A6E6'];
const LINE = ['#171614', '#5CBAE6', '#B6D957', '#FAC364', '#D998CB', '#7FC8A9'];
const LOGO = {'google-analytics-4': 'analytics.google.com', googleadwords: 'ads.google.com', 'google-my-business': 'business.google.com', 'facebook-ads': 'facebook.com', facebook: 'facebook.com',
  instagram: 'instagram.com', 'linked-in': 'linkedin.com', 'linked-in-ads': 'linkedin.com', 'high-level': 'gohighlevel.com', highLevel: 'gohighlevel.com', youtube: 'youtube.com', 'tiktok-v-1': 'tiktok.com',
  'clarity-v1': 'clarity.microsoft.com', 'google-page-speed-v-1': 'pagespeed.web.dev', 'agency-analytics-auditor-4': 'web.dev', 'agency-analytics-rank-tracker-v1': 'google.com', 'google-search-console': 'search.google.com'};
const SRC_NAME = {'google-analytics-4': 'Google Analytics', googleadwords: 'Google Ads', 'google-my-business': 'Google Business Profile', 'facebook-ads': 'Meta Ads', facebook: 'Facebook', instagram: 'Instagram',
  'linked-in': 'LinkedIn', 'linked-in-ads': 'LinkedIn Ads', 'high-level': 'HighLevel', highLevel: 'HighLevel', youtube: 'YouTube', 'tiktok-v-1': 'TikTok', 'clarity-v1': 'Microsoft Clarity',
  'google-page-speed-v-1': 'Google PageSpeed', 'agency-analytics-auditor-4': 'Site Auditor', 'agency-analytics-rank-tracker-v1': 'Rank Tracker'};
const favicon = d => 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(d) + '&sz=64';
const logoImg = p => LOGO[p] ? '<img class="aam-logo" alt="" src="' + favicon(LOGO[p]) + '" width="16" height="16" referrerpolicy="no-referrer" onerror="this.remove()">' : '';

/* Field names as people read them. */
const LABEL = {total_users: 'Users', new_users: 'New Users', sessions: 'Sessions', event_count: 'Event Count', event_name: 'Event', source_medium: 'Source / Medium', device_category: 'Device', user_type: 'User Type',
  channel: 'Channel', age_bracket: 'Age', impressions: 'Impressions', clicks: 'Clicks', conversions: 'Conversions', cost: 'Cost', ctr: 'CTR', avg_cpc: 'Avg. CPC', cost_per_conv: 'Cost / Conv.',
  conversion_rate: 'Conv. Rate', phone_calls: 'Phone Calls', campaign: 'Campaign', ad_group: 'Ad Group', keyword: 'Keyword', keyword_match_type: 'Match Type', conversion_name: 'Conversion Name', ad: 'Ad',
  interactions: 'Interactions', call_clicks: 'Calls', website_clicks: 'Website Clicks', direction_requests: 'Directions', impression_type: 'Impression Type', average_rating: 'Average Rating', reviews: 'Reviews',
  author: 'Author', comment: 'Comment', rating: 'Rating', reply_count: 'Replies', contacts: 'Contacts', tags: 'Tags', contact_name: 'Contact', date_added: 'Date Added', source: 'Source',
  delivered: 'Delivered', opened: 'Opened', open_rate: 'Open Rate', replied: 'Replied', unsubscribed: 'Unsubscribed', clicked: 'Clicked', open: 'Open', won: 'Won', lost: 'Lost', abandoned: 'Abandoned',
  page_follows: 'Page Follows', posts: 'Posts', page_post_engagements: 'Post Engagements', followers: 'Followers', engagement: 'Engagement', engagement_type: 'Engagement Type', social_actions: 'Social Actions',
  industry: 'Industry', reach: 'Reach', amount_spent: 'Amount Spent', link_clicks: 'Link Clicks', leads: 'Leads', score: 'Score', seo_score: 'SEO Score', views: 'Views', subscribers: 'Subscribers'};
const label = k => LABEL[k] || String(k || '').replace(/_/g, ' ').replace(/\b[a-z]/g, m => m.toUpperCase());
/* Values: snake_case and AgencyAnalytics' lower-case categories (desktop, mobile, returning…) read as words. */
const ENUM_DIMS = /^(device_category|user_type|impression_type|engagement_type|keyword_match_type|ad_type|network|status|gender)$/;
const prettyVal = (v, dim) => /^[a-z]+(_[a-z]+)+$/.test(String(v)) ? label(v) : ENUM_DIMS.test(dim || '') && /^[a-z]/.test(String(v)) ? String(v).replace(/\b[a-z]/g, m => m.toUpperCase()) : String(v == null || v === '' ? '(not set)' : v);
const MONEY = /^(cost|avg_cpc|cost_per_conv|amount_spent|cpm|cpp|cost_per_|spend|revenue|value)/;
const RATE = /(^ctr$|_rate$|^unique_ctr$|percent)/;
const AVG = /(^ctr$|_rate$|^avg_|^average_|^cost_per_|^frequency$|^score$|^seo_score$|_score$)/;
/* AgencyAnalytics' number formats: currency with cents, rates as percentages, ratings with one decimal. */
function fmtVal(k, v, cur){
  v = num(v);
  if (MONEY.test(k)) return (cur && cur !== 'CAD' && cur !== 'USD' ? cur + ' ' : '$') + v.toLocaleString('en-CA', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  if (RATE.test(k)) return (Math.round(v * 100) / 100).toFixed(2) + '%';
  if (/^average_rating$/.test(k)) return (Math.round(v * 10) / 10).toLocaleString('en-CA');
  if (Math.abs(v - Math.round(v)) > 0.001) return (Math.round(v * 100) / 100).toLocaleString('en-CA');
  return Math.round(v).toLocaleString('en-CA');
}
/* A total: AgencyAnalytics' own total when it sent one, else rows added up (averaged for rates). */
function totalOf(d, k){
  if (!d) return null;
  const t = d.totals && d.totals[k];
  if (t && t.value != null && t.status !== 'error') return num(t.value);
  const rows = (d.rows || []).filter(r => r && r[k] != null);
  if (!rows.length) return null;
  const s = rows.reduce((a, r) => a + num(r[k]), 0);
  return AVG.test(k) ? s / rows.length : s;
}

/* ---------- which month a widget shows ---------- */
const monthOf = R => { const a = String(R && R.since || '').slice(0, 7), b = String(R && R.end || '').slice(0, 7); return a && a === b ? a : ''; };
const prevMonth = m => { const d = new Date(m + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
const monthName = m => new Date(m + '-15T12:00:00Z').toLocaleDateString('en-CA', {month: 'long', year: 'numeric', timeZone: 'UTC'});

/* ---------- live GA4 fallback (the tool's own data) ---------- */
/* Users by day and by channel, key events by day and by name: the GA4 widgets the tool can draw on its own. */
function g4Live(cfg, g4, R){
  if (!g4 || !Array.isArray(g4.traffic) || cfg.p !== 'google-analytics-4') return null;
  const inR = d => d >= R.since && d <= R.end;
  const t = g4.traffic.filter(r => inR(r[0])), cv = (g4.conv || []).filter(r => inR(r[0]));
  const f = (cfg.f || []).filter(x => x !== 'date' && x !== 'field_status');
  const dim = cfg.dim;
  const roll = (rows, kf, vi, key) => { const m = {}; rows.forEach(r => { const k = kf(r); m[k] = (m[k] || 0) + num(r[vi]); }); return Object.keys(m).map(k => ({[key]: k, _v: m[k]})); };
  if (cfg.a === 'traffic-analytics' && f.indexOf('total_users') > -1){
    if (dim === 'date') return {rows: roll(t, r => r[0], 4, 'date').map(x => ({date: x.date, total_users: x._v})), live: true};
    if (dim === 'channel') return {rows: roll(t, r => String(r[1]).replace(/^AI: .*/, 'Referral'), 4, 'channel').map(x => ({channel: x.channel, total_users: x._v})), live: true};
    if (!dim) return {rows: [{total_users: t.reduce((a, r) => a + num(r[4]), 0)}], live: true};
  }
  return null;
}

/* ---------- drawing ---------- */
function head(cfg, total){
  return '<div class="aam-h">' + (cfg.logo !== false ? logoImg(cfg.p) : '') + '<span class="aam-t">' + esc(cfg.title || label((cfg.f || []).filter(x => x !== 'date' && x !== 'field_status')[0])) + '</span>' +
    (total != null ? '<b class="aam-tot">' + esc(total) + '</b>' : '') + '</div>';
}
/* The change from the month before, only when the AgencyAnalytics report showed it ("Date comparison"), as it showed it: a percentage or the difference. */
function deltaHtml(cur, prev, k, cfg){
  const mode = cfg && cfg.cmp;
  if (!mode || cur == null || prev == null) return '';
  const diff = cur - prev, better = /^(cost_per|avg_cpc|cost$|unsubscribed|lost|abandoned)/.test(k) ? diff < 0 : diff > 0;
  if (mode === 'abs'){
    if (Math.abs(diff) < 1e-9) return '<span class="aam-d flat">0</span>';
    return '<span class="aam-d ' + (better ? 'up' : 'down') + '">' + (diff > 0 ? '▲ ' : '▼ ') + esc(fmtVal(k, Math.abs(diff), cfg.cur)) + '</span>';
  }
  if (!prev) return '';
  const p = diff / Math.abs(prev) * 100;
  if (!isFinite(p) || Math.abs(p) < 0.05) return '<span class="aam-d flat">0%</span>';
  return '<span class="aam-d ' + (better ? 'up' : 'down') + '">' + (p > 0 ? '▲ ' : '▼ ') + Math.abs(p).toFixed(Math.abs(p) < 10 ? 1 : 0) + '%</span>';
}
function drawStat(h, cfg, d, pd){
  const k = cfg.metric || (cfg.f || []).filter(x => x !== 'date' && x !== 'field_status' && !/_id$/.test(x)).pop();
  const v = totalOf(d, k);
  h.innerHTML = head(cfg) + '<div class="aam-stat"><div class="aam-big">' + (v == null ? '—' : esc(fmtVal(k, v, cfg.cur))) + '</div>' + deltaHtml(v, totalOf(pd, k), k, cfg) + '</div>';
}
function seriesByDate(d, k){ const m = {}; (d && d.rows || []).forEach(r => { const day = String(r.date || '').slice(0, 10); if (day) m[day] = (m[day] || 0) + num(r[k]); }); return m; }
/* Line, area or column chart: one series per metric, AgencyAnalytics' colours (the first black). */
function drawTime(h, cfg, d, kind){
  const ks = (cfg.metrics && cfg.metrics.length ? cfg.metrics : (cfg.f || []).filter(x => x !== 'date' && x !== 'field_status')).slice(0, 4);
  const series = ks.map(k => seriesByDate(d, k));
  const days = [...new Set(series.flatMap(s => Object.keys(s)))].sort();
  const tot = ks.length === 1 ? totalOf(d, ks[0]) : null;
  if (!days.length){ h.innerHTML = head(cfg) + '<div class="aam-empty">No data for this period.</div>'; return; }
  const Wd = 640, Ht = 220, L = 44, B = 26, T = 10, Rr = 10;
  const mx = Math.max(1, ...series.flatMap(s => days.map(x => s[x] || 0)));
  const nice = (() => { const p = Math.pow(10, Math.floor(Math.log10(mx))); const n = Math.ceil(mx / p); return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; })();
  const X = i => L + (days.length === 1 ? (Wd - L - Rr) / 2 : i / (days.length - 1) * (Wd - L - Rr)), Y = v => T + (1 - v / nice) * (Ht - T - B);
  let g = '';
  for (let i = 0; i <= 4; i++){ const v = nice * i / 4, y = Y(v); g += '<line x1="' + L + '" x2="' + (Wd - Rr) + '" y1="' + y + '" y2="' + y + '" stroke="#ECEDEE"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="10" fill="#8B9096">' + esc(fmtVal(ks[0], v).replace(/\.00(%?)$/, '$1')) + '</text>'; }
  const step = Math.max(1, Math.ceil(days.length / 8));
  days.forEach((x, i) => { if (i % step === 0) g += '<text x="' + X(i) + '" y="' + (Ht - 8) + '" text-anchor="middle" font-size="10" fill="#8B9096">' + esc(new Date(x + 'T12:00:00Z').toLocaleDateString('en-CA', {day: 'numeric', month: 'short', timeZone: 'UTC'})) + '</text>'; });
  series.forEach((s, j) => {
    const col = LINE[j % LINE.length];
    if (kind === 'column'){
      const bw = Math.max(2, (Wd - L - Rr) / days.length / ks.length * 0.7);
      days.forEach((x, i) => { const v = s[x] || 0; g += '<rect x="' + (X(i) - bw * ks.length / 2 + j * bw) + '" y="' + Y(v) + '" width="' + bw + '" height="' + (Y(0) - Y(v)) + '" fill="' + col + '"><title>' + esc(x + ' · ' + label(ks[j]) + ': ' + fmtVal(ks[j], v)) + '</title></rect>'; });
    } else {
      const pts = days.map((x, i) => X(i).toFixed(1) + ',' + Y(s[x] || 0).toFixed(1));
      if (kind === 'area') g += '<polygon points="' + X(0) + ',' + Y(0) + ' ' + pts.join(' ') + ' ' + X(days.length - 1) + ',' + Y(0) + '" fill="' + col + '" fill-opacity=".14"/>';
      g += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      days.forEach((x, i) => { g += '<circle cx="' + X(i) + '" cy="' + Y(s[x] || 0) + '" r="7" fill="transparent"><title>' + esc(x + ' · ' + label(ks[j]) + ': ' + fmtVal(ks[j], s[x] || 0)) + '</title></circle>'; });
    }
  });
  const legend = ks.length > 1 ? '<div class="aam-leg">' + ks.map((k, j) => '<span><i style="background:' + LINE[j % LINE.length] + '"></i>' + esc(label(k)) + '</span>').join('') + '</div>' : '';
  h.innerHTML = head(cfg, tot != null ? fmtVal(ks[0], tot) : null) + '<svg class="aam-chart" viewBox="0 0 ' + Wd + ' ' + Ht + '" preserveAspectRatio="none" role="img" aria-label="' + esc(cfg.title || '') + '">' + g + '</svg>' + legend;
}
function itemsOf(d, cfg){
  const k = cfg.metric || (cfg.f || []).filter(x => x !== cfg.dim && x !== 'date' && x !== 'field_status' && !/_id$|^id$/.test(x)).pop();
  const m = {};
  (d && d.rows || []).forEach(r => { const lab = prettyVal(r[cfg.dim], cfg.dim); m[lab] = (m[lab] || 0) + num(r[k]); });
  return {k, items: Object.keys(m).map(l => ({label: l, n: m[l]})).filter(x => x.n > 0).sort((a, b) => b.n - a.n)};
}
function drawPie(h, cfg, d){
  const {k, items} = itemsOf(d, cfg);
  if (!items.length){ h.innerHTML = head(cfg) + '<div class="aam-empty">No data for this period.</div>'; return; }
  const top = items.slice(0, cfg.lim && cfg.lim < 10 ? cfg.lim : 9), rest = items.slice(top.length).reduce((t, x) => t + x.n, 0);
  if (rest) top.push({label: 'Other', n: rest});
  const tot = top.reduce((t, x) => t + x.n, 0), R = 70, C = 2 * Math.PI * R; let off = 0;
  const segs = top.map((x, i) => { const len = x.n / tot * C; const s = '<circle r="' + R + '" cx="90" cy="90" fill="none" stroke="' + PAL[i % PAL.length] + '" stroke-width="30" stroke-dasharray="' + Math.max(0, len - 1).toFixed(2) + ' ' + (C - len + 1).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 90 90)"><title>' + esc(x.label + ': ' + fmtVal(k, x.n)) + '</title></circle>'; off += len; return s; }).join('');
  h.innerHTML = head(cfg) + '<div class="aam-donut"><div class="aam-donut-c"><svg viewBox="0 0 180 180">' + segs + '</svg><div><b>' + esc(fmtVal(k, tot)) + '</b><small>' + esc((cfg.centre || 'Total ' + label(k))) + '</small></div></div>' +
    '<ul>' + top.map((x, i) => '<li><i style="background:' + PAL[i % PAL.length] + '"></i><span>' + esc(x.label) + '</span><b>' + esc(fmtVal(k, x.n)) + '</b>' + (cfg.pct ? '<em>' + (x.n / tot * 100).toFixed(1) + '%</em>' : '') + '</li>').join('') + '</ul></div>';
}
function drawBars(h, cfg, d){
  const {k, items} = itemsOf(d, cfg);
  const top = items.slice(0, cfg.lim || 8), mx = Math.max(1, ...top.map(x => x.n));
  h.innerHTML = head(cfg) + (top.length ? '<div class="aam-bars">' + top.map(x => '<div><span>' + esc(x.label) + '</span><b>' + esc(fmtVal(k, x.n)) + '</b><i><em style="width:' + (x.n / mx * 100).toFixed(1) + '%"></em></i></div>').join('') + '</div>' : '<div class="aam-empty">No data for this period.</div>');
}
/* Funnel: each metric's total, widest first, as stacked trapezoids with a legend (Impressions → Clicks → Conversions). */
function drawFunnel(h, cfg, d){
  const ks = (cfg.f || []).filter(x => x !== 'date' && x !== 'field_status');
  const vals = ks.map(k => ({k, n: totalOf(d, k) || 0}));
  if (!vals.some(v => v.n)){ h.innerHTML = head(cfg) + '<div class="aam-empty">No data for this period.</div>'; return; }
  const n = vals.length, Wd = 240, step = 54, mx = Math.max(...vals.map(v => v.n));
  const widths = vals.map((v, i) => Math.max(0.28, 1 - i * (0.72 / Math.max(1, n - 1)))), sh = [];
  vals.forEach((v, i) => { const w0 = widths[i] * Wd, w1 = (i < n - 1 ? widths[i + 1] : widths[i] * 0.9) * Wd, y = i * step;
    sh.push('<polygon points="' + ((Wd - w0) / 2) + ',' + y + ' ' + ((Wd + w0) / 2) + ',' + y + ' ' + ((Wd + w1) / 2) + ',' + (y + step - 2) + ' ' + ((Wd - w1) / 2) + ',' + (y + step - 2) + '" fill="' + PAL[i % PAL.length] + '"><title>' + esc(label(v.k) + ': ' + fmtVal(v.k, v.n)) + '</title></polygon>'); });
  h.innerHTML = head(cfg) + '<div class="aam-donut"><svg class="aam-funnel" viewBox="0 0 ' + Wd + ' ' + (n * step) + '">' + sh.join('') + '</svg><ul>' +
    vals.map((v, i) => '<li><i style="background:' + PAL[i % PAL.length] + '"></i><span>' + esc(label(v.k)) + '</span><b>' + esc(fmtVal(v.k, v.n)) + '</b></li>').join('') + '</ul></div>';
  void mx;
}
function drawGauge(h, cfg, d){
  const k = (cfg.f || []).filter(x => x !== 'date' && x !== 'field_status' && !/_id$/.test(x)).pop(), v = totalOf(d, k);
  const p = Math.max(0, Math.min(100, num(v))), C = 2 * Math.PI * 70;
  h.innerHTML = head(cfg) + '<div class="aam-donut"><div class="aam-donut-c"><svg viewBox="0 0 180 180"><circle r="70" cx="90" cy="90" fill="none" stroke="#E5E7EA" stroke-width="18"/><circle r="70" cx="90" cy="90" fill="none" stroke="' + (p >= 90 ? '#B6D957' : p >= 50 ? '#FAC364' : '#E8705F') + '" stroke-width="18" stroke-dasharray="' + (C * p / 100).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 90 90)"/></svg><div><b>' + (v == null ? '—' : Math.round(p) + (/score/.test(k) ? '%' : '')) + '</b><small>' + esc(label(k)) + '</small></div></div></div>';
}
const HIDE_COL = /(^id$|_id$|^field_status$|^url$|^link$|picture|image|thumbnail|profile_picture|_url$|^from_|^user_id$|^username$|^account_)/;
function drawTable(h, cfg, d){
  const rows = (d && d.rows || []);
  const cols = (cfg.f || []).filter(k => !HIDE_COL.test(k)).slice(0, 7);
  if (!rows.length || !cols.length){ h.innerHTML = head(cfg) + '<div class="aam-empty">No data available in the table</div>'; return; }
  const isNum = k => rows.some(r => typeof r[k] === 'number');
  const cell = (k, v) => k === 'rating' && v ? '★'.repeat(Math.max(0, Math.min(5, Math.round(num(v))))) : isNum(k) ? esc(fmtVal(k, v, cfg.cur)) : esc(String(v == null ? '' : (Array.isArray(v) ? v.join(', ') : v)).slice(0, 260));
  h.innerHTML = head(cfg) + '<div class="aam-tw"><div class="aam-tc">Showing ' + rows.length + ' of ' + rows.length + ' Rows</div><table class="aam-tbl"><thead><tr>' + cols.map(k => '<th' + (isNum(k) ? ' class="n"' : '') + '>' + esc(label(k)) + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(r => '<tr>' + cols.map(k => '<td' + (isNum(k) ? ' class="n"' : '') + '>' + cell(k, r[k]) + '</td>').join('') + '</tr>').join('') + '</tbody>' +
    (cfg.totals ? '<tfoot><tr>' + cols.map((k, i) => '<td' + (isNum(k) ? ' class="n"' : '') + '>' + (i === 0 ? 'Totals' : isNum(k) ? esc(fmtVal(k, totalOf(d, k), cfg.cur)) : '') + '</td>').join('') + '</tr></tfoot>' : '') + '</table></div>';
}

/* Rows for a GA4 events widget from the tool's GA4 report, limited to where the visits came from.
   g4.events: [date, channel, source / medium, campaign, event, count] (every event);
   older trackers only send g4.conv: [date, channel, source, event, page, count] (key events). */
function fromRows(cfg, flt, g4, R){
  const FL = window.EDGE_wfilter; if (!g4 || !FL) return null;
  const all = Array.isArray(g4.events), since = R && R.since, end = R && R.end;
  const rows = all ? g4.events.map(r => ({d: r[0], ch: r[1], src: r[2], ev: r[4], n: r[5]})) : (g4.conv || []).map(r => ({d: r[0], ch: r[1], src: r[2], ev: r[3], n: r[5]}));
  const evDim = cfg.dim && /event/i.test(cfg.dim) ? cfg.dim : '';
  const pickEv = (flt.aa && evDim && flt.aa[evDim]) || flt.ev || [];
  const ok = rows.filter(r => (!since || (r.d >= since && r.d <= end)) && flt.from.indexOf(FL.cameFrom(r.ch, r.src)) > -1 && (!pickEv.length || pickEv.indexOf(r.ev) > -1));
  if (!ok.length) return null;
  const metric = cfg.metric || (cfg.f || []).find(x => x !== cfg.dim && x !== 'date' && !/_id$/.test(x)) || 'event_count';
  if (evDim){
    const by = {}; ok.forEach(r => { by[r.ev] = (by[r.ev] || 0) + r.n; });
    const out = Object.keys(by).map(k => ({[evDim]: k, [metric]: by[k]})).sort((a, b) => b[metric] - a[metric]);
    return {rows: cfg.lim ? out.slice(0, +cfg.lim) : out, totals: null};
  }
  const byD = {}; ok.forEach(r => { byD[r.d] = (byD[r.d] || 0) + r.n; });
  return {rows: Object.keys(byD).sort().map(k => ({date: k, [metric]: byD[k]})), totals: null};
}
/* Donuts (and gauges, funnels) size themselves to the box they're in: never cut off, never a scrollbar,
   the legend beside them while there's room, the donut alone in a very small box. */
const donutRO = typeof ResizeObserver === 'function' ? new ResizeObserver(es => es.forEach(e => fitDonut(e.target))) : null;
function fitDonut(el){
  if (!el || !el.isConnected){ if (el && donutRO) donutRO.unobserve(el); return; }
  if (document.body.classList.contains('rp-resizing') && !el.closest('.resizing')) return;
  const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
  const ul = el.querySelector('ul'), legend = ul && ul.children.length;
  const tiny = legend && w < 230;
  el.classList.toggle('tiny', !!tiny);
  const room = legend && !tiny ? w * 0.46 : w * 0.9;
  const dz = Math.max(64, Math.min(200, room, h - 6));
  el.style.setProperty('--dz', Math.round(dz) + 'px');
  el.style.setProperty('--dzf', Math.max(13, Math.min(22, Math.round(dz / 8))));
}
function watchDonuts(h){ h.querySelectorAll('.aam-donut').forEach(d => { fitDonut(d); if (donutRO) donutRO.observe(d); }); }
/* ---------- the widget ---------- */
function render(h, ctx, it, D){
  const cfg = it.cfg || {};
  h.classList.add('aam');
  const m = monthOf(ctx.R), pm = m ? prevMonth(m) : '';
  const store = D.aa && D.aa.months || {};
  const sig = sigOf(cfg);
  let d = m && store[m] && store[m][sig], pd = pm && store[pm] && store[pm][sig];
  const draw = data => { const r = draw0(data); try{ watchDonuts(h); }catch(e){} return r; };
  const draw0 = data => {
    try{
      const t = cfg.wt, ch = cfg.ch;
      if (t === 'stat') return drawStat(h, cfg, data, pd);
      if (t === 'table') return drawTable(h, cfg, data);
      if (t === 'horizontal-bar') return drawBars(h, cfg, data);
      if (ch === 'pie' || ch === 'donut') return drawPie(h, cfg, data);
      if (ch === 'funnel') return drawFunnel(h, cfg, data);
      if (ch === 'gauge') return drawGauge(h, cfg, data);
      if (ch === 'column' || ch === 'bar') return cfg.dim && cfg.dim !== 'date' ? drawBars(h, cfg, data) : drawTime(h, cfg, data, 'column');
      if (ch === 'area') return drawTime(h, cfg, data, 'area');
      if (cfg.dim && cfg.dim !== 'date') return drawPie(h, cfg, data);
      return drawTime(h, cfg, data, 'line');
    }catch(e){ console.warn('aa widget', e); h.innerHTML = head(cfg) + '<div class="aam-empty">This widget couldn’t draw.</div>'; }
  };
  /* "Came from" filter on a GA4 events widget: counted from the tool's own GA4 data, by where each
     visit came from (AgencyAnalytics' saved numbers have no source to split by). */
  const FL = window.EDGE_wfilter, flt = cfg.flt || {};
  if (FL && (flt.from || []).length && FL.aaFromOk && FL.aaFromOk(cfg) && ctx.get){
    h.innerHTML = head(cfg) + '<div class="aam-empty"><span class="aiv-spin"></span></div>';
    pd = null;
    ctx.get('g4').then(g4 => { if (!h.isConnected) return; const live = fromRows(cfg, flt, g4, ctx.R); if (live) draw(live); else h.innerHTML = head(cfg) + '<div class="aam-empty">' + (g4 && !Array.isArray(g4.events) ? 'Splitting all events by source needs the tracker update (Apps Script). Key events only meanwhile, and none matched.' : 'No events from ' + esc(flt.from.join(', ')) + ' in this period.') + '</div>'; }, () => { if (h.isConnected) none(); });
    return;
  }
  if (d) return draw(d);
  /* No saved month: Google PageSpeed straight from Google (lighthouse.js). */
  if (cfg.p === 'google-page-speed-v-1' && window.EDGE_PSI && ctx.domain){
    h.innerHTML = head(cfg) + '<div class="aam-empty"><span class="aiv-spin"></span></div>';
    EDGE_PSI.run(ctx.domain, cfg.strategy || 'mobile').then(r => { const live = EDGE_PSI.aaRows(cfg, r); if (live && h.isConnected) draw(live); else if (h.isConnected) none(); }, () => { if (h.isConnected) none(); });
    return;
  }
  /* No saved month: the tool's own GA4 data where it can stand in. */
  if (cfg.p === 'google-analytics-4' && ctx.get){
    h.innerHTML = head(cfg) + '<div class="aam-empty"><span class="aiv-spin"></span></div>';
    ctx.get('g4').then(g4 => { const live = g4Live(cfg, g4, ctx.R); if (live && h.isConnected) draw(live); else if (h.isConnected) none(); }, () => { if (h.isConnected) none(); });
    return;
  }
  none();
  function none(){
    h.innerHTML = head(cfg) + '<div class="aam-empty">' + (m ? 'No ' + esc(SRC_NAME[cfg.p] || 'numbers') + ' for ' + esc(monthName(m)) + ' yet.' : 'These numbers are kept by month. Pick a month (e.g. Last month) to see them.') + '</div>';
  }
}
W.aa = {g: 'content', t: 'AgencyAnalytics widget', d: 'A widget imported from AgencyAnalytics, drawn the way AgencyAnalytics draws it, with the numbers it showed (kept by month).',
  size: 's', needs: ['aa'], soft: true, plain: true, ownHead: true, hidden: true, render};

/* ---------- styles ---------- */
if (!document.getElementById('aamStyle')){
  const st = document.createElement('style'); st.id = 'aamStyle';
  st.textContent = '.aam{display:flex;flex-direction:column;height:100%;min-height:0;font-family:Geist,Inter,system-ui,sans-serif;color:#171614}' +
    '.aam-h{display:flex;align-items:center;gap:8px;font-size:12.5px;color:#55595e;margin:2px 0 8px}.aam-logo{width:16px;height:16px;border-radius:3px;flex:none}.aam-t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.aam-tot{font:600 13px Geist,Inter,sans-serif;color:#171614}' +
    '.aam-stat{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}.aam-big{font:600 clamp(28px,4.4vw,56px)/1 Geist,Inter,sans-serif;color:#4a4d51;letter-spacing:-.02em}' +
    '.aam-d{font:600 12px Inter,sans-serif;padding:2px 7px;border-radius:999px}.aam-d.up{color:#0f7a58;background:#e4f5ee}.aam-d.down{color:#b3261e;background:#fbe9e7}.aam-d.flat{color:#6b7177;background:#eef0f2}' +
    '.aam-chart{width:100%;flex:1;min-height:140px}.aam-leg{display:flex;gap:14px;justify-content:center;font-size:11.5px;color:#55595e;margin-top:4px}.aam-leg i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;vertical-align:-1px}' +
    '.aam-donut{flex:1;display:flex;align-items:center;justify-content:center;gap:clamp(12px,4%,28px);flex-wrap:nowrap;min-height:0;overflow:hidden}.aam-donut-c{position:relative;width:var(--dz,min(200px,44%));aspect-ratio:1;flex:none}.aam-donut ul{max-height:100%;overflow:auto;min-width:0 !important;flex:0 1 auto}.aam-donut li span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}.aam-donut.tiny ul{display:none}.aam-donut-c b{font-size:calc(var(--dzf,22) * 1px) !important}.aam-donut-c svg{width:100%;height:100%}' +
    '.aam-donut-c>div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}.aam-donut-c b{font:600 22px Geist,Inter,sans-serif;color:#4a4d51}.aam-donut-c small{font-size:11px;color:#8B9096}' +
    '.aam-donut ul{list-style:none;margin:0;padding:0;display:grid;gap:7px;font-size:12.5px;min-width:150px}.aam-donut li{display:flex;align-items:center;gap:8px}.aam-donut li i{width:10px;height:10px;border-radius:50%;flex:none}.aam-donut li span{flex:1;color:#55595e}.aam-donut li b{font-weight:600}.aam-donut li em{font-style:normal;color:#8B9096;font-size:11px}' +
    '.aam-funnel{width:min(240px,46%);height:auto}' +
    '.aam-bars{display:grid;gap:12px;font-size:12.5px}.aam-bars>div{display:grid;grid-template-columns:1fr auto;gap:4px 10px}.aam-bars span{color:#55595e}.aam-bars i{grid-column:1/-1;height:8px;background:#ECEDEE;border-radius:4px;overflow:hidden}.aam-bars em{display:block;height:100%;background:#171614;border-radius:4px}' +
    '.aam-tw{flex:1;min-height:0;overflow:auto}.aam-tc{font-size:11.5px;color:#8B9096;margin-bottom:6px}.aam-tbl{width:100%;border-collapse:collapse;font-size:12.5px}.aam-tbl th{text-align:left;font-weight:600;color:#55595e;border-bottom:1px solid #E5E7EA;padding:7px 8px;position:sticky;top:0;background:#fff}' +
    '.aam-tbl td{border-bottom:1px solid #F0F1F2;padding:7px 8px;vertical-align:top}.aam-tbl .n{text-align:right;white-space:nowrap}.aam-tbl tfoot td{font-weight:600;border-top:1px solid #E5E7EA}' +
    '.aam-empty{flex:1;display:flex;align-items:center;justify-content:center;color:#8B9096;font-size:12.5px;text-align:center;padding:8px}';
  document.head.appendChild(st);
}

window.EDGE_AA = {sigOf, totalOf, fmtVal, label, render, fromRows};
if (!isTool) return;

/* ==========================================================================
   TOOL ONLY: the AgencyAnalytics numbers store and the importer
   ========================================================================== */
const KEEP = 6;   /* months kept per client (older ones are deleted), like the channel store */
const AAData = {
  map: {}, unsub: null,
  col(){ return (typeof fbDb !== 'undefined' && fbDb && typeof fbUid !== 'undefined' && fbUid) ? fbDb.collection('users').doc(fbUid).collection('edgeAAData') : null; },
  start(){
    try{ const c = JSON.parse(localStorage.getItem('osAAData') || '{}'); if (c && typeof c === 'object') this.map = c; }catch(e){}
    const go = () => {
      const col = this.col(); if (!col){ setTimeout(go, 1500); return; }
      if (this.unsub) return;
      this.unsub = col.onSnapshot(snap => {
        const m = {};
        snap.forEach(doc => { try{ m[doc.id] = JSON.parse(doc.data().payload || '{}'); }catch(e){} });
        this.map = m;
        try{ localStorage.setItem('osAAData', JSON.stringify(m).slice(0, 3e6)); }catch(e){}
      }, () => {});
    };
    go();
  },
  trim(rec){ const keep = Object.keys(rec.months || {}).sort().slice(-KEEP), months = {}; keep.forEach(k => { months[k] = rec.months[k]; }); return Object.assign({}, rec, {months}); },
  /* New months add to old ones; a month read again replaces itself. */
  async save(clientId, rec){
    const col = this.col(); if (!col) throw new Error('Not signed in to the cloud yet.');
    const prev = this.map[clientId] || {};
    const next = this.trim(Object.assign({}, prev, rec, {months: Object.assign({}, prev.months || {}, rec.months || {})}));
    let str = JSON.stringify(next);
    /* Firestore keeps up to 1 MB a document: oldest months go first, then long tables are cut. */
    while (str.length > 900000 && Object.keys(next.months).length > 1){ delete next.months[Object.keys(next.months).sort()[0]]; str = JSON.stringify(next); }
    if (str.length > 900000){ Object.values(next.months).forEach(mm => Object.values(mm).forEach(x => { x.rows = (x.rows || []).slice(0, 60); })); str = JSON.stringify(next); }
    await col.doc(clientId).set({payload: str, at: Date.now(), by: (fbAuth && fbAuth.currentUser && fbAuth.currentUser.email) || ''});
    this.map[clientId] = next;
    return next;
  }
};
AAData.start();
window.EDGE_aaDataFor = c => Promise.resolve(c ? (AAData.map[c.id] || {months: {}}) : {months: {}});
/* For the monthly read in Chrome: EDGE_aaIngest(clientId, {months:{'2026-12':{sig:{rows,totals}}}}). */
window.EDGE_aaIngest = (clientId, rec) => AAData.save(clientId, rec);

/* ---------- AgencyAnalytics layout → EDGE layout ---------- */
const ROW = 80, GAP = 16;
const KEEP_KEYS = {'widget.params.fields': 'f', 'widget.params.dimension': 'dim', 'widget.params.limit': 'lim', 'widget.params.sortDirection': 'sd',
  'widget.attributes.chart.type': 'ch', 'widget.attributes.title': 'title', 'widget.attributes.selectedMetric': 'metric', 'widget.attributes.selectedMetrics': 'metrics',
  'widget.attributes.showLogo': 'logo', 'widget.attributes.chart.pie.showPercentage': 'pct', 'widget.attributes.table.showTotals': 'totals'};
function aaCfg(w, doc){
  const s = w.s || {}, cfg = {p: w.provider, a: w.asset, wt: w.type};
  if (doc && doc.dateComparison) cfg.cmp = doc.comparisonType === 'absolute' ? 'abs' : 'pct';
  Object.keys(KEEP_KEYS).forEach(k => { if (s[k] != null && s[k] !== '') cfg[KEEP_KEYS[k]] = s[k]; });
  const sm = s['widget.params.sortMetric'] === 'selected_metric' ? s['widget.attributes.selectedMetric'] : s['widget.params.sortMetric'];
  if (sm) cfg.sm = sm;
  if (cfg.lim != null) cfg.lim = Number(cfg.lim) || cfg.lim;
  /* An untitled AgencyAnalytics widget is headed by its metric's name. */
  if (!cfg.title) cfg.title = label(cfg.metric || (cfg.f || []).filter(x => x !== 'date' && x !== 'field_status' && x !== cfg.dim && !/_id$|^id$/.test(x)).pop() || cfg.dim || '');
  return cfg;
}
/* Embeds of EDGE's own pages become the native widget they showed. */
function embedItem(w){
  const s = w.s || {}, src = String(s['widget.attributes.embed.src'] || ''), url = (src.match(/https?:\/\/[^"'\s<>]+/) || [''])[0];
  if (/seo\.edgemarketing\.ca\/(index\.html)?\?report=kwreport/.test(url)) return [{type: 'kw_public'}];
  if (/seo\.edgemarketing\.ca\/ai-report\.html/.test(url)) return ['kpi-visits', 'kpi-conv', 'kpi-gimpr', 'conv-types', 'visits-3m', 'pages'].filter(id => W['aivr_' + id]).map(id => ({type: 'aivr_' + id, ai: true, kpi: /^kpi-/.test(id)}));
  return [{type: 'embed', cfg: {url, title: s['widget.attributes.title'] || ''}}];
}
/* AgencyAnalytics titles hold tokens it fills in when it draws the page: {{sectionName}}, {{reportName}}, {{reportDate}}. */
function titleText(w, sec, doc){
  const s = w.s || {}, type = String(s['widget.attributes.title.type'] || '');
  const raw = String(s['widget.attributes.title'] || '');
  const fill = t => t.replace(/\{\{\s*sectionName\s*\}\}?/gi, sec.name || '').replace(/\{\{\s*reportName\s*\}\}?/gi, doc.name || '').replace(/\{\{\s*reportDate\s*\}\}?/gi, '').trim();
  if (type === 'sectionName' && (!raw || /\{\{/.test(raw))) return sec.name || '';
  return fill(raw) || (type === 'sectionName' ? sec.name || '' : '');
}
function convertDoc(doc){
  const items = []; let top = 0; const uid = () => 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  (doc.sections || []).forEach((sec, si) => {
    const ws = (sec.widgets || []).slice().sort((a, b) => (a.y - b.y) || (a.x - b.x));
    const isCover = si === 0 && (/cover/i.test(sec.name || '') || ws.some(w => w.type === 'image'));
    /* The cover: EDGE's cover draws the logo, the client's name and the report month itself. */
    if (isCover){ items.push({id: uid(), type: 'cover', size: 'xl', cols: 12, x: 0, y: top, h: 560, cfg: {heading: 'Monthly report'}}); top += 560 + GAP; return; }
    /* Every page starts with its header bar: the page's own title widget if it has one at the top, else the page name. */
    const first = ws[0];
    const hasTitleTop = first && first.type === 'title' && first.y === 0 && first.w >= 10;
    if (!hasTitleTop){ items.push({id: uid(), type: 'section', size: 'xl', cols: 12, x: 0, y: top, h: 70, cfg: {heading: sec.name || 'Section'}}); top += 70 + GAP; }
    let bottom = top;
    ws.forEach(w => {
      const x = Math.max(0, Math.min(11, num(w.x))), cols = Math.max(1, Math.min(12 - x, num(w.w) || 6));
      const y = top + num(w.y) * ROW, h = Math.max(60, num(w.h) * ROW - GAP);
      const put = (it) => { items.push(Object.assign({id: uid(), size: cols >= 12 ? 'xl' : cols >= 6 ? 'l' : cols >= 4 ? 'm' : 's', cols, x, y, h}, it)); bottom = Math.max(bottom, y + h); };
      if (w.type === 'title'){ put({type: 'section', h: Math.max(60, num(w.h) * ROW - GAP), cfg: {heading: titleText(w, sec, doc) || sec.name || ''}}); return; }
      if (w.type === 'image') return;
      if (w.type === 'embed'){
        const ex = embedItem(w);
        if (ex.length === 1 && ex[0].type !== 'embed') return put(ex[0].type === 'kw_public' ? {type: 'kw_public', cols: 12, x: 0, h: Math.max(h, 1300)} : ex[0]);
        if (ex.length === 1) return put(ex[0]);
        /* The AI Visibility block: KPI tiles in a row, then the charts at full width. */
        let cy = y, cx = 0;
        ex.forEach(e => { const c = e.kpi ? 4 : 12, hh = e.kpi ? 360 : (e.type === 'aivr_conv-types' ? 540 : e.type === 'aivr_visits-3m' ? 560 : 460);
          if (cx + c > 12){ cy += (cx ? 360 + GAP : 0); cx = 0; }
          items.push({id: uid(), type: e.type, size: c === 12 ? 'xl' : 's', cols: c, x: cx, y: cy, h: hh, cfg: {}}); bottom = Math.max(bottom, cy + hh); cx += c; if (c === 12){ cy += hh + GAP; cx = 0; } });
        return;
      }
      if (!w.provider){ if (w.type === 'table') return; return; }
      put({type: 'aa', cfg: aaCfg(w, doc)});
    });
    top = bottom + GAP;
  });
  /* EDGE's own widgets can be taller than the AgencyAnalytics box they replace: nothing may overlap, so push down what they land on. */
  const placed = [];
  items.slice().sort((a, b) => a.y - b.y || a.x - b.x).forEach(it => {
    for (let guard = 0; guard < 200; guard++){
      const hit = placed.find(p => it.x < p.x + p.cols && p.x < it.x + it.cols && it.y < p.y + p.h + GAP && p.y < it.y + it.h);
      if (!hit) break;
      it.y = hit.y + hit.h + GAP;
    }
    placed.push(it);
  });
  return items;
}

/* ---------- matching AgencyAnalytics clients to EDGE clients ---------- */
const norm = s => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/\b(inc|ltd|llc|corp|co|the|and)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const normDomain = v => String(v || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[\/?#:]/)[0];
const clients = () => (state.seoClients || []).filter(Boolean);
function matchOf(aa){
  const d = normDomain(aa.url), n = norm(aa.company), t = s => s.replace(/ /g, '');
  return clients().find(c => d && normDomain(c.website) === d) || clients().find(c => norm(c.name) === n) || clients().find(c => t(norm(c.name)) === t(n)) ||
    clients().find(c => { const cn = norm(c.name); return cn.length > 3 && n.length > 3 && (cn.indexOf(n) > -1 || n.indexOf(cn) > -1); }) || null;
}

/* ---------- the import ---------- */
function reportCfg(){ const s = (state.settings && state.settings.edgeOs) || {}; return Object.assign({day: 1, hour: 8, from: 'EDGE Marketing & Design', replyTo: '', clients: {}, log: []}, s.reports || {}); }
function setReportCfg(n){ state.settings = state.settings || {}; state.settings.edgeOs = Object.assign({}, state.settings.edgeOs || {}, {reports: n}); }
/* Plain text out of AgencyAnalytics' email body (it may hold HTML). */
const plain = s => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{3,}/g, '\n\n').trim().slice(0, 4000);

async function importOne(row, opts, log){
  const aa = row.cl.aa;
  let c = row.target === '__new' ? null : clients().find(x => x.id === row.target);
  if (row.target === '__new'){
    const api = window.EDGE && EDGE.seo;
    if (!api || !api.blank) throw new Error('Client records are not ready yet.');
    c = api.blank(aa.company);
    c.website = aa.url || '';
    state.seoClients.push(c);
  }
  if (!c) return null;
  if (!c.website && aa.url) c.website = aa.url;
  /* The scheduled report when a client has more than one (an unscheduled copy stays in AgencyAnalytics). */
  const rep = (row.cl.reports || []).find(r => r.doc && r.schedule && r.schedule.frequency) || (row.cl.reports || []).find(r => r.doc) || null;
  if (rep){
    const items = convertDoc(rep.doc);
    const prev = c.reports || {};
    const next = Object.assign({}, prev);
    /* Whatever the client report had is kept, once, so the import can be undone. */
    if (prev.client && (prev.client.items || []).length && !prev.preAA) next.preAA = Object.assign({at: Date.now()}, prev.client);
    next.client = Object.assign({}, prev.client || {}, {items, title: rep.doc.name && !/^dashboard$/i.test(rep.doc.name) ? rep.doc.name : (c.name + ' — Monthly report'), period: 'lastMonth', aiv2: 1, kwp: 1,
      aa: {id: rep.aaId, importedAt: Date.now()}});
    delete next.client.publishedAt;
    c.reports = next;
    /* The monthly email, paused: recipients, subject and message as AgencyAnalytics had them. */
    const sc = rep.schedule || {}, cfg = reportCfg();
    cfg.clients = Object.assign({}, cfg.clients);
    const was = cfg.clients[c.id] || {};
    cfg.clients[c.id] = Object.assign({}, was, {on: false, to: (sc.to || []).slice(0, 6), cc: was.cc || [], subject: String(sc.subject || '').slice(0, 200), message: plain(sc.message || sc.html),
      aa: {id: rep.aaId, frequency: sc.frequency, timeframe: sc.timeframe, sendDay: sc.sendDay, sendTime: sc.sendTime, status: sc.status, nextSend: sc.nextSend, importedAt: Date.now()}});
    setReportCfg(cfg);
    log.push(c.name + ': ' + items.length + ' widgets, email paused for ' + (sc.to || []).length + ' recipient' + ((sc.to || []).length === 1 ? '' : 's'));
    const more = (row.cl.reports || []).filter(r => r.doc && r !== rep).length;
    if (more) log.push(c.name + ': ' + more + ' more AgencyAnalytics report(s) for this client were not imported (one client report per client)');
  } else log.push(c.name + ': no report in AgencyAnalytics, client only');
  if (row.cl.data && Object.keys(row.cl.data).length) await AAData.save(c.id, {aaId: aa.id, months: row.cl.data});
  return c;
}
function undo(clientId){
  const c = clients().find(x => x.id === clientId); if (!c || !c.reports) return false;
  const next = Object.assign({}, c.reports);
  if (next.preAA){ const b = Object.assign({}, next.preAA); delete b.at; next.client = b; delete next.preAA; }
  else if (next.client && next.client.aa) next.client = {period: 'lastMonth', items: []};
  else return false;
  c.reports = next;
  const cfg = reportCfg(); if (cfg.clients[c.id] && cfg.clients[c.id].aa){ cfg.clients = Object.assign({}, cfg.clients); delete cfg.clients[c.id]; setReportCfg(cfg); }
  return true;
}

/* ---------- the dialog ---------- */
function modal(html){
  const b = document.createElement('div'); b.className = 'aam-modal';
  b.innerHTML = '<div class="aam-mbox" role="dialog" aria-modal="true" aria-label="Import from AgencyAnalytics">' + html + '</div>';
  document.body.appendChild(b);
  const close = () => { b.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  b.addEventListener('click', e => { if (e.target === b || e.target.closest('[data-aamclose]')) close(); });
  return {el: b.firstChild, close};
}
function open(){
  const m = modal('<div class="aam-mh"><b>Import from AgencyAnalytics</b><button type="button" class="aam-x" data-aamclose aria-label="Close">×</button></div>' +
    '<div class="aam-mb" data-aamstep><p>Paste the export from AgencyAnalytics (made by <code>tools/aa-export.js</code> in a signed-in AgencyAnalytics tab). It brings each client’s report pages and widgets, its monthly email and the numbers AgencyAnalytics showed.</p>' +
    '<ul class="aam-safe"><li>Nothing changes in AgencyAnalytics.</li><li>Monthly emails come in <b>paused</b>; turn one on when you stop it in AgencyAnalytics.</li><li>A client report that already exists is kept as a backup (Undo import).</li><li>Nothing is published.</li></ul>' +
    '<textarea class="aam-paste" data-aampaste placeholder="Paste the export here" spellcheck="false"></textarea><div class="aam-mf"><span class="aam-msg" data-aammsg></span><button type="button" class="aam-btn go" data-aamread>Check the export</button></div></div>');
  const step = m.el.querySelector('[data-aamstep]');
  m.el.querySelector('[data-aamread]').addEventListener('click', () => {
    let ex; const msg = m.el.querySelector('[data-aammsg]');
    try{ ex = JSON.parse(m.el.querySelector('[data-aampaste]').value); }catch(e){ msg.textContent = 'That isn’t an export (it should start with {"v":1,…).'; return; }
    if (!ex || ex.source !== 'agencyanalytics' || !Array.isArray(ex.clients)){ msg.textContent = 'That isn’t an AgencyAnalytics export.'; return; }
    review(m, step, ex);
  });
}
function review(m, step, ex){
  const rows = ex.clients.map(cl => { const hit = matchOf(cl.aa); return {cl, target: hit ? hit.id : '__new', hit}; });
  const opts = cs => '<option value="__new">+ New client</option><option value="__skip">Skip</option>' + cs.map(c => '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join('');
  const cs = clients().slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const widgets = cl => (cl.reports || []).reduce((t, r) => t + (r.doc ? r.doc.sections.reduce((u, s) => u + s.widgets.length, 0) : 0), 0);
  step.innerHTML = '<p><b>' + rows.length + ' clients</b> · ' + rows.reduce((t, r) => t + (r.cl.reports || []).length, 0) + ' reports · numbers for ' + esc((ex.months || []).map(monthName).join(', ')) +
    '. Check each match, then import. Matched by website first, then by name.</p><div class="aam-tw"><table class="aam-tbl aam-map"><thead><tr><th>AgencyAnalytics client</th><th>EDGE client</th><th class="n">Widgets</th><th class="n">Email to</th><th>Note</th></tr></thead><tbody>' +
    rows.map((r, i) => { const c = r.hit, had = c && c.reports && c.reports.client && (c.reports.client.items || []).length;
      return '<tr><td><b>' + esc(r.cl.aa.company) + '</b><br><small>' + esc(normDomain(r.cl.aa.url)) + '</small></td><td><select data-i="' + i + '">' + opts(cs) + '</select></td><td class="n">' + widgets(r.cl) + '</td><td class="n">' +
        ((r.cl.reports[0] && r.cl.reports[0].schedule.to || []).length) + '</td><td><small>' + (had ? 'Replaces the current report (kept as a backup)' : c ? '' : 'Adds a new client') + (r.cl.errors && r.cl.errors.length ? ' · ' + r.cl.errors.length + ' widget(s) had no data' : '') + '</small></td></tr>'; }).join('') +
    '</tbody></table></div><div class="aam-mf"><span class="aam-msg" data-aammsg></span><button type="button" class="aam-btn" data-aamclose>Cancel</button><button type="button" class="aam-btn go" data-aamgo>Import ' + rows.length + ' clients</button></div>';
  step.querySelectorAll('select[data-i]').forEach(s => { s.value = rows[+s.dataset.i].target; s.addEventListener('change', () => { rows[+s.dataset.i].target = s.value; }); });
  step.querySelector('[data-aamgo]').addEventListener('click', async e => {
    const btn = e.currentTarget, msg = step.querySelector('[data-aammsg]'); btn.disabled = true;
    const log = [], done = [], fails = [];
    for (let i = 0; i < rows.length; i++){
      const r = rows[i]; if (r.target === '__skip') continue;
      msg.textContent = 'Importing ' + (i + 1) + ' of ' + rows.length + ': ' + r.cl.aa.company + '…';
      try{ const c = await importOne(r, {}, log); if (c) done.push(c.id); }catch(err){ fails.push(r.cl.aa.company + ': ' + err.message); }
    }
    try{ save(); }catch(err){}
    const repaint = () => { try{ window.EdgeReportsApp && EdgeReportsApp.redraw(); }catch(err){} try{ const H = window.EDGE_OS && EDGE_OS.reportHome; if (H && H.on()) H.render(); }catch(err){} };
    repaint();
    window.__edgeAALastImport = done;
    step.innerHTML = '<p><b>Imported ' + done.length + ' client' + (done.length === 1 ? '' : 's') + '.</b> Their monthly emails are set up and paused. Open a client’s report to check it, then publish it and turn its email on when you switch off AgencyAnalytics.</p>' +
      (fails.length ? '<p class="aam-bad">' + fails.map(esc).join('<br>') + '</p>' : '') + '<div class="aam-tw aam-log">' + log.map(l => '<div>' + esc(l) + '</div>').join('') + '</div>' +
      '<div class="aam-mf"><button type="button" class="aam-btn" data-aamundo>Undo import</button><button type="button" class="aam-btn go" data-aamclose>Done</button></div>';
    step.querySelector('[data-aamundo]').addEventListener('click', ev => { done.forEach(undo); try{ save(); }catch(err){} ev.currentTarget.textContent = 'Undone'; ev.currentTarget.disabled = true; repaint(); });
  });
}
window.EDGE_aaImport = {open, convertDoc, matchOf, importOne, undo, aaCfg, titleText};

/* A button on Reporting's home, beside the client reports. */
const style2 = document.createElement('style');
style2.textContent = '.aam-modal{position:fixed;inset:0;z-index:10060;background:rgba(23,22,20,.38);display:grid;place-items:center;padding:20px}.aam-mbox{background:#fff;border-radius:16px;width:min(920px,100%);max-height:88vh;display:flex;flex-direction:column;box-shadow:0 30px 70px -30px rgba(0,0,0,.5);font:14px/1.5 Inter,system-ui,sans-serif;color:#1c1917}' +
  '.aam-mh{display:flex;align-items:center;padding:16px 20px;border-bottom:1px solid #eee}.aam-mh b{flex:1;font-size:16px}.aam-x{border:0;background:none;font-size:22px;cursor:pointer;color:#78716c}.aam-mb{padding:16px 20px;overflow:auto;display:flex;flex-direction:column;gap:10px;min-height:0}' +
  '.aam-safe{margin:0;padding-left:18px;color:#57534e;font-size:13px}.aam-paste{width:100%;height:160px;font:12px ui-monospace,monospace;border:1px solid #d6d3d1;border-radius:10px;padding:10px;box-sizing:border-box}' +
  '.aam-mf{display:flex;gap:10px;align-items:center;justify-content:flex-end}.aam-msg{flex:1;color:#57534e;font-size:13px}.aam-btn{border:1px solid #d6d3d1;background:#fff;border-radius:9px;padding:8px 14px;font:600 13px Inter,sans-serif;cursor:pointer}.aam-btn.go{background:#171614;color:#fff;border-color:#171614}.aam-btn:disabled{opacity:.6;cursor:default}' +
  '.aam-map td{vertical-align:middle}.aam-map select{max-width:240px;padding:5px 6px;border:1px solid #d6d3d1;border-radius:7px}.aam-map small{color:#78716c}.aam-mb .aam-tw{max-height:46vh}.aam-log{font-size:12.5px;color:#44403c;display:grid;gap:3px}.aam-bad{color:#b3261e;font-size:13px}' +
  '.rh-aaimport{margin-left:12px;border:1px solid #d6d3d1;background:#fff;border-radius:10px;padding:9px 14px;font:600 13px Inter,sans-serif;cursor:pointer;white-space:nowrap}.rh-aaimport:hover{border-color:#171614}';
document.head.appendChild(style2);
const placeButton = () => {
  const hero = document.querySelector('#osRHome .rh-hero'); if (!hero || hero.querySelector('.rh-aaimport')) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'rh-aaimport'; b.textContent = 'Import from AgencyAnalytics'; b.addEventListener('click', open);
  const stats = hero.querySelector('.rh-stats'); hero.insertBefore(b, stats || null);
};
/* Reporting's home redraws itself; put the button back after each redraw (checked at most once a frame). */
let queued = false;
new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (document.body.classList.contains('os-rhome')) placeButton(); }); })
  .observe(document.body, {childList: true, subtree: true});
placeButton();
})();
