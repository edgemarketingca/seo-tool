/* ==========================================================================
   AGENCYANALYTICS EXPORT: reads every client, report, schedule and the numbers
   behind every report widget out of AgencyAnalytics, for Reporting › Import
   from AgencyAnalytics in the EDGE tool.

   READ-ONLY. Run it in a tab where you are signed in to AgencyAnalytics
   (any page of the app, e.g. /reports/all). It only ever sends AgencyAnalytics'
   own "read" queries, through the app's own sign-in, and refuses anything else.
   Nothing in AgencyAnalytics changes: no report, schedule or client is touched.

   How to run (Claude does this in Chrome; anyone can):
     1. Open AgencyAnalytics, then open any page inside the app once
        (the script borrows that page's sign-in for its read queries).
     2. Paste this file into the console, or inject it, then:
          await EDGE_AA_EXPORT.run({months: 2})
        It shows progress in the corner and, when done, a box with the export
        selected. Copy it (Ctrl+C), then in the EDGE tool open Reporting ›
        Import from AgencyAnalytics and paste.

   Nothing here is stored in this repository: the export holds client data and
   goes from one browser tab to the other through the clipboard.

   Export shape (version 1):
     {v:1, source:'agencyanalytics', exportedAt, account:{id}, months:['2026-10','2026-11'],
      clients:[{aa:{id, company, url, timezone, country, city, state, group},
                services:['googleAnalytics4', …],
                reports:[{aaId, name, schedule:{frequency, status, timeframe, sendDay, sendTime,
                          format, to:[], subject, message, html, requiresApproval, skipWeekends,
                          clientCanChangeDates, lastSent, nextSend},
                          doc:{name, type, coverPage, toc, dateComparison, comparisonType,
                               theme, sections:[{name, widgets:[{type, provider, asset, x, y, w, h,
                               s:{<attribute or param key>: value}}]}]}}],
                data:{'<YYYY-MM>':{'<signature>':{rows:[…], totals:{…}}}},
                errors:[…]}]}
   ========================================================================== */
(function () {
'use strict';
const API = 'https://apirequest.app/query';
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* The app's own fetch, untouched, plus the headers of its last query (its sign-in). */
const base = window.__edgeAAFetch || (window.__edgeAAFetch = (() => { const f = document.createElement('iframe'); f.style.display = 'none'; document.body.appendChild(f); return f.contentWindow.fetch.bind(window); })());
if (!window.__edgeAAHooked){
  window.__edgeAAHooked = true;
  const prev = window.fetch;
  window.fetch = function (i, o){
    try{ const u = typeof i === 'string' ? i : i.url; if (u && u.indexOf(API) === 0 && o && o.headers) window.__edgeAAHeaders = o.headers; }catch(e){}
    return prev.apply(this, arguments);
  };
}

async function read(body){
  if (!/^read/.test(String(body.operation || ''))) throw new Error('This export only reads. Refused: ' + body.operation);
  const h = window.__edgeAAHeaders;
  if (!h) throw new Error('Open any page inside AgencyAnalytics once (so the export can use its sign-in), then run again.');
  for (let attempt = 0; attempt < 4; attempt++){
    const r = await base(API, {method: 'POST', headers: h, body: JSON.stringify(body)});
    const j = await r.json().catch(() => ({status: 'error', code: r.status, results: {messages: ['bad response']}}));
    if (j && (j.code === 400 || j.code === 429) && /many/i.test(JSON.stringify(j.results || ''))){ await sleep(1500 * (attempt + 1)); continue; }
    return j;
  }
  return {status: 'error', code: 400, results: {messages: ['too many requests']}};
}

/* "a, b; c" → ['a','b','c'] (email addresses only). */
const emails = s => String(s || '').split(/[,;\s]+/).map(x => x.trim()).filter(x => /^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/i.test(x));
const ymOf = d => d.toISOString().slice(0, 7);
const lastDay = ym => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
/* The last n complete months, oldest first. */
const lastMonths = n => { const out = [], d = new Date(); d.setUTCDate(15); for (let i = 0; i < n; i++){ d.setUTCMonth(d.getUTCMonth() - 1); out.unshift(ymOf(d)); } return out; };

/* One widget's numbers: the same query AgencyAnalytics sends for it, for one month. */
const sigOf = w => {
  const s = w.s || {};
  return [w.provider, w.asset, (s['widget.params.fields'] || []).slice().sort().join(','), s['widget.params.dimension'] || '',
    (s['widget.params.sortMetric'] === 'selected_metric' ? s['widget.attributes.selectedMetric'] : s['widget.params.sortMetric']) || '', s['widget.params.sortDirection'] || '', s['widget.params.limit'] || ''].join('|');
};
async function widgetQuery(accountId, userId, campaignId, w, ym){
  const s = w.s || {};
  const fields = (s['widget.params.fields'] || []).slice();
  const dim = s['widget.params.dimension'];
  const sortKey = s['widget.params.sortMetric'] === 'selected_metric' ? s['widget.attributes.selectedMetric'] : s['widget.params.sortMetric'];
  const body = {operation: 'read', provider: w.provider, asset: w.asset, offset: 0, connector_type: 'api', fields,
    group_by: dim ? [dim] : [], limit: Number(s['widget.params.limit']) || (w.type === 'table' ? 100 : 500),
    filters: [{account_id: {$equals_comparison: accountId}}, {user_id: {$equals_comparison: userId}}, {campaign_id: {$equals_comparison: Number(campaignId)}},
      {start_date: ym + '-01'}, {end_date: lastDay(ym)}, {date_interval: {$equals_comparison: 'automatic'}},
      {forecasting: {$equals_comparison: false}}, {anomaly_detection: {$equals_comparison: false}}, {ai_summary: {$equals_comparison: null}}]};
  if (sortKey) body.sort = [{[sortKey]: s['widget.params.sortDirection'] || 'desc'}];
  if (s['widget.params.filter.integrationCampaignId']) body.filters.push({integration_campaign_id: {$equals_comparison: s['widget.params.filter.integrationCampaignId']}});
  let last = null;
  for (const ct of ['api', 'warehouse', 'default']){
    body.connector_type = ct;
    let j = await read(body);
    /* Some sources want their own empty filters (e.g. Business Profile's location). */
    if (j.status !== 'ok' && /location/i.test(JSON.stringify(j.results || ''))){ body.filters.push({location: {$equals_comparison: ''}}); j = await read(body); }
    if (j.status === 'ok') return {rows: (j.results.rows || []).slice(0, 500), totals: j.results.totals || {}, ct};
    last = j;
    if (j.code === 401 || j.code === 404 && /campaign/i.test(JSON.stringify(j.results || ''))) break;
  }
  return {error: (last && JSON.stringify(last.results && last.results.messages || last.code)).slice(0, 200)};
}

/* Progress box in the corner. */
function ui(){
  let b = document.getElementById('edgeAAExport');
  if (!b){ b = document.createElement('div'); b.id = 'edgeAAExport';
    b.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;width:420px;max-height:70vh;overflow:auto;background:#171614;color:#fff;font:13px/1.45 system-ui,sans-serif;border-radius:12px;padding:14px 16px;box-shadow:0 20px 50px -20px rgba(0,0,0,.6)';
    document.body.appendChild(b); }
  return b;
}
const say = (t) => { ui().innerHTML = '<b>EDGE · AgencyAnalytics export</b><div style="margin-top:6px">' + t + '</div>'; };

async function run(opt){
  opt = opt || {};
  const months = opt.monthList || lastMonths(opt.months || 2);
  say('Reading clients…');
  /* Who is signed in: the account and user ids from the app's own queries. */
  const me = await read({provider: 'agency-analytics-v2', asset: 'account-setup-status', connector_type: 'default', operation: 'read', filters: [], offset: 0, limit: 1}).catch(() => null);
  const accountId = opt.accountId || (me && me.results && me.results.rows && me.results.rows[0] && me.results.rows[0].account_id);
  const userId = opt.userId;
  if (!accountId || !userId) throw new Error('Pass {accountId, userId} (both are in any query the app sends: account_id and user_id).');

  const camps = await read({provider: 'agency-analytics-v2', asset: 'campaign', connector_type: 'default', operation: 'read', filters: [{account_id: {$equals_comparison: accountId}}], offset: 0, limit: 1000, sort: [{company: 'asc'}]});
  const active = (camps.results.rows || []).filter(c => c.status === 'active' && (!opt.only || opt.only.indexOf(c.id) > -1));
  say('Reading reports…');
  const list = await read({operation: 'read-reports', provider: 'agency-analytics-reporting-v1', asset: 'scheduled-report', offset: 0, connector_type: 'default', limit: 1000,
    fields: ['campaign_ids', 'email', 'frequency', 'id', 'last_sent', 'name', 'report_id', 'send_next', 'status'],
    filters: [{account_id: {$equals_comparison: accountId}}, {campaign_group_title: {$equals_comparison: null}}, {campaign_id: {$equals_comparison: []}}, {delete_status: {$equals_comparison: 'active'}},
      {report_type: {$equals_comparison: null}}, {search: ''}, {status: {$equals_comparison: ''}}, {type: {$equals_comparison: ''}}, {user_id: {$equals_comparison: userId}}], sort: [{name: 'asc'}]});
  const reports = list.results.rows || [];

  const out = {v: 1, source: 'agencyanalytics', exportedAt: new Date().toISOString(), account: {id: accountId}, months, clients: []};
  let n = 0;
  for (const c of active){
    n++;
    const cl = {aa: {id: c.id, company: c.company, url: c.url, timezone: c.timezone, country: c.country, city: c.city, state: c.state, group: c.group_title || ''}, services: [], reports: [], data: {}, errors: []};
    const ic = await read({provider: 'agency-analytics-integrations-v1', asset: 'integration-campaign', connector_type: 'default', operation: 'read', filters: [{campaign_id: {$equals_comparison: c.id}}], offset: 0, limit: 200});
    cl.services = [...new Set((ic.results && ic.results.rows || []).map(x => x.service).filter(Boolean))];

    /* Reports: the scheduled one(s) for this client, plus the client's dashboard. */
    const mine = reports.filter(r => String(r.campaign && r.campaign.id || '') === String(c.id) || (r.campaign_ids || []).map(String).indexOf(String(c.id)) > -1);
    const docs = [];
    for (const r of mine){
      const sr = await read({provider: 'agency-analytics-reporting-v1', asset: 'scheduled-report', connector_type: 'default', operation: 'read', filters: [{id: {$equals_comparison: r.id}}], offset: 0, limit: 1});
      const row = sr.results && sr.results.rows && sr.results.rows[0];
      if (!row) { cl.errors.push('schedule ' + r.id + ' unreadable'); continue; }
      if (String(row.campaign_id) !== String(c.id)) continue;
      const rp = row.report_id ? await read({provider: 'agency-analytics-reporting-v1', asset: 'report', connector_type: 'default', operation: 'read', filters: [{id: {$equals_comparison: row.report_id}}], offset: 0, limit: 1}) : null;
      const d = rp && rp.results && rp.results.rows && rp.results.rows[0];
      const doc = d ? {name: d.name, type: d.report_type, format: d.report_format, coverPage: !!d.cover_page, toc: !!d.table_of_contents, dateComparison: !!d.date_comparison,
        comparisonType: d.comparison_type, includeToday: !!d.include_today, theme: d.theme_attributes || null,
        sections: (d.sections || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0)).map(s => ({name: s.name, widgets: (s.widgets || []).map(w => {
          const st = {}; (w.settings || []).forEach(x => { st[x.key] = x.value; });
          return {type: w.type, provider: w.provider || null, asset: w.asset || null, x: w.x, y: w.y, w: w.width, h: w.height, s: st};
        })}))} : null;
      if (doc) docs.push(doc);
      cl.reports.push({aaId: row.id, name: row.name || (row.report && row.report.name) || c.company,
        schedule: {frequency: row.frequency, status: row.status, timeframe: row.date_string, sendDay: row.send_day, sendTime: row.send_time, format: row.format,
          to: emails(row.email), subject: row.subject || '', message: row.message || '', html: row.wysiwyg_message || '', requiresApproval: !!row.requires_approval,
          skipWeekends: !!row.skip_weekends, clientCanChangeDates: !!row.can_users_change_date_range, lastSent: r.last_sent || null, nextSend: r.send_next || null},
        doc});
    }

    /* The numbers behind every data widget, month by month (deduplicated per client). */
    const seen = {};
    docs.forEach(doc => doc.sections.forEach(s => s.widgets.forEach(w => { if (w.provider && w.asset && (w.s || {})['widget.params.fields']) seen[sigOf(w)] = w; })));
    const sigs = Object.keys(seen);
    for (const ym of months){
      cl.data[ym] = {};
      let k = 0;
      for (const sig of sigs){
        k++;
        say(esc(c.company) + ' (' + n + ' of ' + active.length + ')<br>' + ym + ' · widget data ' + k + ' of ' + sigs.length);
        const res = await widgetQuery(accountId, userId, c.id, seen[sig], ym);
        if (res.error){ cl.errors.push(ym + ' ' + sig.split('|').slice(0, 2).join('/') + ': ' + res.error); continue; }
        cl.data[ym][sig] = {rows: res.rows, totals: res.totals};
        await sleep(opt.pause == null ? 60 : opt.pause);
      }
    }
    out.clients.push(cl);
  }
  window.__edgeAAExportData = out;
  const text = JSON.stringify(out);
  const errs = out.clients.reduce((t, x) => t + x.errors.length, 0);
  ui().innerHTML = '<b>EDGE · AgencyAnalytics export ready</b><div style="margin:6px 0">' + out.clients.length + ' clients · ' + out.clients.reduce((t, x) => t + x.reports.length, 0) + ' reports · ' +
    (text.length / 1048576).toFixed(1) + ' MB' + (errs ? ' · ' + errs + ' widget queries had no data' : '') + '</div><div>Press Ctrl+C (⌘C) now, then paste into EDGE › Reporting › Import from AgencyAnalytics.</div>' +
    '<textarea id="edgeAAExportText" style="width:100%;height:90px;margin-top:8px;font:11px monospace" readonly></textarea>';
  const ta = document.getElementById('edgeAAExportText'); ta.value = text; ta.focus(); ta.select();
  return {clients: out.clients.length, reports: out.clients.reduce((t, x) => t + x.reports.length, 0), bytes: text.length, errors: errs};
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

window.EDGE_AA_EXPORT = {run, read, widgetQuery, sigOf, lastMonths};
})();
