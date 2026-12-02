/* ==========================================================================
   SEO › Team tracker › Basecamp and Baseboard
   When a tracker card is assigned to someone (moved into their lane), a
   Basecamp to-do is made for it in the client's project (its SEO list),
   assigned to that person and placed in the column picked for them on
   their Baseboard board. Moving the card to someone else reassigns the to-do;
   marking it done completes it; completing it in Basecamp marks the card done.

   Basecamp is reached through the Baseboard extension (2.32+), with each
   person's own Basecamp login: there is no Basecamp key anywhere in this tool.
   The work runs in whichever open copy of the tool has Baseboard, one card at a
   time, with a short lock on the card so two browsers never both do it; a
   to-do is found again by its link back to the card, so a retry never makes a
   second one. Anything that fails stays on the card with the reason and is
   tried again with growing gaps.

   Each client on a card gets its own to-do in that client's project. On the
   person's Baseboard board it lands in the column named exactly "New SEO Tasks";
   if their board has none, the tracker asks after which column to add it.

   Settings: users/{uid}/tracker_board/settings → basecamp
     {on, since, people:{Tyler:{id,name,after}}, projects:{<client lower>:{id,name,list,listName}}, fallback}
   Card: bc {items:[{client,id,projectId,listId,url,completed,gone}], id, projectId, url (first item),
             person, personId, completed, state, msg, tries, next, lock, force, gone}
   ========================================================================== */
(function () {
'use strict';
if (typeof state === 'undefined' || !document.getElementById('appShell')) return;
if (typeof isPublicView === 'function' && isPublicView()) return;

const SID = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const db = () => { try{ return fbDb; }catch(e){ return null; } };
const uid = () => { try{ return fbUid; }catch(e){ return null; } };
const fast = () => !!window.__edgeFastWaits;

/* ---------- talking to Baseboard (seo-relay.js in the extension) ---------- */
const O = {version: '', seen: false, waiting: new Map(), n: 0};
window.addEventListener('message', e => {
  if (e.source !== window || e.origin !== location.origin) return;
  const m = e.data; if (!m || typeof m !== 'object') return;
  if (m.__oversee === 'hello'){ O.version = String(m.version || ''); O.seen = true; changed(); return; }
  if (m.__oversee === 'res' && O.waiting.has(m.id)){ const w = O.waiting.get(m.id); O.waiting.delete(m.id); clearTimeout(w.t); w.done(m); }
});
const verOk = v => { const p = String(v || '').split('.').map(Number); return p[0] > 2 || (p[0] === 2 && (p[1] || 0) >= 32); };
function present(){
  if (!O.version){ const a = document.documentElement.getAttribute('data-oversee'); if (a){ O.version = a; O.seen = true; } }
  return O.seen && verOk(O.version);
}
function call(action, args, ms){
  return new Promise((res, rej) => {
    if (!present()) return rej(Object.assign(new Error(O.seen ? 'Update Baseboard to 2.32 or newer, then reload this page.' : 'Baseboard isn’t installed in this browser (or this page was open before it was). Install or update Baseboard, then reload.'), {code: 'no-oversee'}));
    const id = SID + ':' + (++O.n);
    const t = setTimeout(() => { O.waiting.delete(id); rej(Object.assign(new Error('Baseboard didn’t answer. Check that you’re signed in to Basecamp in this browser.'), {code: 'timeout'})); }, ms || 120000);
    O.waiting.set(id, {t, done: m => m.ok ? res(m.data) : rej(Object.assign(new Error(m.error || 'Baseboard couldn’t do that'), {code: m.code || (m.reload ? 'reload' : '')}))});
    window.postMessage({__oversee: 'req', id, action, args: JSON.parse(JSON.stringify(args || {}))}, location.origin);
  });
}
try{ window.postMessage({__oversee: 'ping'}, location.origin); }catch(e){}

/* ---------- status, for the tracker's Basecamp line ---------- */
const S = {busy: false, last: null, envError: null, pausedUntil: 0, done: 0};
const subs = new Set();
function changed(){ subs.forEach(f => { try{ f(info()); }catch(e){} }); }
function info(){ return {present: present(), seen: O.seen, version: O.version, busy: S.busy, envError: S.envError, last: S.last, cfg: cfg}; }

/* ---------- what a card needs ---------- */
let cfg = null, cards = new Map(), unsubCards = null, unsubCfg = null, team = [];
/* Who a lane is in Basecamp: picked in Basecamp settings, or else the Baseboard team member with that lane name. */
function personFor(lane){
  const P = (cfg && cfg.people) || {};
  if (P[lane] && P[lane].id) return P[lane];
  const t = team.find(x => x.lane === lane && x.bcId);
  return t ? Object.assign({id: t.bcId, name: t.name}, P[lane] || {}) : null;
}
const lower = s => String(s || '').trim().toLowerCase();
const SEO_COL = 'New SEO Tasks';
/* One to-do per client, each in that client's own project: a card covering seven clients makes seven. */
function projectsFor(c){
  const cl = [...new Set((c.clients || []).map(x => String(x).trim()).filter(Boolean))];
  const P = (cfg && cfg.projects) || {};
  if (!cl.length){
    return cfg && cfg.fallback && cfg.fallback.id ? {list: [{client: '', pr: cfg.fallback}], missing: []} : {list: [], missing: [], none: true};
  }
  const list = [], missing = [];
  cl.forEach(n => { const p = P[lower(n)]; if (p && p.id) list.push({client: n, pr: p}); else missing.push(n); });
  return {list, missing};
}
const itemsOf = bc => Array.isArray(bc.items) && bc.items.length ? bc.items : (bc.id ? [{client: '', id: bc.id, projectId: bc.projectId, listId: bc.listId, url: bc.url, completed: !!bc.completed}] : []);
function need(c){
  if (!cfg || !cfg.on || !c) return null;
  const bc = c.bc || {};
  const person = personFor(c.lane) ? c.lane : null;
  const items = itemsOf(bc).filter(i => !i.gone);
  if ((c.lane === 'done' || c.status === 'done') && items.some(i => !i.completed) && !bc.gone) return 'complete';
  if (!person || c.status === 'done' || c.lane === 'archive') return null;
  if (!bc.id){
    if (bc.gone) return null;
    const moved = Date.parse(c.movedAt || c.createdAt || '') || 0;
    if (!bc.force && cfg.since && (!moved || moved < cfg.since)) return null;   /* assigned before this was switched on (or when, unknown): only on request */
    return 'create';
  }
  if (bc.person !== person && !bc.gone) return 'reassign';
  return null;
}
let cfgAt = 0, cfgJson = '';
const WAITS_ON_US = new Set(['blocked', 'column']);
const due = c => { const bc = c.bc || {}; return !bc.next || bc.next <= Date.now() || (WAITS_ON_US.has(bc.state) && cfgAt > (bc.at || 0)); };
const locked = c => { const L = (c.bc || {}).lock; return L && L.until > Date.now() && L.by !== SID; };

function notes(c, client){
  const out = [];
  if (c.detail) out.push(String(c.detail));
  if (client && (c.clients || []).length > 1) out.push('This to-do is for ' + client + '. The tracker card covers: ' + c.clients.join(', '));
  else if ((c.clients || []).length) out.push('Client' + (c.clients.length > 1 ? 's' : '') + ': ' + c.clients.join(', '));
  if (Array.isArray(c.keywords) && c.keywords.length) out.push('Keywords to target:\n' + c.keywords.map(k => '- ' + k).join('\n'));
  if (c.link && c.link !== 'FLEET') out.push('Link: ' + c.link);
  if (c.source) out.push('From: ' + c.source);
  return out.join('\n\n').slice(0, 5500);
}
const slug = s => lower(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
const colArgs = person => { const P = personFor(person) || {}; return {colName: SEO_COL, after: typeof P.after === 'string' ? P.after : undefined}; };

/* ---------- the queue ---------- */
let timer = null, again = false;
/* A copy of the tool in a background tab waits a little (browsers slow its timers right down), so the
   copy someone is looking at takes the card first; the background one still does it if nobody does. */
const hidden = () => document.visibilityState === 'hidden';
let timerAt = 0;
function schedule(ms){
  const base = ms == null ? (fast() ? 50 : 1500) : ms;
  const wait = hidden() ? Math.max(base, fast() ? 2500 : 20000) : base;
  if (timer && timerAt <= Date.now() + wait) return;   /* never put off a run that is already due sooner */
  clearTimeout(timer); timerAt = Date.now() + wait;
  timer = setTimeout(() => { timer = null; timerAt = 0; run(); }, wait);
}
async function lock(ref, action){
  return db().runTransaction(async tx => {
    const s = await tx.get(ref); if (!s.exists) return null;
    const c = s.data();
    if (need(c) !== action || locked(c) || !due(c)) return null;
    tx.update(ref, {'bc.lock': {by: SID, until: Date.now() + 120000}});
    return c;
  });
}
const ENV = new Set(['no-oversee', 'no-account', 'signin', 'timeout', 'reload', 'closed']);
const listFor = new Map();
/* the client's SEO list: picked in settings, else the project's "SEO" list, made there if it has none (Baseboard 2.34+) */
async function seoList(pr){
  if (pr.list) return pr.list;
  if (!listFor.has(pr.id)){
    let id = '';
    try{ id = (await call('seoList', {projectId: pr.id}, 60000)).id || ''; }
    catch(e){
      if (ENV.has(e.code) && e.code !== 'timeout') throw e;
      /* an older Baseboard can't make lists: use an existing one */
      const lists = await call('lists', {projectId: pr.id});
      const l = lists.find(x => /\bseo\b/i.test(x.name)) || (lists.length === 1 ? lists[0] : null);
      id = l ? l.id : '';
    }
    listFor.set(pr.id, id);
  }
  return listFor.get(pr.id);
}
async function doCard(id, action){
  const ref = db().collection('users').doc(uid()).collection('tracker_cards').doc(id);
  let c;
  try{ c = await lock(ref, action); }catch(e){ return; }
  if (!c) return;
  const bc = Object.assign({}, c.bc || {});
  delete bc.lock;
  const hold = (state, msg) => ref.update({bc: Object.assign(bc, {state, msg, at: Date.now(), next: Date.now() + 10 * 60e3})});
  try{
    if (action === 'create'){
      const pf = projectsFor(c);
      if (pf.none) return void await hold('blocked', 'Add the client to this card so it can go to their Basecamp project.');
      if (pf.missing.length) return void await hold('blocked', 'Pick the Basecamp project for ' + pf.missing.join(', ') + ' (Basecamp settings).');
      const P = personFor(c.lane);
      const multi = pf.list.length > 1;
      const plan = [];
      for (const {client, pr} of pf.list){
        const list = await seoList(pr);
        if (!list) return void await hold('blocked', 'No SEO to-do list in ' + (pr.name || 'the project for ' + client) + ': update Baseboard to 2.34 to make one, or pick a list in Basecamp settings.');
        plan.push({client, pr, list});
      }
      const items = [];
      for (const {client, pr, list} of plan){
        const title = multi && client && lower(c.title).indexOf(lower(client)) !== 0 ? client + ': ' + c.title : c.title;
        const r = await call('create', Object.assign({ref: multi ? id + '-' + slug(client) : id, projectId: pr.id, listId: list, personId: P.id, title, notes: notes(c, client), dueOn: c.due || ''}, colArgs(c.lane)));
        items.push({client, id: r.id, projectId: r.projectId || pr.id, listId: r.listId || list, url: r.url, completed: !!r.completed, colId: r.colId || ''});
      }
      const f = items[0];
      await ref.update({bc: {items, id: f.id, projectId: f.projectId, listId: f.listId, url: f.url, person: c.lane, personId: P.id, completed: items.every(i => i.completed), state: 'done', at: Date.now(), by: SID}});
      S.done++;
    } else if (action === 'reassign'){
      const person = c.lane, P = personFor(person);
      const items = itemsOf(bc).map(i => Object.assign({}, i));
      for (const it of items) if (!it.gone){ const r = await call('reassign', Object.assign({projectId: it.projectId, id: it.id, personId: P.id}, colArgs(person))); it.colId = r.colId || ''; }
      await ref.update({bc: Object.assign(bc, {items, person, personId: P.id, state: 'done', msg: null, tries: 0, next: null, at: Date.now()})});
      S.done++;
    } else if (action === 'complete'){
      const items = itemsOf(bc).map(i => Object.assign({}, i));
      for (const it of items) if (!it.gone && !it.completed){ await call('complete', {projectId: it.projectId, id: it.id}); it.completed = true; }
      await ref.update({bc: Object.assign(bc, {items, completed: true, state: 'done', msg: null, tries: 0, next: null, at: Date.now()})});
      S.done++;
    }
    S.envError = null;
  }catch(e){
    if (ENV.has(e.code)){
      /* this browser can't reach Basecamp right now: not the card's fault; let the lock lapse quickly */
      S.envError = e.message; S.pausedUntil = Date.now() + (fast() ? 300 : 120000);
      try{ await ref.update({'bc.lock': null}); }catch(er){}
      throw e;
    }
    if (e.code === 'no-column'){
      /* the person's board has no "New SEO Tasks" column: the tracker asks where to add it */
      try{ await hold('column', (c.lane || 'This person') + '’s Baseboard board has no “' + SEO_COL + '” column. Choose where to add it.'); }catch(er){}
      return;
    }
    const tries = (bc.tries || 0) + 1;
    const wait = Math.min(6 * 3600e3, 60e3 * Math.pow(3, Math.min(tries - 1, 6)));
    try{ await ref.update({bc: Object.assign(bc, {state: 'error', msg: String(e.message || e).slice(0, 300), tries, next: Date.now() + (fast() ? 200 : wait)})}); }catch(er){}
  }
}
async function run(){
  if (S.busy){ again = true; return; }
  if (!db() || !uid() || !cfg || !cfg.on) return;
  if (!present() || Date.now() < S.pausedUntil){ changed(); if (present()) schedule(S.pausedUntil - Date.now() + 50); return; }
  const todo = [];
  cards.forEach((c, id) => { const a = need(c); if (a && due(c) && !locked(c)) todo.push([id, a]); });
  if (!todo.length){
    changed();
    let next = Infinity;
    cards.forEach(c => { const a = need(c); const bc = c.bc || {}; if (a && bc.lock && bc.lock.until > Date.now()) next = Math.min(next, bc.lock.until); if (a && bc.next > Date.now()) next = Math.min(next, bc.next); });
    if (next < Infinity) schedule(Math.max(500, next - Date.now() + 200));
    return;
  }
  S.busy = true; changed();
  try{
    for (const [id, a] of todo) await doCard(id, a);
    S.last = Date.now();
  }catch(e){ /* paused: see envError */ }
  S.busy = false; changed();
  if (again){ again = false; schedule(0); return; }
  /* errors with a retry time: come back then */
  let next = Infinity;
  cards.forEach(c => { const a = need(c); const bc = c.bc || {}; if (a && bc.next) next = Math.min(next, bc.next); if (a && bc.lock && bc.lock.until) next = Math.min(next, bc.lock.until); });
  if (S.pausedUntil > Date.now()) next = Math.min(next, S.pausedUntil);
  if (next < Infinity) schedule(Math.max(500, next - Date.now() + 200));
}

/* ---------- Basecamp → tracker: to-dos completed in Basecamp (or on an Baseboard board) mark their cards done ---------- */
let pulling = false;
async function pullDone(){
  if (pulling || !db() || !uid() || !cfg || !cfg.on || !present() || document.visibilityState !== 'visible' || Date.now() < S.pausedUntil) return;
  const open = [];
  cards.forEach((c, id) => { const bc = c.bc || {}; if (bc.id && !bc.gone && c.lane !== 'done' && c.status !== 'done') itemsOf(bc).forEach(it => { if (!it.completed && !it.gone) open.push({cid: id, it}); }); });
  if (!open.length) return;
  pulling = true;
  try{
    let res;
    try{ res = await call('status', {items: open.slice(0, 60).map(o => ({projectId: o.it.projectId, id: o.it.id}))}); }
    catch(e){ if (ENV.has(e.code)){ S.envError = e.message; changed(); } return; }
    const by = new Map((res || []).map(r => [String(r.id), r]));
    const col = db().collection('users').doc(uid()).collection('tracker_cards');
    const touched = new Set(open.filter(o => { const r = by.get(String(o.it.id)); return r && (r.completed || r.exists === false); }).map(o => o.cid));
    for (const cid of touched){
      const c = cards.get(cid); if (!c) continue;
      const bc = Object.assign({}, c.bc || {});
      const items = itemsOf(bc).map(i => { const r = by.get(String(i.id)); const x = Object.assign({}, i); if (r && r.completed) x.completed = true; if (r && r.exists === false) x.gone = true; return x; });
      const live = items.filter(i => !i.gone);
      const patch = {'bc.items': items};
      if (!live.length){ patch['bc.gone'] = true; patch['bc.state'] = 'gone'; patch['bc.msg'] = 'The Basecamp to-do was deleted.'; }
      else if (live.every(i => i.completed)){ patch.lane = 'done'; patch.status = 'done'; patch.movedAt = new Date().toISOString(); patch['bc.completed'] = true; }
      try{ await col.doc(cid).update(patch); }catch(e){}
    }
  } finally { pulling = false; }
}

/* ---------- Baseboard → tracker: the team's faces and each client's monthly SEO hours ----------
   Copied into the tracker's settings so everyone sees them, Baseboard installed or not. New people on
   Baseboard's team page show up in the tracker by themselves. */
let settingsDoc = {}, teamAt = 0;
const firstName = n => String(n || '').trim().split(/\s+/)[0] || String(n || '');
async function pullTeam(force){
  if (!db() || !uid() || !present() || (!force && (document.visibilityState !== 'visible' || Date.now() - teamAt < (fast() ? 1000 : 30 * 60e3)))) return;
  teamAt = Date.now();
  try{
    const [ppl, hrs] = await Promise.all([call('team', {}, 60000), call('hours', {}, 60000).catch(() => null)]);
    const firsts = {}; ppl.forEach(p => { const f = firstName(p.name); firsts[f] = (firsts[f] || 0) + 1; });
    const next = ppl.map(p => {
      const f = firstName(p.name), parts = String(p.name).trim().split(/\s+/);
      const lane = firsts[f] > 1 && parts[1] ? f + ' ' + parts[1].charAt(0) + '.' : f;
      return {lane, name: p.name, bcId: String(p.id), avatar: p.avatar || '', ini: parts.map(x => x.charAt(0)).join('').slice(0, 2).toUpperCase(), title: p.title || ''};
    });
    const patch = {};
    if (JSON.stringify(next) !== JSON.stringify(settingsDoc.team || null)) patch.team = next;
    if (hrs && JSON.stringify(hrs) !== JSON.stringify(settingsDoc.bcHours || null)) patch.bcHours = hrs;
    if (Object.keys(patch).length){
      const ref = db().collection('users').doc(uid()).collection('tracker_board').doc('settings');
      try{ await ref.update(patch); }catch(e){ if (e && e.code === 'not-found') await ref.set(patch, {merge: true}); }
    }
  }catch(e){ /* no Baseboard here or Basecamp unreachable: the copy in the tracker stays as it was */ }
}
async function setHours(projectId, h){
  const r = await call('setHours', {projectId, h});
  const ref = db().collection('users').doc(uid()).collection('tracker_board').doc('settings');
  await ref.update({['bcHours.' + projectId]: r.h});
  return r;
}

/* ---------- listening ---------- */
function start(){
  if (unsubCfg || !db() || !uid()) return !!unsubCfg;
  const base = db().collection('users').doc(uid());
  unsubCfg = base.collection('tracker_board').doc('settings').onSnapshot(s => {
    const d = s.exists ? s.data() : null;
    cfg = d && d.basecamp ? d.basecamp : null;
    team = d && Array.isArray(d.team) ? d.team : [];
    settingsDoc = d || {};
    const j = JSON.stringify(cfg); if (j !== cfgJson){ cfgJson = j; cfgAt = Date.now(); }
    changed();
    if (cfg && cfg.on && !unsubCards){
      unsubCards = base.collection('tracker_cards').onSnapshot(snap => {
        const m = new Map(); snap.forEach(x => m.set(x.id, x.data())); cards = m; schedule();
      }, () => { unsubCards = null; });
    }
    if ((!cfg || !cfg.on) && unsubCards){ unsubCards(); unsubCards = null; cards = new Map(); }
    schedule();
  }, () => { unsubCfg = null; });
  return true;
}
if (!start()){ const t = setInterval(() => { if (start()) clearInterval(t); }, 2000); }
/* every 2 minutes while the tool is on screen, and as soon as it comes back on screen */
setInterval(() => pullDone(), fast() ? 2000 : 2 * 60e3);
setTimeout(() => pullDone(), fast() ? 500 : 30000);
setTimeout(() => pullTeam(true), fast() ? 800 : 8000);
setInterval(() => pullTeam(false), fast() ? 3000 : 5 * 60e3);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible'){ schedule(800); setTimeout(pullDone, 1500); } });

window.EdgeOversee = {
  present, info, call,
  subscribe(f){ subs.add(f); try{ f(info()); }catch(e){} return () => subs.delete(f); },
  retry(){ S.pausedUntil = 0; S.envError = null; schedule(0); },
  pullDone, pullTeam, setHours, personFor: l => personFor(l),
  need: c => need(c), projectsFor: c => projectsFor(c), SEO_COL
};
})();
