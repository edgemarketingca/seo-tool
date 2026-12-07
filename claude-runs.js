/* ==========================================================================
   MONTHLY CLAUDE CHECKS (due on the 26th)

   Some numbers can only be read by Claude in the team's Chrome: Google Ads,
   the social ad managers (Meta, YouTube, LinkedIn, X), the social pages, Search Console's AI
   report, and AgencyAnalytics while it is still running. Each of those is a
   "check" that is due on the 26th of every month.

   Every place that depends on a check shows its state (done, due on the 26th,
   due now, overdue) and three buttons:
     Ask Claude      a complete, ready-made instruction for Claude: what to
                     open, what to read, how to save it into the tool, which
                     accounts. Opens a new Claude chat with it filled in (and
                     copies it, in case the chat can't take it all).
     Every month     the same, asking Claude to set it up as a scheduled task
                     on the 26th.
     Mark done       for a check done by hand.
   A check also marks itself done when its data arrives (EDGE_ingest for the
   ad and social networks, EDGE_aaIngest for AgencyAnalytics, the Search
   Console AI sync for AI visibility).

   State: state.settings.claudeRuns = {jobKey: {at, by}} (synced to the team).
   Buttons are wired once, document-wide: any [data-cask], [data-cmonthly],
   [data-cdone] works wherever it is drawn.
   ========================================================================== */
(function () {
'use strict';
if (typeof document === 'undefined' || !document.getElementById('appShell')) return;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const S = () => (typeof state !== 'undefined' && state) ? state : {};
const DUE_DAY = 26, GRACE = 3, KEEP_MONTHS = 6;
const toast = (m, k) => { try{ if (window.EDGE_OS && EDGE_OS.fx) EDGE_OS.fx.toast(m, k || 'ok'); else if (typeof toastMsg === 'function') toastMsg(m, k); }catch(e){} };
const me = () => { try{ return (window.firebase && firebase.auth().currentUser && (firebase.auth().currentUser.displayName || firebase.auth().currentUser.email)) || 'someone'; }catch(e){ return 'someone'; } };
const ym = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
const monthName = m => new Date(m + '-15T12:00:00').toLocaleDateString('en-CA', {month: 'long', year: 'numeric'});
const dayName = d => d.toLocaleDateString('en-CA', {month: 'short', day: 'numeric'});
const TOOL = () => location.origin + location.pathname.replace(/index\.html$/, '');
const CH = () => (window.EDGE_OS && EDGE_OS.channels) || null;
const clients = () => (S().seoClients || []).filter(Boolean).filter(c => !(window.EDGE_groups && EDGE_groups.inactive(c)));

/* ---------- when a check is due ---------- */
function window26(now){
  now = now || new Date();
  const thisDue = new Date(now.getFullYear(), now.getMonth(), DUE_DAY);
  const start = now >= thisDue ? thisDue : new Date(now.getFullYear(), now.getMonth() - 1, DUE_DAY);
  const next = now >= thisDue ? new Date(now.getFullYear(), now.getMonth() + 1, DUE_DAY) : thisDue;
  return {start, next, thisDue};
}
function runs(){ const v = (S().settings || {}).claudeRuns; return v && typeof v === 'object' ? v : {}; }
function setRun(k, rec){ const st = S(); const cur = Object.assign({}, runs()); cur[k] = Object.assign({}, cur[k] || {}, rec); st.settings = Object.assign({}, st.settings || {}, {claudeRuns: cur}); try{ save(); }catch(e){} paintAll(); }

/* ---------- the checks ---------- */
const lastRead = srcs => { const ch = CH(); if (!ch) return 0; let t = 0; srcs.forEach(s => ch.list(s).forEach(a => { if ((a._at || 0) > t) t = a._at; })); return t; };
const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return ym(d); };
const thisMonth = () => ym(new Date());
const fmtPayload = '`await EDGE_ingest({source, collectedBy: "Claude (monthly check)", accounts: [{id, name, clientName, currency, months: {"YYYY-MM": {…}}, daily: [[date, spend, clicks, impressions, conversions]]}]})`';
const JOBS = {
  ads: {t: 'Google Ads', d: 'Every account’s month: spend, clicks, impressions, conversions, campaigns, conversion actions, keywords and search terms.', src: ['google_ads'],
    targets(){
      const ch = CH(), acc = ch ? ch.list('google_ads').map(a => { const c = ch.link(a); return '- ' + a.name + ' (' + a.id + ')' + (c ? ' → client "' + c.name + '"' : ' → not linked to a client yet'); }) : [];
      const want = clients().filter(c => c.adsOn && !(ch && ch.list('google_ads').some(a => (ch.link(a) || {}).id === c.id))).map(c => '- ' + c.name + (c.adsCustomerId ? ' (customer ID ' + c.adsCustomerId + ')' : '') + ': runs ads, account not read yet');
      return acc.concat(want);
    },
    how(){ return [
      'Open Google Ads (ads.google.com) in another tab. Use the manager account so every client account is listed.',
      'For each account, read ' + monthName(lastMonth()) + ' (full month) and ' + monthName(thisMonth()) + ' so far: impressions, clicks, conversions, cost (spend), phone calls; the campaigns table (name, cost, clicks, impressions, conversions); conversion actions (name, conversions); top keywords (keyword, clicks, impressions, cost, conversions); top search terms (term, clicks, impressions, conversions); daily rows if easy to export. Note any account warnings (suspended, limited by budget, policy).',
      'Save each account in the tool tab with ' + fmtPayload + ' using source "google_ads", both months in "months". A month sent again replaces itself; other months stay. Accounts are linked to clients by name.'
    ]; }},
  meta: {t: 'Social ads', d: 'Facebook & Instagram (Meta), YouTube, LinkedIn and X ads: spend, reach, impressions, clicks, results and campaigns, for every client set up under Social.', src: ['meta_ads', 'youtube_ads', 'linkedin_ads', 'x_ads'],
    targets(){
      const ch = CH(), out = [];
      let T = []; try{ T = window.EDGE_DS && EDGE_DS.analysisTargets ? EDGE_DS.analysisTargets() : []; }catch(e){}
      const where = {meta: 'Meta Ads Manager', youtube: 'Google Ads (video campaigns)', linkedin: 'LinkedIn Campaign Manager', x: 'X Ads'};
      T.filter(t => t.paidSocial && t.paidSocial.on).forEach(t => {
        out.push('- ' + t.name + ': ' + Object.keys(t.paidSocial.networks).map(k => { const n = t.paidSocial.networks[k]; return where[k] + (n.account ? ' account ' + n.account : ' (find the account by the client’s name)') + (n.business ? ', business ' + n.business : ''); }).join('; ') + (t.note ? ' · note: ' + t.note : ''));
      });
      if (ch) ['meta_ads', 'youtube_ads', 'linkedin_ads', 'x_ads'].forEach(src => ch.list(src).forEach(a => { const c = ch.link(a); if (!c || !T.some(t => t.id === c.id && t.paidSocial && t.paidSocial.on)) out.push('- ' + a.name + ' (' + src + ', ' + a.id + ')' + (c ? ' → client "' + c.name + '"' : ' → not linked to a client yet')); }));
      return out;
    },
    how(){ return [
      'Read the FULL month of ' + monthName(lastMonth()) + ', plus ' + monthName(thisMonth()) + ' so far. This is due on the 26th; if you run it later (even early next month), still read every complete month that is missing, so nothing is skipped.',
      'Go slowly, one client and one network at a time, and check each number on screen before saving. Read only: never change a campaign, budget or setting.',
      'Facebook & Instagram: Meta Ads Manager (adsmanager.facebook.com), switch to the client’s ad account (use the account ID below; the business portfolio switcher is top left). YouTube: Google Ads (ads.google.com), the client’s account, Campaigns filtered to Video. LinkedIn: Campaign Manager (linkedin.com/campaignmanager), the account below. X: ads.x.com, the account below.',
      'For each account read: amount spent, reach (YouTube: views), impressions, link clicks, results (the campaign’s goal: leads, purchases, landing page views…), and the campaigns table (name, spent, reach or views, clicks, results).',
      'Save each account in the tool tab with ' + fmtPayload + ' using source "meta_ads", "youtube_ads", "linkedin_ads" or "x_ads", id = the ad account ID, clientName = the client. Both months go in "months"; a month sent again replaces itself, months older than 6 are dropped.'
    ]; }},
  social: {t: 'Social media', d: 'Facebook, Instagram, YouTube, LinkedIn and X pages for every client (the ones EDGE posts for and the ones EDGE runs ads for): followers, reach, impressions, engagement, posts and the top posts.', src: ['facebook', 'instagram', 'youtube', 'linkedin', 'x'],
    targets(){
      let T = []; try{ T = window.EDGE_DS && EDGE_DS.analysisTargets ? EDGE_DS.analysisTargets() : []; }catch(e){}
      return T.filter(t => Object.keys(t.social || {}).length).map(t => '- ' + t.name + ': ' + Object.keys(t.social).map(k => k + ' ' + t.social[k]).join(', ') + (t.note ? ' · note: ' + t.note : ''));
    },
    how(){ return [
      'Read the FULL month of ' + monthName(lastMonth()) + ', plus ' + monthName(thisMonth()) + ' so far. Due on the 26th; if you run it later, still read every complete month that is missing.',
      'Go slowly: one client, one network at a time, with the team’s access. Facebook and Instagram: Meta Business Suite → Insights (business.facebook.com). YouTube: YouTube Studio → Analytics for the channel. LinkedIn: the company page → Analytics. X: analytics on the profile (x.com/i/account_analytics or the post analytics).',
      'Facebook: followers (end of month), newFollowers, reach, impressions, engagement, posts, pageViews, videoViews. Instagram: followers, newFollowers, reach, impressions, engagement, posts, profileViews, websiteClicks. YouTube: followers (= subscribers), newFollowers, impressions, videoViews, engagement, posts (= videos published), watchMinutes. LinkedIn: followers, newFollowers, impressions, clicks, engagement, posts. X: followers, newFollowers, impressions, engagement, clicks, posts. For every network also topPosts: up to 5 [{date, text, reach or impressions or videoViews, engagement, url, image}].',
      'Save each network with ' + fmtPayload + ' using source "facebook", "instagram", "youtube", "linkedin" or "x", id = the page id or handle, clientName = the client. Months older than 6 are dropped.'
    ]; }},
  aivis: {t: 'AI visibility', d: 'Google AI Overviews and AI Mode impressions from Search Console (Google shows them on screen only), for every client. The tracker pulls GA4 and runs the AI Overview checks on the 27th by itself.', src: [],
    targets(){ return clients().filter(c => c.website).map(c => '- ' + c.name + ': ' + String(c.website).replace(/^https?:\/\//, '').replace(/\/$/, '')); },
    how(){ return [
      'In the tool tab, open SEO, then any client’s SEO tab (AI visibility), and choose “Run for this client ▾” → “Sync Google AI impressions”. It opens Search Console’s Generative AI report in a new tab for every client the tracker knows; read the report there as the page asks (daily impressions for the last 3 months, pages for last month) until the tool says the sync is done.',
      'Then, for each client below, look at the AI visibility card on the client’s Dashboard tab: every source should say “Collecting”. If “Google AI Overviews & AI Mode” is not collecting for one, tell me which. Don’t press “Run checks now” (it costs DataForSEO credits) unless I ask.'
    ]; }},
  aa: {t: 'AgencyAnalytics numbers', d: 'Only while AgencyAnalytics is still running: re-reads the imported widgets’ numbers so the imported report pages keep showing new months.', src: [], optional: true,
    targets(){ return clients().filter(c => c.reports && c.reports.client && c.reports.client.aa).map(c => '- ' + c.name); },
    how(){ return [
      'Open AgencyAnalytics (edgemarketing.clientseoreport.com) in my Chrome. Read only: never change anything there.',
      'Run the tool’s read-only exporter (tools/aa-export.js in the edgemarketingca/seo-tool-src repo) on the AgencyAnalytics tab for the last 2 months, then in the tool open Reporting → Import from AgencyAnalytics and import the export (it keeps every layout and pauses emails), or call EDGE_aaIngest(clientId, {months}) for the numbers only.'
    ]; }}
};
function lastAt(k){
  const J = JOBS[k], r = runs()[k] || {};
  return Math.max(r.at || 0, J && J.src.length ? lastRead(J.src) : 0);
}
function status(k, now){
  now = now || new Date();
  const W = window26(now), at = lastAt(k), r = runs()[k] || {};
  if (r.off) return {k, state: 'off', label: 'Turned off', at};
  if (at >= W.start.getTime()) return {k, state: 'done', label: 'Done ' + dayName(new Date(at)), next: W.next, at};
  if (now >= W.thisDue){
    const late = now.getTime() > W.thisDue.getTime() + GRACE * 864e5;
    return {k, state: late ? 'late' : 'due', label: late ? 'Overdue since ' + dayName(W.thisDue) : 'Due today', at};
  }
  /* before this month's 26th and nothing since last month's: last month was missed */
  return at ? {k, state: 'late', label: 'Missed ' + dayName(W.start), at} : {k, state: 'due', label: 'Never run · due ' + dayName(W.next), at};
}
const due = () => Object.keys(JOBS).filter(k => { const s = status(k); return s.state === 'due' || s.state === 'late'; });

/* ---------- the instruction for Claude ---------- */
function prompt(keys, monthly){
  keys = keys.filter(k => JOBS[k]);
  const parts = keys.map((k, i) => {
    const J = JOBS[k], T = J.targets();
    return (keys.length > 1 ? (i + 1) + '. ' : '') + J.t.toUpperCase() + ' — ' + J.d + '\n' +
      J.how().map(x => '   • ' + x).join('\n') + '\n' +
      (T.length ? '   Accounts / clients (' + T.length + '):\n' + T.slice(0, 120).map(x => '   ' + x).join('\n') + (T.length > 120 ? '\n   …and ' + (T.length - 120) + ' more listed in the tool.' : '') : '   (Nothing listed yet: read every account you can see and link them by client name.)');
  });
  const head = (monthly ? 'Set up a scheduled task that runs on the ' + DUE_DAY + 'th of every month at 9:00 am and does the following, then do it once now.\n\n' : '') +
    'Use Claude in Chrome. Open the EDGE tool at ' + TOOL() + ' in my Chrome (I’m already signed in) and keep that tab open: it is where the numbers are saved.\n' +
    'Monthly check' + (keys.length > 1 ? 's' : '') + ' due on the ' + DUE_DAY + 'th:\n\n';
  const tail = '\n\nRules: read only, never change settings, budgets, campaigns or posts anywhere. Stop and tell me if a site asks for a password, a code or a CAPTCHA. The tool keeps the last ' + KEEP_MONTHS + ' months and drops older ones by itself. ' +
    'When you’re done, in the tool tab run `EDGE_claude.markDone(' + keys.map(k => '"' + k + '"').join(', ') + ')` and tell me what you read, anything you couldn’t read, and anything that needs attention (spend with no conversions, big drops, warnings).';
  return head + parts.join('\n\n') + tail;
}
async function ask(keys, monthly){
  const p = prompt(keys, monthly);
  let copied = false;
  try{ await navigator.clipboard.writeText(p); copied = true; }catch(e){}
  const url = 'https://claude.ai/new?q=' + encodeURIComponent(p);
  if (url.length < 7500) window.open(url, '_blank', 'noopener');
  else window.open('https://claude.ai/new', '_blank', 'noopener');
  toast(url.length < 7500 ? 'Claude opened with the instructions' + (copied ? ' (also copied)' : '') : 'Instructions copied: paste them into the new Claude chat', 'ok');
  return p;
}

/* ---------- drawing ---------- */
const DOT = {done: '#1E9E5A', due: '#E87722', late: '#D93B30', off: '#A0A8AE'};
function chip(k){ const s = status(k); return '<span class="cr-chip ' + s.state + '" title="Monthly Claude check · ' + esc(JOBS[k].t) + '"><i></i>' + esc(s.state === 'done' ? s.label + ' · next ' + dayName(s.next) : s.label) + '</span>'; }
/* A strip for one or more checks: what, state, and the buttons. */
function panel(keys, opts){
  opts = opts || {};
  keys = keys.filter(k => JOBS[k]);
  const rows = keys.map(k => { const J = JOBS[k], s = status(k);
    return '<div class="cr-row ' + s.state + '" data-crow="' + k + '"><span class="cr-dot" style="background:' + DOT[s.state] + '"></span><div class="cr-t"><b>' + esc(J.t) + '</b><small>' + esc(s.label) + (s.state === 'done' ? ' · next on ' + esc(dayName(s.next)) : '') + (s.at && s.state !== 'done' ? ' · last ' + esc(dayName(new Date(s.at))) : '') + '</small></div>' +
      '<span class="cr-sp"></span>' +
      '<button type="button" class="cr-b go" data-cask="' + k + '" title="Opens Claude with everything it needs to do this check">' + svgSpark + 'Ask Claude</button>' +
      '<button type="button" class="cr-b" data-cmonthly="' + k + '" title="Asks Claude to set this up as a scheduled task on the ' + DUE_DAY + 'th">Every month</button>' +
      (s.state === 'done' ? '' : '<button type="button" class="cr-b ghost" data-cdone="' + k + '">Mark done</button>') + '</div>'; }).join('');
  return '<section class="cr-panel' + (opts.compact ? ' compact' : '') + '"><div class="cr-h"><span class="cr-ic">' + svgSpark + '</span><div><b>' + esc(opts.title || 'Monthly Claude check' + (keys.length > 1 ? 's' : '')) + '</b><small>Due on the ' + DUE_DAY + 'th of every month · read in Chrome by Claude</small></div>' +
    (keys.length > 1 ? '<span class="cr-sp"></span><button type="button" class="cr-b go" data-cask="' + keys.join(',') + '">' + svgSpark + 'Ask Claude to run ' + (due().filter(k => keys.indexOf(k) > -1).length ? 'the due ones' : 'all') + '</button>' : '') + '</div>' + rows + '</section>';
}
const svgSpark = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/></svg>';
function paintAll(){ document.querySelectorAll('[data-crhost]').forEach(h => { const keys = h.dataset.crhost.split(','); h.innerHTML = panel(keys, {title: h.dataset.crtitle || '', compact: h.hasAttribute('data-crcompact')}); }); }

document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('[data-cask],[data-cmonthly],[data-cdone]');
  if (!a) return;
  e.preventDefault(); e.stopPropagation();
  if (a.dataset.cask){ const keys = a.dataset.cask.split(','); const d = due().filter(k => keys.indexOf(k) > -1); ask(keys.length > 1 && d.length ? d : keys, false); }
  else if (a.dataset.cmonthly) ask(a.dataset.cmonthly.split(','), true);
  else if (a.dataset.cdone){ setRun(a.dataset.cdone, {at: Date.now(), by: me()}); toast(JOBS[a.dataset.cdone].t + ' check marked done', 'ok'); }
}, true);

/* ---------- checks mark themselves done when their data arrives ---------- */
function hook(){
  if (window.EDGE_ingest && !window.EDGE_ingest.__cr){
    const orig = window.EDGE_ingest;
    window.EDGE_ingest = async p => { const r = await orig(p); try{ Object.keys(JOBS).forEach(k => { if (JOBS[k].src.indexOf(p && p.source) > -1) setRun(k, {at: Date.now(), by: (p && p.collectedBy) || me()}); }); }catch(e){} return r; };
    window.EDGE_ingest.__cr = 1;
  }
  if (window.EDGE_aaIngest && !window.EDGE_aaIngest.__cr){
    const orig = window.EDGE_aaIngest;
    window.EDGE_aaIngest = async (id, rec) => { const r = await orig(id, rec); try{ setRun('aa', {at: Date.now(), by: me()}); }catch(e){} return r; };
    window.EDGE_aaIngest.__cr = 1;
  }
  if (window.AIVis && AIVis.gscSyncStatus && !AIVis.__cr){
    AIVis.__cr = 1;
    setInterval(() => { try{ const st = AIVis.gscSyncStatus(); if (st && st.done && st.done.at && st.done.at > ((runs().aivis || {}).at || 0)) setRun('aivis', {at: st.done.at, by: me()}); }catch(e){} }, 15000);
  }
}
hook(); setTimeout(hook, 3000); setTimeout(hook, 12000);

/* ---------- styles ---------- */
const css = `
.cr-panel{border:1px solid #E6E8EB;background:linear-gradient(180deg,#fff,#FBFCFC);border-radius:16px;padding:14px 16px;margin:16px 0;font-family:Inter,system-ui,sans-serif}
.cr-h{display:flex;align-items:center;gap:10px;margin-bottom:6px}
.cr-h b{display:block;font-size:13.5px;color:#171614}
.cr-h small{display:block;font-size:11.5px;color:#8A949C;margin-top:1px}
.cr-ic{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:#FFF1E6;color:#C35A10;flex:none}
.cr-sp{flex:1}
.cr-row{display:flex;align-items:center;gap:10px;padding:9px 4px;border-top:1px solid #F0F1F3;flex-wrap:wrap}
.cr-row:first-of-type{border-top:0}
.cr-dot{width:9px;height:9px;border-radius:50%;flex:none;box-shadow:0 0 0 3px rgba(0,0,0,.04)}
.cr-row.due .cr-dot,.cr-row.late .cr-dot{animation:crPulse 1.8s ease-in-out infinite}
@keyframes crPulse{50%{box-shadow:0 0 0 6px rgba(232,119,34,.12)}}
.cr-t{min-width:0}
.cr-t b{display:block;font-size:13px;color:#2B3640}
.cr-t small{display:block;font-size:11.5px;color:#8A949C}
.cr-row.late .cr-t small{color:#C2302E;font-weight:600}
.cr-row.due .cr-t small{color:#B4520E;font-weight:600}
.cr-b{display:inline-flex;align-items:center;gap:6px;border:1px solid #E1E4E7;background:#fff;border-radius:9px;padding:6px 11px;font:600 12px Inter,system-ui,sans-serif;color:#2B3640;cursor:pointer;transition:background .15s,border-color .15s,transform .15s,box-shadow .15s}
.cr-b:hover{border-color:#c6ccd1;transform:translateY(-1px)}
.cr-b.go{background:#171614;border-color:#171614;color:#fff}
.cr-b.go:hover{box-shadow:0 8px 18px -10px rgba(0,0,0,.5)}
.cr-b.ghost{border-color:transparent;background:transparent;color:#5d6a73}
.cr-panel.compact{padding:10px 12px;margin:10px 0}
.conn-cr{display:inline-flex;align-items:center;gap:8px;margin-left:4px}
.cr-chip{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:3px 10px;font:600 11px Inter,system-ui,sans-serif;background:#F2F4F5;color:#4B5560}
.cr-chip i{width:7px;height:7px;border-radius:50%;background:currentColor}
.cr-chip.done{background:#EAF7EF;color:#1E7A45}.cr-chip.due{background:#FFF1E6;color:#B4520E}.cr-chip.late{background:#FFEDEF;color:#B42335}
`;
const st = document.createElement('style'); st.id = 'crCss'; st.textContent = css; (document.head || document.documentElement).appendChild(st);

window.EDGE_claude = {jobs: JOBS, status, due, chip, panel, prompt, ask, paintAll, KEEP_MONTHS, DUE_DAY,
  markDone: (...keys) => { keys.flat().forEach(k => { if (JOBS[k]) setRun(k, {at: Date.now(), by: 'Claude'}); }); return keys; },
  turnOff: (k, off) => setRun(k, {off: !!off})};
})();
