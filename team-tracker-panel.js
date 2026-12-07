/* ==========================================================================
   SEO › Team tracker
   The SEO team tracker (who's working on what: the task pool by SEO hierarchy,
   the content sweep and the team board) used to be a Claude artifact. It now
   lives here: team-tracker.html, opened from a "Team tracker" button beside
   Clients and GBP Tracker, in a full-size panel that slides up over the stage.

   The tracker page runs in a same-origin frame and uses this tool's own sign-in
   and Firestore through EDGE_TRACKER_HOST, so there is no second login and no
   second copy of Firebase. Its data sits in the team workspace:
     users/{uid}/tracker_cards · tracker_push · tracker_board/{settings,pages}
   ========================================================================== */
(function () {
'use strict';
if (typeof state === 'undefined' || !document.getElementById('appShell')) return;
if (typeof isPublicView === 'function' && isPublicView()) return;

const $ = id => document.getElementById(id);
const RM = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

/* What the tracker frame may use from this page. */
window.EDGE_TRACKER_HOST = {
  db: () => { try{ return fbDb; }catch(e){ return null; } },
  uid: () => { try{ return fbUid; }catch(e){ return null; } },
  clients: () => (state.seoClients || []).filter(c => c && c.name && !c.archived).map(c => String(c.name)),
  me: () => {
    let mail = '';
    try{ mail = (fbAuth && fbAuth.currentUser && fbAuth.currentUser.email) || ''; }catch(e){}
    const tm = (state.teamMembers || []).find(t => t && t.email && mail && String(t.email).toLowerCase() === mail.toLowerCase());
    return (tm && tm.name) || (mail.split('@')[0] || '').replace(/^./, c => c.toUpperCase()) || null;
  },
  key: () => { try{ return firebaseConfig.apiKey; }catch(e){ return null; } },
  /* Firestore only takes objects made in this page: anything the tracker frame saves is copied here first. */
  plain: v => JSON.parse(JSON.stringify(v)),
  /* the sync runs in this page too, so everything it writes is this page's own */
  sync: o => window.EdgeTrackerSync ? EdgeTrackerSync.run(Object.assign({fdb: fbDb, uid: fbUid, key: firebaseConfig.apiKey, who: window.EDGE_TRACKER_HOST.me()}, JSON.parse(JSON.stringify(o || {})))) : Promise.resolve({skipped: 'no sync'}),
  close: () => close(),
  /* Basecamp, through the Baseboard extension (team-tracker-basecamp.js) */
  basecamp: (action, args) => window.EdgeOversee ? EdgeOversee.call(action, JSON.parse(JSON.stringify(args || {}))) : Promise.reject(new Error('Basecamp link not loaded')),
  oversee: f => window.EdgeOversee ? EdgeOversee.subscribe(f) : () => {},
  overseeRetry: () => window.EdgeOversee && EdgeOversee.retry(),
  /* the keywords the SEO tool tracks for a client (for content sweep cards) */
  keywords: name => {
    const n = String(name || '').trim().toLowerCase(); if (!n) return [];
    const cl = (state.seoClients || []).filter(c => c && c.name && !c.archived);
    const c = cl.find(x => String(x.name).toLowerCase() === n) || cl.find(x => { const a = String(x.name).toLowerCase(); return a.indexOf(n) === 0 || n.indexOf(a) === 0; });
    return c ? (c.keywords || []).map(k => String(k.text || '').trim()).filter(Boolean).slice(0, 60) : [];
  },
  setHours: (projectId, h) => window.EdgeOversee ? EdgeOversee.setHours(String(projectId), Number(h) || 0) : Promise.reject(new Error('Baseboard isn’t in this browser'))
};

/* Live sync with the Deep SEO Audit folder keeps running while anyone has the tool open, even with the
   tracker closed: every 15 minutes, and only one browser at a time (the lock is in the team workspace). */
function backgroundSync(){
  const H = window.EDGE_TRACKER_HOST;
  if (!window.EdgeTrackerSync || document.visibilityState !== 'visible' || !H.uid() || !H.db()) return;
  EdgeTrackerSync.run({fdb: H.db(), uid: H.uid(), key: H.key(), who: H.me(), minGap: 15 * 60e3}).catch(() => {});
}
setTimeout(backgroundSync, 20000);
setInterval(backgroundSync, 15 * 60e3);

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/></svg>';

const css = `
.os-sub-b.os-sub-trk{position:relative}
.os-sub-b.os-sub-bb img{width:16px;height:16px;border-radius:4px;display:block;flex:none;box-shadow:0 1px 2px rgba(10,69,82,.25)}
body.trk-open .eu-dock{opacity:0;pointer-events:none;transform:translateY(12px)}
.trk-panel{position:fixed;left:0;right:0;bottom:0;top:var(--trk-top,64px);z-index:60;display:flex;flex-direction:column;
  background:#f7f9f9;border-top:1px solid #e4eaeb;box-shadow:0 -24px 60px -30px rgba(0,40,46,.35);
  opacity:0;transform:translateY(18px) scale(.995);pointer-events:none;visibility:hidden;
  transition:opacity .32s cubic-bezier(.2,.8,.2,1),transform .42s cubic-bezier(.2,.8,.2,1),visibility 0s linear .42s}
.trk-panel.on{opacity:1;transform:none;pointer-events:auto;visibility:visible;transition:opacity .32s cubic-bezier(.2,.8,.2,1),transform .42s cubic-bezier(.2,.8,.2,1),visibility 0s}
.trk-panel iframe{flex:1;width:100%;border:0;display:block;background:transparent}
.trk-x{position:absolute;top:32px;right:40px;z-index:2;width:36px;height:36px;border-radius:12px;border:1px solid rgba(255,255,255,.25);
  background:rgba(255,255,255,.12);color:#fff;font:400 22px/1 Inter,sans-serif;cursor:pointer;display:grid;place-items:center;backdrop-filter:blur(6px);
  transition:background .18s,transform .18s}
.trk-x:hover{background:rgba(255,255,255,.22);transform:rotate(90deg)}
.trk-load{position:absolute;inset:0;display:grid;place-items:center;color:#66747c;font:500 13px Inter,sans-serif;pointer-events:none;transition:opacity .25s}
.trk-load.gone{opacity:0}
@media (prefers-reduced-motion:reduce){.trk-panel,.trk-panel.on{transition:none;transform:none}}
`;

let panel = null, frame = null, isOpen = false;

function topOf(){
  const nav = $('topNav');
  const b = nav ? nav.getBoundingClientRect().bottom : 0;
  return Math.max(0, Math.round(b)) + 'px';
}
function build(){
  if (panel) return;
  const st = document.createElement('style'); st.id = 'trkCss'; st.textContent = css; document.head.appendChild(st);
  panel = document.createElement('section');
  panel.className = 'trk-panel'; panel.id = 'trkPanel';
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'SEO team tracker'); panel.setAttribute('aria-hidden', 'true');
  panel.innerHTML = '<button type="button" class="trk-x" id="trkClose" title="Close the team tracker (Esc)" aria-label="Close">&times;</button><div class="trk-load" id="trkLoad">Opening the team tracker…</div>';
  document.body.appendChild(panel);
  $('trkClose').addEventListener('click', close);
}
function open(){
  build();
  if (!frame){
    frame = document.createElement('iframe');
    frame.title = 'SEO team tracker';
    frame.src = 'team-tracker.html?v=10';
    frame.addEventListener('load', () => {
      const l = $('trkLoad'); if (l) l.classList.add('gone');
      /* Escape inside the tracker closes the panel too, unless one of its own dialogs is open. */
      try{
        frame.contentWindow.addEventListener('keydown', e => {
          if (e.key !== 'Escape') return;
          const d = frame.contentDocument; if (d && d.querySelector('.scrim.show')) return;
          close();
        });
      }catch(e){}
    });
    panel.appendChild(frame);
  }
  panel.style.setProperty('--trk-top', topOf());
  isOpen = true;
  panel.classList.add('on'); panel.setAttribute('aria-hidden', 'false');
  paint();
  if (!RM()) requestAnimationFrame(() => { try{ frame.focus(); }catch(e){} });
}
function close(){
  if (!panel || !isOpen) return;
  isOpen = false;
  panel.classList.remove('on'); panel.setAttribute('aria-hidden', 'true');
  paint();
}
function toggle(){ if (isOpen) close(); else open(); }
let wasOn = null;
function paint(){
  const b = $('osSubTrk'); if (!b) return;
  /* While the tracker is open it is the highlighted sub-tool; whichever was lit before lights up again on close. */
  if (isOpen){
    const cur = document.querySelector('#osSub .os-sub-b.on:not(.os-sub-trk)');
    if (cur){ wasOn = cur; cur.classList.remove('on'); }
  } else if (wasOn && !document.querySelector('#osSub .os-sub-b.on')){ wasOn.classList.add('on'); wasOn = null; }
  b.classList.toggle('on', isOpen);
  b.setAttribute('aria-pressed', isOpen ? 'true' : 'false');
  document.body.classList.toggle('trk-open', isOpen);
}

/* The button sits right after GBP Tracker in SEO's sub-tools. edge-os.js builds that bar once
   the app is up, so wait for it rather than assume it's there. */
function addButton(){
  const sub = $('osSub'); if (!sub || $('osSubTrk')) return !!sub;
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'osSubTrk'; b.className = 'os-sub-b os-sub-trk';
  b.title = 'SEO team tracker: who’s working on what';
  b.setAttribute('aria-pressed', 'false');
  b.innerHTML = ICON + '<span class="l">Team tracker</span>';
  const after = sub.querySelector('.os-sub-b[data-sub="serp"]') || sub.querySelector('.os-sub-b[data-sub="gbp"]');   /* Clients · GBP Tracker · Live SERP · Team tracker · Baseboard */
  if (after && after.nextSibling) sub.insertBefore(b, after.nextSibling); else sub.appendChild(b);
  b.addEventListener('click', e => { e.stopPropagation(); toggle(); });
  /* Baseboard (the team's Kanban boards in Basecamp): a shortcut right beside the tracker. With the
     extension installed it switches to (or opens) Basecamp with the boards up; without it, it says how to get it. */
  const bb = document.createElement('button');
  bb.type = 'button'; bb.id = 'osSubBb'; bb.className = 'os-sub-b os-sub-bb';
  bb.title = 'Open Baseboard: the team’s boards in Basecamp';
  bb.innerHTML = '<img src="baseboard-mark.svg" alt="" width="16" height="16"><span class="l">Baseboard</span>';
  b.after(bb);
  bb.addEventListener('click', async e => {
    e.stopPropagation();
    if (window.EdgeOversee && EdgeOversee.present()){
      try{ await EdgeOversee.call('open', {}, 15000); return; }catch(er){}
    }
    /* no extension in this browser: say so rather than sending anyone off to a page */
    try{ if (typeof toast === 'function') toast('Baseboard lives inside Basecamp. Install the Baseboard extension (2.32+) and reload to open it straight from here.'); }catch(er){}
  });
  /* Going anywhere else in the tool closes the panel. */
  sub.addEventListener('click', e => { const x = e.target.closest('.os-sub-b'); if (x && x !== b && x !== bb){ wasOn = null; close(); } }, true);
  const secs = $('osSecs'); if (secs) secs.addEventListener('click', () => close());
  const home = $('tnHome'); if (home) home.addEventListener('click', () => close());
  return true;
}
if (!addButton()){
  const t = setInterval(() => { if (addButton()) clearInterval(t); }, 400);
  setTimeout(() => clearInterval(t), 60000);
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && isOpen){ close(); }
});
window.addEventListener('resize', () => { if (panel) panel.style.setProperty('--trk-top', topOf()); });

window.EDGE_tracker = {open, close, toggle, isOpen: () => isOpen};
})();
