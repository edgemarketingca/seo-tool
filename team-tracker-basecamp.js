/* ==========================================================================
   SEO › Team tracker › Basecamp and Oversee
   When a tracker card is assigned to someone (moved into their lane), a
   Basecamp to-do is made for it in the client's project (its SEO list),
   assigned to that person and placed in the column picked for them on
   their Oversee board. Moving the card to someone else reassigns the to-do;
   marking it done completes it; completing it in Basecamp marks the card done.

   Basecamp is reached through the Oversee extension (2.31+), with each
   person's own Basecamp login: there is no Basecamp key anywhere in this tool.
   The work runs in whichever open copy of the tool has Oversee, one card at a
   time, with a short lock on the card so two browsers never both do it; a
   to-do is found again by its link back to the card, so a retry never makes a
   second one. Anything that fails stays on the card with the reason and is
   tried again with growing gaps.

   Settings: users/{uid}/tracker_board/settings → basecamp
     {on, since, people:{Tyler:{id,name,col,colName}}, projects:{<client lower>:{id,name,list,listName}}, fallback}
   Card: bc {id, projectId, listId, url, person, personId, colId, completed, state, msg, tries, next, lock, force, gone}
   ========================================================================== */
(function () {
'use strict';
if (typeof state === 'undefined' || !document.getElementById('appShell')) return;
if (typeof isPublicView === 'function' && isPublicView()) return;

const SID = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const db = () => { try{ return fbDb; }catch(e){ return null; } };
const uid = () => { try{ return fbUid; }catch(e){ return null; } };
const fast = () => !!window.__edgeFastWaits;

/* ---------- talking to Oversee (seo-relay.js in the extension) ---------- */
const O = {version: '', seen: false, waiting: new Map(), n: 0};
window.addEventListener('message', e => {
  if (e.source !== window || e.origin !== location.origin) return;
  const m = e.data; if (!m || typeof m !== 'object') return;
  if (m.__oversee === 'hello'){ O.version = String(m.version || ''); O.seen = true; changed(); return; }
  if (m.__oversee === 'res' && O.waiting.has(m.id)){ const w = O.waiting.get(m.id); O.waiting.delete(m.id); clearTimeout(w.t); w.done(m); }
});
const verOk = v => { const p = String(v || '').split('.').map(Number); return p[0] > 2 || (p[0] === 2 && (p[1] || 0) >= 31); };
function present(){
  if (!O.version){ const a = document.documentElement.getAttribute('data-oversee'); if (a){ O.version = a; O.seen = true; } }
  return O.seen && verOk(O.version);
}
function call(action, args, ms){
  return new Promise((res, rej) => {
    if (!present()) return rej(Object.assign(new Error(O.seen ? 'Update Oversee to 2.31 or newer, then reload this page.' : 'Oversee isn’t installed in this browser (or this page was open before it was). Install or update Oversee, then reload.'), {code: 'no-oversee'}));
    const id = SID + ':' + (++O.n);
    const t = setTimeout(() => { O.waiting.delete(id); rej(Object.assign(new Error('Oversee didn’t answer. Check that you’re signed in to Basecamp in this browser.'), {code: 'timeout'})); }, ms || 120000);
    O.waiting.set(id, {t, done: m => m.ok ? res(m.data) : rej(Object.assign(new Error(m.error || 'Oversee couldn’t do that'), {code: m.code || (m.reload ? 'reload' : '')}))});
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
let cfg = null, cards = new Map(), unsubCards = null, unsubCfg = null;
const lower = s => String(s || '').trim().toLowerCase();
function projectFor(c){
  const cl = (c.clients || []).filter(Boolean);
  const P = (cfg && cfg.projects) || {};
  if (cl.length === 1){ const p = P[lower(cl[0])]; return p && p.id ? p : {missing: 'Pick the Basecamp project for ' + cl[0] + ' (Basecamp settings).'}; }
  if (cfg && cfg.fallback && cfg.fallback.id) return cfg.fallback;
  return {missing: cl.length ? 'This card covers ' + cl.length + ' clients: split it by client, or pick a project for shared cards.' : 'Add the client to this card so it can go to their Basecamp project.'};
}
function need(c){
  if (!cfg || !cfg.on || !c) return null;
  const bc = c.bc || {};
  const P = cfg.people || {};
  const person = P[c.lane] && P[c.lane].id ? c.lane : null;
  if ((c.lane === 'done' || c.status === 'done') && bc.id && !bc.completed && !bc.gone) return 'complete';
  if (!person || c.status === 'done' || c.lane === 'archive') return null;
  if (!bc.id){
    if (bc.gone) return null;
    const moved = Date.parse(c.movedAt || c.createdAt || '') || 0;
    if (!bc.force && cfg.since && moved && moved < cfg.since) return null;   /* assigned before this was switched on: only on request */
    return 'create';
  }
  if (bc.person !== person && !bc.gone) return 'reassign';
  return null;
}
let cfgAt = 0, cfgJson = '';
const due = c => { const bc = c.bc || {}; return !bc.next || bc.next <= Date.now() || (bc.state === 'blocked' && cfgAt > (bc.at || 0)); };
const locked = c => { const L = (c.bc || {}).lock; return L && L.until > Date.now() && L.by !== SID; };

function notes(c){
  const out = [];
  if (c.detail) out.push(String(c.detail));
  if ((c.clients || []).length) out.push('Client' + (c.clients.length > 1 ? 's' : '') + ': ' + c.clients.join(', '));
  if (c.link) out.push('Link: ' + c.link);
  if (c.source) out.push('From: ' + c.source);
  return out.join('\n\n').slice(0, 5500);
}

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
    tx.update(ref, {'bc.lock': {by: SID, until: Date.now() + 90000}});
    return c;
  });
}
const ENV = new Set(['no-oversee', 'no-account', 'signin', 'timeout', 'reload', 'closed']);
async function doCard(id, action){
  const ref = db().collection('users').doc(uid()).collection('tracker_cards').doc(id);
  let c;
  try{ c = await lock(ref, action); }catch(e){ return; }
  if (!c) return;
  const bc = Object.assign({}, c.bc || {});
  delete bc.lock;
  try{
    if (action === 'create'){
      const pr = projectFor(c);
      if (pr.missing){
        await ref.update({bc: Object.assign(bc, {state: 'blocked', msg: pr.missing, at: Date.now(), next: Date.now() + 10 * 60e3})});
        return;
      }
      let list = pr.list;
      if (!list){
        const lists = await call('lists', {projectId: pr.id});
        const l = lists.find(x => /\bseo\b/i.test(x.name)) || (lists.length === 1 ? lists[0] : null);
        if (!l){ await ref.update({bc: Object.assign(bc, {state: 'blocked', msg: 'No SEO to-do list in ' + pr.name + ': pick one in Basecamp settings.', at: Date.now(), next: Date.now() + 10 * 60e3})}); return; }
        list = l.id;
      }
      const P = cfg.people[c.lane];
      const r = await call('create', {ref: id, projectId: pr.id, listId: list, personId: P.id, colId: P.col || '', title: c.title, notes: notes(c), dueOn: c.due || ''});
      await ref.update({bc: {id: r.id, projectId: r.projectId || pr.id, listId: r.listId || list, url: r.url, person: c.lane, personId: P.id, colId: r.colId || '', completed: !!r.completed, state: 'done', at: Date.now(), by: SID}});
      S.done++;
    } else if (action === 'reassign'){
      const person = c.lane, P = cfg.people[person];
      const r = await call('reassign', {projectId: bc.projectId, id: bc.id, personId: P.id, colId: P.col || ''});
      await ref.update({bc: Object.assign(bc, {person, personId: P.id, colId: r.colId || '', state: 'done', msg: null, tries: 0, next: null, at: Date.now()})});
      S.done++;
    } else if (action === 'complete'){
      await call('complete', {projectId: bc.projectId, id: bc.id});
      await ref.update({bc: Object.assign(bc, {completed: true, state: 'done', msg: null, tries: 0, next: null, at: Date.now()})});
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

/* ---------- Basecamp → tracker: to-dos completed in Basecamp mark their cards done ---------- */
async function pullDone(){
  if (!db() || !uid() || !cfg || !cfg.on || !present() || document.visibilityState !== 'visible' || Date.now() < S.pausedUntil) return;
  const open = [];
  cards.forEach((c, id) => { const bc = c.bc || {}; if (bc.id && !bc.completed && !bc.gone && c.lane !== 'done' && c.status !== 'done') open.push([id, bc]); });
  if (!open.length) return;
  let res;
  try{ res = await call('status', {items: open.slice(0, 60).map(([, bc]) => ({projectId: bc.projectId, id: bc.id}))}); }
  catch(e){ if (ENV.has(e.code)){ S.envError = e.message; changed(); } return; }
  const col = db().collection('users').doc(uid()).collection('tracker_cards');
  for (const r of res || []){
    const hit = open.find(([, bc]) => String(bc.id) === String(r.id)); if (!hit) continue;
    const [id, bc] = hit;
    try{
      if (r.exists === false) await col.doc(id).update({'bc.gone': true, 'bc.state': 'gone', 'bc.msg': 'The Basecamp to-do was deleted.'});
      else if (r.completed) await col.doc(id).update({lane: 'done', status: 'done', movedAt: new Date().toISOString(), 'bc.completed': true});
    }catch(e){}
  }
}

/* ---------- listening ---------- */
function start(){
  if (unsubCfg || !db() || !uid()) return !!unsubCfg;
  const base = db().collection('users').doc(uid());
  unsubCfg = base.collection('tracker_board').doc('settings').onSnapshot(s => {
    const d = s.exists ? s.data() : null;
    cfg = d && d.basecamp ? d.basecamp : null;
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
setInterval(() => pullDone(), fast() ? 2000 : 10 * 60e3);
setTimeout(() => pullDone(), fast() ? 500 : 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible'){ schedule(800); } });

window.EdgeOversee = {
  present, info, call,
  subscribe(f){ subs.add(f); try{ f(info()); }catch(e){} return () => subs.delete(f); },
  retry(){ S.pausedUntil = 0; S.envError = null; schedule(0); },
  pullDone,
  need: c => need(c), projectFor: c => projectFor(c)
};
})();
