/* ==========================================================================
   SEO › Team tracker: live sync from the Deep SEO Audit folder in Drive

   Source (shared "Anyone with the link · Viewer", read with the tool's Google
   API key through the Drive API, so nobody has to sign in to Google):

     Deep SEO Audit/
       <Month YYYY>/                     the newest month that has a Fleet Summary wins
         SEO Fleet Summary — YYYY-MM     Lights, Scoreboard (each client links to its
                                         audit), "Top 5 — <pillar>" tables, Notes
         <Client> — SEO Audit — YYYY-MM  "Pages to fix" tables under each pillar
       Content Sweep/
         <Client> — Content Sweep — YYYY-MM
         <Client> - Page Copy for Revision - <Month YYYY>

   What a sync does (in the team workspace, users/{uid}/tracker_*):
     · board/settings  month, lights, scoreboard, pillar scores, links, data issues
     · board/pages     each client's "Pages to fix" (what a split-off card lists)
     · cards           one card per "Top 5" row, in the task pool. A card someone
                       has assigned, moved or finished is never touched again; an
                       untouched card from an older month is archived when a new
                       month arrives (kept, just out of the pool). The same task
                       in the same month updates its card instead of adding one.
     · push            each content sweep client gets links to its sweep and copy
                       docs; a client whose sweep doc is from this month or later
                       is added to Content sweep if it isn't there yet.
   Only one browser syncs at a time (a lock in board/sync), at most every 10 min
   unless someone presses "Sync now".
   ========================================================================== */
(function (root) {
'use strict';

const DEFAULT_ROOT = '1wSmKtCF0gtOi2JdTbjRO7kUHGAoyOguF';   /* EDGE Marketing › Everything AI › Deep SEO Audit */
const API = 'https://www.googleapis.com/drive/v3/files';
const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const PILLAR_ORDER = ['keywords', 'content', 'meta', 'schema', 'citations', 'speed'];
const SECTION = {   /* "Top 5 — <heading>" → how its cards are filed */
  keywords:  {letter: 'k', group: 'Fleet · Keywords',           base: 100},
  content:   {letter: 'c', group: 'Fleet · Content',            base: 200},
  schema:    {letter: 's', group: 'Fleet · Schema & technical', base: 300},
  meta:      {letter: 'm', group: 'Fleet · Meta tags',          base: 400},
  citations: {letter: 'g', group: 'Fleet · Citations',          base: 500}
};

/* ---------- small helpers ---------- */
const clean = s => String(s == null ? '' : s).replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const norm = s => clean(s).toLowerCase().replace(/\*/g, '').replace(/&/g, ' and ').replace(/[’`]/g, "'").replace(/[^a-z0-9' -]+/g, ' ').replace(/\s+/g, ' ').trim();
const toks = s => norm(s).split(/[ -]/).filter(Boolean);
const STOP = new Set(['and', 'the', 'of']);
const ymName = ym => { const [y, m] = String(ym).split('-').map(Number); return (MONTHS[m - 1] || '').replace(/^./, c => c.toUpperCase()) + ' ' + y; };
const docUrl = id => 'https://docs.google.com/document/d/' + id + '/edit';
const folderUrl = id => 'https://drive.google.com/drive/folders/' + id;
const docIdOf = href => { const m = decodeURIComponent(String(href || '')).match(/\/document\/d\/([a-zA-Z0-9_-]{20,})/); return m ? m[1] : null; };
const sig = o => JSON.stringify([o.title || '', o.detail || '', (o.clients || []).join('|')]);
const num = v => { const s = clean(v).replace(/[^0-9.\-]/g, ''); return s === '' || s === '-' ? null : Number(s); };

/* How well a short name ("APRCW", "Black Rock") stands for a full one. 0 = not at all. */
function nameScore(short, full){
  const a = toks(short), b = toks(full);
  if (!a.length || !b.length) return 0;
  if (norm(short) === norm(full)) return 3;
  if (a.length <= b.length && a.every((t, i) => b[i] === t)) return 2;
  const ini = b.filter(t => !STOP.has(t)).map(t => t[0]).join('');
  if (a.length === 1 && a[0].length >= 2 && a[0] === ini) return 2;
  return 0;
}
/* Split a "Clients" cell: commas and semicolons outside brackets, notes in brackets or after a colon dropped. */
function splitClients(cell){
  const out = [], seen = new Set();
  let depth = 0, cur = '';
  const push = () => {
    let n = clean(cur.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').replace(/:.*$/, '')).replace(/^(and|plus|also)\s+/i, '').replace(/[.;,]+$/, '');
    if (n && n.length <= 60 && !seen.has(n.toLowerCase())){ seen.add(n.toLowerCase()); out.push(n); }
    cur = '';
  };
  for (const ch of String(cell || '')){
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if ((ch === ',' || ch === ';') && !depth){ push(); continue; }
    cur += ch;
  }
  push();
  return out;
}

/* ---------- reading a Google Doc's HTML into headings, paragraphs and tables ---------- */
function blocks(html){
  let doc;
  try{
    const pol = (root.trustedTypes && root.trustedTypes.createPolicy) ? root.trustedTypes.createPolicy('trk' + Math.random().toString(36).slice(2), {createHTML: s => s}) : null;
    doc = new DOMParser().parseFromString(pol ? pol.createHTML(html) : html, 'text/html');
  }catch(e){ doc = new DOMParser().parseFromString(html, 'text/html'); }
  const out = [];
  const walk = el => {
    for (const n of el.children){
      const tag = n.tagName;
      if (/^H[1-6]$/.test(tag)) out.push({t: 'h', level: +tag[1], text: clean(n.textContent)});
      else if (tag === 'TABLE') out.push({t: 'table', rows: [...n.querySelectorAll('tr')].map(tr => [...tr.children].map(td => ({text: clean(td.textContent), links: [...td.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))})))});
      else if (tag === 'P' || tag === 'LI'){ const t = clean(n.textContent); if (t) out.push({t: 'p', text: t}); }
      else walk(n);
    }
  };
  walk(doc.body || doc.documentElement);
  return out;
}
const headerIs = (tbl, first) => tbl.rows.length && norm(tbl.rows[0][0] && tbl.rows[0][0].text) === norm(first);

/* ---------- the Fleet Summary ---------- */
function parseFleet(html, name){
  const B = blocks(html);
  const ymM = String(name || '').match(/(\d{4})-(\d{2})/) || (B.find(b => /run month/i.test(b.text || '')) || {text: ''}).text.match(/(\d{4})-(\d{2})/);
  const ym = ymM ? ymM[1] + '-' + ymM[2] : null;
  const out = {ym, audited: null, lights: null, rows: [], tasks: [], notes: [], sweepDone: []};
  const head = B.find(b => b.t === 'p' && /clients audited/i.test(b.text));
  if (head){ const m = head.text.match(/clients audited:\s*(\d+)/i); if (m) out.audited = +m[1]; }
  let section = null;
  for (const b of B){
    if (b.t === 'h'){
      const t = b.text.toLowerCase();
      const top = t.match(/^top\s*\d+\s*[—–-]\s*(.+)$/);
      section = top ? (/keyword/.test(top[1]) ? 'keywords' : /content/.test(top[1]) ? 'content' : /schema|technical/.test(top[1]) ? 'schema' : /meta/.test(top[1]) ? 'meta' : /citation|profile/.test(top[1]) ? 'citations' : null)
              : (/^notes?\b/.test(t) ? 'notes' : /content sweep/.test(t) ? 'sweepdone' : null);
      continue;
    }
    if (b.t === 'p' && section === 'notes'){ out.notes.push(b.text); continue; }
    if (b.t !== 'table') continue;
    if (headerIs(b, 'Light')){
      out.lights = {};
      b.rows.slice(1).forEach(r => { const k = (r[0].text.match(/green|yellow|red/i) || [''])[0].toLowerCase(); if (k) out.lights[k] = num(r[1] && r[1].text) || 0; });
    } else if (section === 'sweepdone' && headerIs(b, 'Client')){
      /* "Content Sweep Complete": the clients whose sweep is done, with this month's Content score and a status */
      const h = b.rows[0].map(c => norm(c.text));
      const sc = h.findIndex((x, i) => i && /content/.test(x)), st = h.findIndex(x => /status/.test(x));
      b.rows.slice(1).forEach(r => {
        const full = clean(r[0].text).replace(/\s*\*+\s*$/, '');
        if (full) out.sweepDone.push({full, content: sc > -1 && r[sc] ? num(r[sc].text) : null, status: st > -1 && r[st] ? clean(r[st].text) : ''});
      });
    } else if (headerIs(b, 'Client')){
      const h = b.rows[0].map(c => norm(c.text));
      const col = k => h.findIndex(x => x.startsWith(k));
      b.rows.slice(1).forEach(r => {
        const full = clean(r[0].text).replace(/\s*\*+\s*$/, '');
        if (!full) return;
        const light = clean(r[col('light')] ? r[col('light')].text : '').charAt(0).toUpperCase();
        out.rows.push({
          full, health: num(r[col('health')] && r[col('health')].text), light: /[GYR]/.test(light) ? light : '',
          scores: PILLAR_ORDER.map(p => { const i = col(p === 'meta' ? 'meta' : p); return i > -1 && r[i] ? num(r[i].text) : null; }),
          audit: r[0].links.map(docIdOf).find(Boolean) || null
        });
      });
    } else if (section && SECTION[section] && b.rows.length && norm(b.rows[0][1] && b.rows[0][1].text) === 'task'){
      b.rows.slice(1).forEach((r, i) => {
        const task = clean(r[1] && r[1].text);
        if (!task) return;
        out.tasks.push({pillar: section, rank: num(r[0].text) || i + 1, task, cell: clean(r[2] && r[2].text), why: clean(r[3] && r[3].text)});
      });
    }
  }
  return out;
}

/* ---------- a deep audit's "Pages to fix" ----------
   Each row is [kind, page, issue]: c content, s schema, m meta, t speed/technical, g citations.
   The Citations section has no Pages to fix: it has a Check | Result table (Claimed, Rating ≥4.0,
   Services aligned, NAP matches site, Photos ≥20). Its failing checks become g rows, and so does a
   "Watch:" note, so the Content sweep's Citations step can say what to fix like the other steps. */
const PARSER = 3;   /* bump when parseAudit or parseMetrics reads more, so the next sync re-reads this month's audits */
function parseAudit(html){
  const rows = [];
  let kind = 'c';
  for (const b of blocks(html)){
    if (b.t === 'h' && b.level <= 2){ const t = b.text.toLowerCase(); kind = /citation|business profile/.test(t) ? 'g' : /schema/.test(t) ? 's' : /content/.test(t) ? 'c' : /meta/.test(t) ? 'm' : /speed|technical/.test(t) ? 't' : kind; continue; }
    if (b.t === 'table' && headerIs(b, 'Page')) b.rows.slice(1).forEach(r => { const p = clean(r[0] && r[0].text), i = clean(r[1] && r[1].text); if (p) rows.push([kind, p, i]); });
    else if (kind === 'g' && b.t === 'table' && headerIs(b, 'Check')) b.rows.slice(1).forEach(r => { const c = clean(r[0] && r[0].text), res = clean(r[1] && r[1].text); if (c && /^fail/i.test(res)) rows.push(['g', c, res]); });
    else if (kind === 'g' && b.t === 'p' && /^watch:/i.test(b.text)) rows.push(['g', 'Watch', clean(b.text.replace(/^watch:\s*/i, ''))]);
  }
  return rows;
}

/* ---------- a deep audit's Content metrics ----------
   The Content section opens with a Metric | Value table: H1 quality, FAQ coverage, AI page summaries and
   Word count in range, each a percentage ("23.1% of 13 eligible pages"). Kept per client so each Content
   sweep step can be coloured by its own number (FAQs by FAQ coverage …), not just the Content pillar. */
const METRIC_KEYS = [['faq', /faq/], ['summaries', /summar/], ['words', /word/], ['h1', /\bh1\b/]];
function pct(v){
  const t = clean(v);
  let m = t.match(/(-?\d+(?:\.\d+)?)\s*%/); if (m) return +m[1];
  m = t.match(/(\d+)\s*of\s*(\d+)/i); if (m && +m[2]) return Math.round(+m[1] / +m[2] * 1000) / 10;
  return null;
}
function parseMetrics(html){
  const out = {};
  let inContent = false;
  for (const b of blocks(html)){
    if (b.t === 'h' && b.level <= 2){ inContent = /content/i.test(b.text) && !/sweep/i.test(b.text); continue; }
    if (!inContent || b.t !== 'table' || !headerIs(b, 'Metric')) continue;
    b.rows.slice(1).forEach(r => {
      const label = norm(r[0] && r[0].text), v = pct(r[1] && r[1].text);
      const k = METRIC_KEYS.find(([, re]) => re.test(label));
      if (k && v != null && out[k[0]] == null) out[k[0]] = v;
    });
  }
  return out;
}

/* ---------- card type for a Top 5 row ---------- */
function typeFor(t){
  const s = t.task.toLowerCase();
  if (t.pillar === 'content'){ if (/faq/.test(s)) return ['faq']; if (/summar/.test(s)) return ['summary']; if (/crawler|can.t read|speed|load|mobile|503|error/.test(s)) return ['technical', 'content']; return ['content']; }
  if (t.pillar === 'schema') return /schema|json-?ld|structured/.test(s) ? ['schema'] : ['technical'];
  return [t.pillar];
}
const prioFor = rank => rank <= 2 ? 'high' : rank <= 4 ? 'med' : 'low';

/* ---------- Drive (public files, the tool's API key) ---------- */
function drive(key, fetchFn){
  const f = fetchFn || root.fetch.bind(root);
  const get = async (url, as) => {
    const r = await f(url, {credentials: 'omit'});
    if (!r.ok){
      let msg = '';
      try{ msg = (await r.json()).error.message; }catch(e){}
      const err = new Error(msg || ('Drive answered ' + r.status)); err.status = r.status; throw err;
    }
    return as === 'text' ? r.text() : r.json();
  };
  return {
    async list(folder){
      let files = [], page = '';
      for (let i = 0; i < 10; i++){
        const q = encodeURIComponent("'" + folder + "' in parents and trashed = false");
        const j = await get(API + '?q=' + q + '&fields=nextPageToken,files(id,name,mimeType,modifiedTime)&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true' + (page ? '&pageToken=' + page : '') + '&key=' + key);
        files = files.concat(j.files || []);
        if (!j.nextPageToken) break;
        page = j.nextPageToken;
      }
      return files;
    },
    html: id => get(API + '/' + id + '/export?mimeType=text%2Fhtml&key=' + key, 'text')
  };
}

/* ---------- the sync ---------- */
async function run(o){
  const fdb = o.fdb, uid = o.uid, key = o.key;
  if (!fdb || !uid || !key) return {skipped: 'not signed in'};
  const P = p => 'users/' + uid + '/tracker_' + p;
  const nested = v => Array.isArray(v) ? v.some(x => Array.isArray(x) || nested(x)) : (v && typeof v === 'object') ? Object.values(v).some(nested) : false;
  const enc = d => { const r = {}; for (const k in d){ const v = d[k]; r[k] = (v && typeof v === 'object' && nested(v)) ? {__json: JSON.stringify(v)} : v; } return r; };
  const dec = d => { if (!d) return d; const r = {}; for (const k in d){ const v = d[k]; if (v && typeof v === 'object' && typeof v.__json === 'string'){ try{ r[k] = JSON.parse(v.__json); continue; }catch(e){} } r[k] = v; } return r; };
  const lockRef = fdb.doc(P('board/sync'));
  const now = Date.now();
  let prev = {};
  const mine = await fdb.runTransaction(async tx => {
    const s = await tx.get(lockRef);
    prev = s.exists ? s.data() : {};
    if (prev.lockUntil && prev.lockUntil > now) return false;
    if (!o.force && prev.lastRun && now - prev.lastRun < (o.minGap || 10 * 60e3)) return false;
    tx.set(lockRef, {lockUntil: now + 3 * 60e3, lockBy: o.who || ''}, {merge: true});
    return true;
  });
  if (!mine) return {skipped: 'recent'};

  const log = o.log || (() => {});
  const result = {ok: false, at: now, by: o.who || '', month: null, added: 0, updated: 0, archived: 0, sweepAdded: 0, pages: 0};
  try{
    const D = drive(key, o.fetch);
    const rootId = o.root || DEFAULT_ROOT;
    let top;
    try{ top = await D.list(rootId); }
    catch(e){
      if (e.status === 404 || e.status === 403) throw Object.assign(new Error('The Deep SEO Audit folder isn’t readable yet. A Manager of the EDGE Marketing shared drive needs to set it to “Anyone with the link · Viewer”.'), {code: 'not-shared'});
      throw e;
    }
    const folders = top.filter(f => f.mimeType === 'application/vnd.google-apps.folder');
    const months = folders.map(f => { const m = clean(f.name).toLowerCase().match(/^([a-z]+)\s+(\d{4})$/); const mi = m ? MONTHS.indexOf(m[1]) : -1; return mi > -1 ? {f, n: +m[2] * 12 + mi} : null; }).filter(Boolean).sort((a, b) => b.n - a.n);
    const sweepFolder = folders.find(f => /content\s*sweep/i.test(f.name));

    /* newest month with a Fleet Summary */
    let monthFolder = null, fleetFile = null, monthFiles = [];
    for (const m of months){
      const files = await D.list(m.f.id);
      const fs = files.find(f => f.mimeType === 'application/vnd.google-apps.document' && /fleet\s*summary/i.test(f.name));
      if (fs){ monthFolder = m.f; fleetFile = fs; monthFiles = files; break; }
    }
    if (!fleetFile) throw Object.assign(new Error('No month folder in Deep SEO Audit has a Fleet Summary yet.'), {code: 'no-fleet'});
    log('Reading ' + fleetFile.name);
    const fleet = parseFleet(await D.html(fleetFile.id), fleetFile.name);
    if (!fleet.ym) throw new Error('Couldn’t tell which month ' + fleetFile.name + ' is for.');
    result.month = ymName(fleet.ym);

    /* what's there now */
    const setRef = fdb.doc(P('board/settings')), pagesRef = fdb.doc(P('board/pages'));
    const [setSnap, pagesSnap, cardSnap, pushSnap] = await Promise.all([setRef.get(), pagesRef.get(), fdb.collection(P('cards')).get(), fdb.collection(P('push')).get()]);
    const settings = setSnap.exists ? dec(setSnap.data()) : {};
    const pagesDoc = pagesSnap.exists ? dec(pagesSnap.data()) : null;
    const cards = cardSnap.docs.map(d => ({id: d.id, d: d.data()}));
    const pushes = pushSnap.docs.map(d => ({id: d.id, d: d.data()}));
    const newMonth = settings.month !== result.month;

    /* short names: what the team already calls each client (the Top 5 lists, the old scoreboard, content sweep) */
    const shorts = new Set();
    fleet.tasks.forEach(t => splitClients(t.cell).forEach(n => shorts.add(n)));
    Object.keys(settings.scoreboard || {}).forEach(n => shorts.add(n));
    pushes.forEach(p => p.d.client && shorts.add(p.d.client));
    const shortFor = full => {
      let best = null, bs = 0;
      for (const s of shorts){ const sc = nameScore(s, full); if (sc > bs || (sc === bs && sc && s.length < best.length)){ bs = sc; best = s; } }
      return best || full;
    };

    /* settings: scores, lights, links */
    const scoreboard = {}, pillars = {}, clientNames = {}, auditOf = {};
    fleet.rows.forEach(r => {
      const k = shortFor(r.full);
      scoreboard[k] = [r.health, r.light, r.audit || ''];
      pillars[k] = r.scores;
      clientNames[k] = r.full;
      if (r.audit) auditOf[k] = r.audit;
    });
    /* data problems named in the Notes ("Phypers: … Content, Meta and Schema are excluded …") */
    const issues = {};
    fleet.notes.forEach(p => {
      const m = p.match(/^([^:]{2,60}):\s*(.+)$/);
      if (!m || !/exclud|not scored|no score|blocked|unreachable/i.test(m[2])) return;
      const who = shortFor(clean(m[1]));
      if (!scoreboard[who]) return;
      const first = (m[2].match(/^.*?[.!?](\s|$)/) || [m[2]])[0].trim();
      const pk = PILLAR_ORDER.filter(x => new RegExp('\\b' + (x === 'meta' ? 'meta' : x) + '\\b', 'i').test(m[2]));
      (pk.length ? pk : ['content']).forEach(x => { (issues[who] = issues[who] || {})[x] = first; });
    });
    /* finished sweeps (now "Ongoing"): green unless the fleet summary says something's slipping */
    const sweepSev = r => {
      const t = String(r.status || '').toLowerCase(), low = r.content != null && r.content < 45;
      if (/^complete\b/.test(t) && !low) return 'G';
      if (/fail|broken|regress|dropp|red\b|lost/.test(t) || (low && /gap|0%|no action|unchanged|stall|open/.test(t))) return 'R';
      if (/gap|0%|no action|unchanged|stall|open|behind|missing|cycle/.test(t) || low) return 'Y';
      return 'G';
    };
    const sweepStatus = {};
    fleet.sweepDone.forEach(r => { const k = shortFor(r.full); sweepStatus[k] = {status: r.status, content: r.content, sev: sweepSev(r)}; });
    const nextSettings = {
      month: result.month, audited: fleet.audited != null ? fleet.audited : fleet.rows.length,
      lights: fleet.lights || settings.lights || null,
      scoreboard, pillars, clientNames, sweepStatus,
      fleetUrl: docUrl(fleetFile.id), auditFolderUrl: folderUrl(monthFolder.id),
      sweepFolderUrl: sweepFolder ? folderUrl(sweepFolder.id) : (settings.sweepFolderUrl || ''),
      /* a new month starts with this month's problems; within a month, what the team added stays */
      dataIssues: newMonth ? issues : Object.assign({}, issues, settings.dataIssues || {}),
      fixedIssues: newMonth ? {} : (settings.fixedIssues || {}),
      source: {root: rootId, fleet: fleetFile.id, fleetModified: fleetFile.modifiedTime || '', month: fleet.ym}
    };
    /* only the fields the sync owns: anything else in the settings (a teammate's click a moment ago) stays */
    if (setSnap.exists) await setRef.update(enc(nextSettings)); else await setRef.set(enc(nextSettings));

    /* cards: one per Top 5 row */
    const src = 'Fleet summary ' + fleet.ym;
    const wanted = new Set();
    for (const t of fleet.tasks){
      const S = SECTION[t.pillar];
      const id = S.letter + t.rank + '-' + fleet.ym;
      const [type, pillar] = typeFor(t);
      const fresh = {
        title: t.task, type, lane: 'backlog', clients: splitClients(t.cell), status: 'todo', priority: prioFor(t.rank),
        rank: t.rank, group: S.group, source: src, link: 'FLEET',
        detail: (t.why ? t.why + '\n\n' : '') + 'Clients: ' + t.cell, order: S.base + t.rank
      };
      if (pillar) fresh.pillar = pillar;
      /* the same row this month: a card made by an earlier sync, or the hand-made one (k1, c3 …) from before the sync */
      const have = cards.find(c => c.d.srcKey === id) || cards.find(c => !c.d.srcKey && c.d.source === src && c.d.group === S.group && c.d.rank === t.rank);
      wanted.add(have ? have.id : id);
      if (!have){
        await fdb.doc(P('cards/' + id)).set(Object.assign(fresh, {srcKey: id, srcSig: sig(fresh), createdAt: new Date().toISOString(), movedAt: new Date().toISOString(), createdBy: 'Deep SEO Audit sync'}));
        result.added++;
        continue;
      }
      const c = have.d;
      if (c.lane !== 'backlog' || (c.status && c.status !== 'todo')) continue;          /* someone has it: leave it alone */
      if (!c.srcKey){ await fdb.doc(P('cards/' + have.id)).set({srcKey: id}, {merge: true}); continue; }   /* hand-written before the sync: keep its wording */
      if (c.srcSig !== sig(c)) continue;                                                   /* edited since the last sync: keep the edit */
      if (sig(fresh) === c.srcSig && c.priority === fresh.priority) continue;
      await fdb.doc(P('cards/' + have.id)).set({title: fresh.title, detail: fresh.detail, clients: fresh.clients, priority: fresh.priority, rank: fresh.rank, order: fresh.order, type: fresh.type, srcSig: sig(fresh)}, {merge: true});
      result.updated++;
    }
    /* untouched pool cards from an older month make way for the new one (kept, out of the pool) */
    for (const c of cards){
      const d = c.d;
      if (wanted.has(c.id) || d.lane !== 'backlog' || (d.status && d.status !== 'todo')) continue;
      const m = String(d.source || '').match(/^Fleet summary (\d{4}-\d{2})$/);
      if (!m || m[1] >= fleet.ym) continue;
      await fdb.doc(P('cards/' + c.id)).set({lane: 'archive', archivedAt: new Date().toISOString(), archivedFor: fleet.ym}, {merge: true});
      result.archived++;
    }

    /* audit pages: only the audits that changed since the last read */
    const seen = (prev.audits && prev.month === fleet.ym && prev.parser === PARSER) ? prev.audits : {};
    const modOf = {}; monthFiles.forEach(f => { modOf[f.id] = f.modifiedTime || ''; });
    const rows = Object.assign({}, (pagesDoc && pagesDoc.month === result.month && pagesDoc.rows) || {});
    const metrics = Object.assign({}, (pagesDoc && pagesDoc.month === result.month && pagesDoc.metrics) || {});
    const auditsSeen = {};
    let changedPages = false;
    for (const [k, id] of Object.entries(auditOf)){
      auditsSeen[id] = modOf[id] || seen[id] || '';
      if (rows[k] && seen[id] && seen[id] === (modOf[id] || seen[id])) continue;
      try{ const html = await D.html(id); rows[k] = parseAudit(html); metrics[k] = parseMetrics(html); changedPages = true; result.pages++; }
      catch(e){ log('Skipped the audit for ' + k + ': ' + e.message); }
    }
    if (changedPages || !pagesDoc || pagesDoc.month !== result.month) await pagesRef.set(enc({month: result.month, rows, metrics}));

    /* content sweep: doc links on each client, new sweeps join the table */
    if (sweepFolder){
      const files = (await D.list(sweepFolder.id)).filter(f => f.mimeType === 'application/vnd.google-apps.document');
      const per = {};
      files.forEach(f => {
        const n = clean(f.name);
        let m = n.match(/^(.+?)\s+[—–-]\s+Content Sweep\b(?:[^—–-]*)[—–-]\s+(\d{4})-(\d{2})/i);
        let kind = 'sweep', ym = m ? m[2] + '-' + m[3] : null;
        if (!m){
          m = n.match(/^(.+?)\s+[—–-]\s+(?:Full\s+)?Page Copy\b.*?[—–-]\s+(.+)$/i);
          if (!m) return;
          kind = 'copy';
          const d = m[2].match(/(\d{4})-(\d{2})/), w = m[2].toLowerCase().match(/([a-z]+)\s+(\d{4})/);
          ym = d ? d[1] + '-' + d[2] : (w && MONTHS.indexOf(w[1]) > -1 ? w[2] + '-' + String(MONTHS.indexOf(w[1]) + 1).padStart(2, '0') : null);
        }
        const who = shortFor(clean(m[1]));
        const e = (per[who] = per[who] || {});
        if (!e[kind] || (f.modifiedTime || '') > (e[kind].modified || '')) e[kind] = {id: f.id, name: n, ym, modified: f.modifiedTime || '', url: docUrl(f.id)};
      });
      const byClient = new Map(pushes.map(p => [String(p.d.client || '').toLowerCase(), p]));
      for (const [who, docs] of Object.entries(per)){
        const p = byClient.get(who.toLowerCase());
        const links = {};
        if (docs.sweep) links.sweep = {url: docs.sweep.url, name: docs.sweep.name, ym: docs.sweep.ym};
        if (docs.copy) links.copy = {url: docs.copy.url, name: docs.copy.name, ym: docs.copy.ym};
        if (p){
          if (JSON.stringify(p.d.docs || null) !== JSON.stringify(links)) await fdb.doc(P('push/' + p.id)).set({docs: links}, {merge: true});
        } else if (docs.sweep && docs.sweep.ym && docs.sweep.ym >= fleet.ym){
          const pid = norm(who).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || ('c' + now);
          await fdb.doc(P('push/' + pid)).set({client: who, cohort: ymName(docs.sweep.ym), order: Date.now() / 1e6, createdAt: new Date().toISOString(), auto: true, docs: links});
          result.sweepAdded++;
        }
      }
    }
    /* clients the fleet summary lists as finished sweeps sit in the sweep table's "Ongoing" part */
    {
      const byClient = new Map(pushes.map(p => [String(p.d.client || '').toLowerCase(), p]));
      for (const who of Object.keys(sweepStatus)){
        const p = byClient.get(who.toLowerCase());
        if (!p){
          const pid = norm(who).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || ('c' + now);
          await fdb.doc(P('push/' + pid)).set({client: who, cohort: '', order: Date.now() / 1e6, createdAt: new Date().toISOString(), auto: true, complete: true, completed: ymName(fleet.ym)});
          result.sweepAdded++;
        } else if (!p.d.complete){
          await fdb.doc(P('push/' + p.id)).set({complete: true, completed: ymName(fleet.ym)}, {merge: true});
        }
      }
    }
    result.ok = true;
    await lockRef.set({lockUntil: 0, lastRun: Date.now(), month: fleet.ym, audits: auditsSeen, parser: PARSER, last: result, error: null}, {merge: true});
    return result;
  }catch(e){
    await lockRef.set({lockUntil: 0, lastRun: Date.now(), error: {msg: e.message, code: e.code || '', at: Date.now()}}, {merge: true}).catch(() => {});
    return Object.assign(result, {ok: false, error: e.message, code: e.code || ''});
  }
}

root.EdgeTrackerSync = {run, parseFleet, parseAudit, parseMetrics, splitClients, nameScore, DEFAULT_ROOT};
})(typeof window !== 'undefined' ? window : globalThis);
