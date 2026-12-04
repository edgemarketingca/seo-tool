/* ==========================================================================
   FOLDERS AND LABELS, the same everywhere

   One set of folders and one set of labels for every client, used by SEO,
   Google Ads, Paid Social, Social media and Reporting. A client filed in
   "Retainers" (or labelled "VIP") shows that way in every pillar, so a
   person sorts a client once.

   · Folders are the SEO client folders (state.seoFolders, client.folderId),
     so nothing changes for the folders that already exist.
   · Labels are new: several per client, each with its own colour, kept in
     state.settings.clientLabels = {defs: [{id, name, c}], of: {clientId: [labelId]}}
     (a settings key of its own, so it syncs to the team like every setting).

   Each pillar draws the chips row with EDGE_groups.bar(), each card gets
   EDGE_groups.tags(client) and a "…" button (data-gmenu="clientId") that
   opens the folder and label menu. A card can also be dragged onto a folder
   chip, like on SEO clients.
   ========================================================================== */
(function () {
'use strict';
if (typeof document === 'undefined') return;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const S = () => (typeof state !== 'undefined' && state) ? state : {};
const uidOf = () => (typeof uid === 'function' ? uid() : 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
const toast = (m, k) => { try{ if (window.EDGE_OS && EDGE_OS.fx) EDGE_OS.fx.toast(m, k || 'ok'); else if (typeof toastMsg === 'function') toastMsg(m, k); }catch(e){} };
const persist = () => { try{ save(); }catch(e){} };
const PALETTE = [['#FFF1E6', '#B4520E'], ['#E8F3FF', '#1D5FB4'], ['#EAF7EF', '#1E7A45'], ['#F4ECFF', '#6B3FB0'], ['#FFEDEF', '#B42335'], ['#FFF8DB', '#8A6A00'], ['#E9F7F8', '#0F6E77'], ['#F1F3F5', '#4B5560']];

/* ---------- data ---------- */
const clients = () => (S().seoClients || []).filter(Boolean);
const folders = () => (S().seoFolders || []).filter(Boolean);
const isInactiveF = f => !!f && /inactive|archiv/i.test(f.name || '');
const folderOf = c => (c && folders().find(f => f.id === c.folderId)) || null;
const inactive = c => isInactiveF(folderOf(c));
function L(){ const st = S(); st.settings = st.settings || {}; const v = st.settings.clientLabels; return v && typeof v === 'object' ? {defs: Array.isArray(v.defs) ? v.defs : [], of: v.of && typeof v.of === 'object' ? v.of : {}} : {defs: [], of: {}}; }
function setL(v){ const st = S(); st.settings = Object.assign({}, st.settings || {}, {clientLabels: v}); persist(); }
const labels = () => L().defs;
const labelsOf = c => { if (!c) return []; const D = L(), ids = D.of[c.id] || []; return ids.map(id => D.defs.find(d => d.id === id)).filter(Boolean); };
function toggleLabel(c, id){
  const D = L(), cur = (D.of[c.id] || []).slice(), i = cur.indexOf(id);
  if (i > -1) cur.splice(i, 1); else cur.push(id);
  const of = Object.assign({}, D.of); if (cur.length) of[c.id] = cur; else delete of[c.id];
  setL({defs: D.defs, of}); changed();
}
function addLabel(name){
  name = String(name || '').trim().slice(0, 40); if (!name) return null;
  const D = L(), had = D.defs.find(d => d.name.toLowerCase() === name.toLowerCase()); if (had) return had;
  const d = {id: uidOf(), name, c: D.defs.length % PALETTE.length};
  setL({defs: D.defs.concat([d]), of: D.of}); return d;
}
function renameLabel(id, name){ const D = L(); name = String(name || '').trim().slice(0, 40); if (!name) return; setL({defs: D.defs.map(d => d.id === id ? Object.assign({}, d, {name}) : d), of: D.of}); changed(); }
function deleteLabel(id){ const D = L(), of = {}; Object.keys(D.of).forEach(k => { const v = D.of[k].filter(x => x !== id); if (v.length) of[k] = v; }); setL({defs: D.defs.filter(d => d.id !== id), of}); changed(); }
function setFolder(c, fid){
  if (!c) return;
  if ((c.folderId || '') === (fid || '')) return;
  if (fid) c.folderId = fid; else delete c.folderId;
  persist(); changed();
}
function newFolder(name){
  name = String(name || '').trim().slice(0, 60); if (!name) return null;
  const had = folders().find(f => f.name.toLowerCase() === name.toLowerCase()); if (had) return had;
  const f = {id: uidOf(), name, collapsed: false};
  S().seoFolders = (S().seoFolders || []).concat([f]); persist(); return f;
}
async function askText(title, msg, ph){
  try{ if (typeof ask === 'function') return await ask(title, msg, ph); }catch(e){ return null; }
  return window.prompt(msg || title, '');
}

/* Every pillar repaints when folders or labels change. */
const subs = new Set();
function changed(){ subs.forEach(fn => { try{ fn(); }catch(e){} }); try{ if (window.EDGE_DS && EDGE_DS.seo){ EDGE_DS.seo.sig = ''; EDGE_DS.seo.apply(true); } }catch(e){} }

/* ---------- filter state, per pillar (kept for this browser tab) ---------- */
const views = {};
function view(key){ if (!views[key]){ let v = null; try{ v = JSON.parse(sessionStorage.getItem('grp:' + key) || 'null'); }catch(e){} views[key] = v && typeof v === 'object' ? v : {f: 'all', l: ''}; } return views[key]; }
function setView(key, v){ views[key] = Object.assign(view(key), v); try{ sessionStorage.setItem('grp:' + key, JSON.stringify(views[key])); }catch(e){} }
/* Does a client (or "no client": an account not linked yet) belong in the current folder/label view? */
function shows(key, c){
  const v = view(key);
  if (v.f === 'unlinked') return !c;
  if (v.l && !(c && labelsOf(c).some(d => d.id === v.l))) return false;
  if (v.f === 'all') return !c || !inactive(c);
  if (v.f === 'inactive') return !!c && inactive(c);
  return !!c && c.folderId === v.f;
}

/* ---------- drawing ---------- */
const tone = d => PALETTE[(d && d.c != null ? d.c : 0) % PALETTE.length];
function labelPill(d, extra){ const t = tone(d); return '<span class="grp-lb' + (extra || '') + '" style="--lb-bg:' + t[0] + ';--lb-fg:' + t[1] + '" title="Label: ' + esc(d.name) + '"><i></i>' + esc(d.name) + '</span>'; }
/* The tags a card shows: its folder (unless the folder tab already says so) and its labels. */
function tags(key, c){
  if (!c) return '';
  const v = view(key), f = folderOf(c);
  const fp = f && !isInactiveF(f) && v.f !== f.id ? '<span class="grp-fd" title="Folder: ' + esc(f.name) + '"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>' + esc(f.name) + '</span>' : '';
  const ls = labelsOf(c).map(d => labelPill(d)).join('');
  return fp || ls ? '<span class="grp-tags">' + fp + ls + '</span>' : '';
}
const menuBtn = c => c ? '<span class="grp-mb" role="button" tabindex="0" data-gmenu="' + esc(c.id) + '" title="Folder and labels"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></span>' : '';
/* The chips row: folders (with counts), "Not linked" where accounts can lack a client, then labels. */
function bar(key, opts){
  opts = opts || {};
  const v = view(key), pool = opts.items || clients().map(c => ({c}));
  const count = fn => pool.filter(x => fn(x.c)).length;
  const fs = folders().filter(f => !isInactiveF(f));
  const chip = (k, l, n, title) => '<button type="button" class="grp-chip' + (v.f === k ? ' on' : '') + '" data-gf="' + esc(k) + '"' + (title ? ' title="' + esc(title) + '"' : '') + '>' + esc(l) + '<i>' + n + '</i></button>';
  const nInactive = count(c => !!c && inactive(c));
  const lb = labels();
  return '<div class="grp-bar" data-gbar="' + esc(key) + '">' +
    '<div class="grp-row">' + chip('all', opts.allLabel || 'All', count(c => !c || !inactive(c))) +
      fs.map(f => chip(f.id, f.name, count(c => !!c && c.folderId === f.id))).join('') +
      (opts.unlinked ? chip('unlinked', 'Not linked', count(c => !c), 'Accounts not linked to a client yet') : '') +
      (nInactive ? chip('inactive', 'Inactive', nInactive) : '') +
      '<button type="button" class="grp-add" data-gnewf title="New folder (or drop a card here to start one)"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>Folder</button>' +
    '</div>' +
    '<div class="grp-row lbs"><span class="grp-lt">Labels</span>' +
      (lb.length ? lb.map(d => { const t = tone(d); return '<button type="button" class="grp-lbf' + (v.l === d.id ? ' on' : '') + '" data-gl="' + esc(d.id) + '" style="--lb-bg:' + t[0] + ';--lb-fg:' + t[1] + '"><i></i>' + esc(d.name) + '<em>' + count(c => !!c && labelsOf(c).some(x => x.id === d.id)) + '</em></button>'; }).join('') : '<span class="grp-none">None yet: use “…” on a card to add one</span>') +
      '<button type="button" class="grp-add" data-gnewl><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>Label</button>' +
      (lb.length ? '<button type="button" class="grp-lnk" data-gmanage>Manage</button>' : '') +
    '</div>' +
    '<div class="grp-hint">Folders and labels are shared by SEO, Google Ads, Social and Reporting. Drag a card onto a folder, or use “…” on it.</div>' +
  '</div>';
}

/* Only the labels row (for SEO, which already has its own folder chips). */
function labelRow(key, opts){
  opts = opts || {};
  const v = view(key), pool = opts.items || clients().map(c => ({c})), lb = labels();
  const count = fn => pool.filter(x => fn(x.c)).length;
  return '<div class="grp-bar slim" data-gbar="' + esc(key) + '"><div class="grp-row lbs"><span class="grp-lt">Labels</span>' +
    (lb.length ? lb.map(d => { const t = tone(d); return '<button type="button" class="grp-lbf' + (v.l === d.id ? ' on' : '') + '" data-gl="' + esc(d.id) + '" style="--lb-bg:' + t[0] + ';--lb-fg:' + t[1] + '"><i></i>' + esc(d.name) + '<em>' + count(c => !!c && labelsOf(c).some(x => x.id === d.id)) + '</em></button>'; }).join('') : '<span class="grp-none">None yet: use “…” on a card to add one</span>') +
    '<button type="button" class="grp-add" data-gnewl><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>Label</button>' +
    (lb.length ? '<button type="button" class="grp-lnk" data-gmanage>Manage</button>' : '') + '</div></div>';
}
const labelOk = (key, c) => { const l = view(key).l; return !l || !!(c && labelsOf(c).some(d => d.id === l)); };

/* ---------- the "…" menu: folder and labels for one client ---------- */
let pop = null;
function closeMenu(){ if (pop){ pop.remove(); pop = null; } document.removeEventListener('mousedown', away, true); document.removeEventListener('keydown', escKey, true); }
function away(e){ if (pop && !pop.contains(e.target)) closeMenu(); }
function escKey(e){ if (e.key === 'Escape') closeMenu(); }
function menu(anchor, c){
  closeMenu(); if (!c) return;
  pop = document.createElement('div'); pop.className = 'grp-pop';
  const paint = () => {
    const mine = labelsOf(c).map(d => d.id), f = folderOf(c);
    pop.innerHTML = '<div class="grp-ph"><b>' + esc(c.name) + '</b><small>Shared by every pillar</small></div>' +
      '<div class="grp-ps">Folder</div><div class="grp-pl">' +
        '<button type="button" data-pf=""' + (!f ? ' class="on"' : '') + '>No folder</button>' +
        folders().map(x => '<button type="button" data-pf="' + esc(x.id) + '"' + (f && f.id === x.id ? ' class="on"' : '') + '>' + esc(x.name) + '</button>').join('') +
        '<button type="button" class="new" data-pnewf>+ New folder</button></div>' +
      '<div class="grp-ps">Labels</div><div class="grp-pl">' +
        labels().map(d => '<button type="button" data-pl="' + esc(d.id) + '" class="lb' + (mine.indexOf(d.id) > -1 ? ' on' : '') + '">' + labelPill(d) + '<span class="ck">' + (mine.indexOf(d.id) > -1 ? '✓' : '') + '</span></button>').join('') +
        '<form class="grp-pnew" data-pnewl><input type="text" placeholder="New label, e.g. Retainer" maxlength="40"><button type="submit">Add</button></form></div>';
    pop.querySelectorAll('[data-pf]').forEach(b => b.addEventListener('click', () => { setFolder(c, b.dataset.pf); toast(b.dataset.pf ? c.name + ' is now in ' + (folders().find(x => x.id === b.dataset.pf) || {}).name : c.name + ' is out of its folder'); paint(); }));
    pop.querySelector('[data-pnewf]').addEventListener('click', async () => { closeMenu(); const n = await askText('New folder', 'What should this folder be called?', 'Folder name'); const nf = newFolder(n); if (nf){ setFolder(c, nf.id); toast('Folder ' + nf.name + ' added with ' + c.name); } });
    pop.querySelectorAll('[data-pl]').forEach(b => b.addEventListener('click', () => { toggleLabel(c, b.dataset.pl); paint(); }));
    const fm = pop.querySelector('[data-pnewl]'); fm.addEventListener('submit', e => { e.preventDefault(); const i = fm.querySelector('input'); const d = addLabel(i.value); if (d){ if (!labelsOf(c).some(x => x.id === d.id)) toggleLabel(c, d.id); paint(); const i2 = pop.querySelector('[data-pnewl] input'); if (i2) i2.focus(); } });
  };
  paint();
  document.body.appendChild(pop);
  const r = anchor.getBoundingClientRect(), w = 270;
  pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
  const top = r.bottom + 6; pop.style.top = (top + 380 > innerHeight ? Math.max(8, r.top - 6 - Math.min(380, pop.offsetHeight || 380)) : top) + 'px';
  requestAnimationFrame(() => pop && pop.classList.add('on'));
  setTimeout(() => { document.addEventListener('mousedown', away, true); document.addEventListener('keydown', escKey, true); }, 0);
}
/* Labels: rename or delete. */
function manage(anchor){
  closeMenu();
  pop = document.createElement('div'); pop.className = 'grp-pop';
  const paint = () => {
    pop.innerHTML = '<div class="grp-ph"><b>Labels</b><small>Rename or delete; deleting takes it off every client</small></div><div class="grp-pl">' +
      labels().map(d => '<div class="grp-mrow">' + labelPill(d) + '<span class="sp"></span><button type="button" data-mr="' + esc(d.id) + '">Rename</button><button type="button" class="bad" data-md="' + esc(d.id) + '">Delete</button></div>').join('') + '</div>';
    pop.querySelectorAll('[data-mr]').forEach(b => b.addEventListener('click', async () => { const d = labels().find(x => x.id === b.dataset.mr); const n = await askText('Rename label', 'New name for “' + d.name + '”:', d.name); if (n){ renameLabel(d.id, n); paint(); } }));
    pop.querySelectorAll('[data-md]').forEach(b => b.addEventListener('click', () => { if (b.dataset.arm !== '1'){ b.dataset.arm = '1'; b.textContent = 'Click again'; return; } deleteLabel(b.dataset.md); const v = Object.keys(views); v.forEach(k => { if (views[k].l === b.dataset.md) setView(k, {l: ''}); }); paint(); }));
  };
  paint(); document.body.appendChild(pop);
  const r = anchor.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(innerWidth - 290, r.left)) + 'px'; pop.style.top = (r.bottom + 6) + 'px';
  requestAnimationFrame(() => pop && pop.classList.add('on'));
  setTimeout(() => { document.addEventListener('mousedown', away, true); document.addEventListener('keydown', escKey, true); }, 0);
}

/* ---------- wiring a pillar: chips, menus, drag onto a folder ---------- */
const findClient = id => clients().find(c => c.id === id) || null;
function wire(root, key, repaint){
  if (!root) return;
  root.querySelectorAll('[data-gbar="' + key + '"] [data-gf]').forEach(b => b.addEventListener('click', () => { setView(key, {f: b.dataset.gf}); repaint(); }));
  root.querySelectorAll('[data-gbar="' + key + '"] [data-gl]').forEach(b => b.addEventListener('click', () => { setView(key, {l: view(key).l === b.dataset.gl ? '' : b.dataset.gl}); repaint(); }));
  const nf = root.querySelector('[data-gbar="' + key + '"] [data-gnewf]'); if (nf) nf.addEventListener('click', async () => { const n = await askText('New folder', 'What should this folder be called?', 'Folder name'); const f = newFolder(n); if (f){ toast('Folder ' + f.name + ' added'); setView(key, {f: f.id}); repaint(); } });
  const nl = root.querySelector('[data-gbar="' + key + '"] [data-gnewl]'); if (nl) nl.addEventListener('click', async () => { const n = await askText('New label', 'Name the label (e.g. Retainer, VIP, Onboarding):', 'Label'); const d = addLabel(n); if (d){ toast('Label ' + d.name + ' added: use “…” on a card to put it on clients'); repaint(); } });
  const mg = root.querySelector('[data-gbar="' + key + '"] [data-gmanage]'); if (mg) mg.addEventListener('click', e => manage(e.currentTarget));
  root.querySelectorAll('[data-gmenu]').forEach(b => {
    const open = e => { e.preventDefault(); e.stopPropagation(); menu(b, findClient(b.dataset.gmenu)); };
    b.addEventListener('click', open, true);
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') open(e); });
    b.addEventListener('pointerdown', e => e.stopPropagation());
  });
  Drag.attach(root, key, repaint);
}
const Drag = {
  attach(root, key, repaint){
    root.querySelectorAll('[data-gcid]').forEach(card => {
      if (card.__gdrag) return; card.__gdrag = 1;
      card.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('[data-gmenu],input,select,textarea,a')) return;
        const sx = e.clientX, sy = e.clientY, c = findClient(card.dataset.gcid); if (!c) return;
        let ghost = null, over = null, lastY = sy, scr = 0;
        /* near the top or bottom edge the page scrolls, so a folder chip that is out of view can be reached */
        const edge = () => { const h = innerHeight, d = lastY < 70 ? -(70 - lastY) : lastY > h - 50 ? (lastY - (h - 50)) : 0; if (d) scrollBy(0, Math.max(-24, Math.min(24, d / 2))); scr = ghost ? requestAnimationFrame(edge) : 0; };
        const zones = () => [...root.querySelectorAll('[data-gbar="' + key + '"] [data-gf], [data-gbar="' + key + '"] [data-gnewf]')];
        const move = ev => {
          if (!ghost){
            if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
            ghost = document.createElement('div'); ghost.className = 'grp-ghost'; ghost.innerHTML = '<b>' + esc(c.name) + '</b><small>Drop on a folder</small>';
            document.body.appendChild(ghost); document.body.classList.add('grp-dragging'); card.classList.add('grp-lifted');
            scr = requestAnimationFrame(edge);
          }
          lastY = ev.clientY;
          ghost.style.transform = 'translate(' + (ev.clientX + 14) + 'px,' + (ev.clientY + 12) + 'px)';
          const el = document.elementFromPoint(ev.clientX, ev.clientY), z = el && el.closest('[data-gf],[data-gnewf]');
          const hit = z && zones().indexOf(z) > -1 ? z : null;
          if (hit !== over){ if (over) over.classList.remove('grp-over'); over = hit; if (over) over.classList.add('grp-over'); }
        };
        const up = async () => {
          document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
          if (!ghost) return;
          cancelAnimationFrame(scr);
          ghost.remove(); ghost = null; document.body.classList.remove('grp-dragging'); card.classList.remove('grp-lifted');
          /* the click that follows a drag must not open the card */
          const stop = ev => { ev.stopPropagation(); ev.preventDefault(); }; card.addEventListener('click', stop, {capture: true, once: true}); setTimeout(() => card.removeEventListener('click', stop, true), 400);
          if (!over) return;
          over.classList.remove('grp-over');
          if (over.hasAttribute('data-gnewf')){ const n = await askText('New folder', 'Name the folder for ' + c.name + ':', 'Folder name'); const f = newFolder(n); if (f){ setFolder(c, f.id); toast(c.name + ' is now in ' + f.name); } repaint(); return; }
          const k = over.dataset.gf;
          if (k === 'unlinked') return;
          if (k === 'all') setFolder(c, '');
          else if (k === 'inactive'){ const f = folders().find(isInactiveF) || newFolder('Inactive'); setFolder(c, f.id); }
          else setFolder(c, k);
          toast(k === 'all' ? c.name + ' is out of its folder' : c.name + ' is now in ' + ((folders().find(x => x.id === (k === 'inactive' ? (folders().find(isInactiveF) || {}).id : k)) || {}).name || 'the folder'));
          repaint();
        };
        document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
      });
    });
  }
};

/* ---------- styles ---------- */
const css = `
.grp-bar{display:flex;flex-direction:column;gap:8px;margin:22px 0 10px}
.grp-bar.slim{margin:6px 0 4px}
.grp-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.grp-chip{display:inline-flex;align-items:center;gap:7px;border:1px solid #E6E8EB;background:#fff;border-radius:999px;padding:6px 12px;font:600 12.5px Inter,system-ui,sans-serif;color:#3B4650;cursor:pointer;transition:background .15s,border-color .15s,color .15s,transform .15s,box-shadow .15s}
.grp-chip i{font-style:normal;font-weight:600;font-size:11px;color:#8A949C;background:#F2F4F5;border-radius:999px;padding:1px 7px}
.grp-chip:hover{border-color:#cfd4d8}
.grp-chip.on{background:#004851;border-color:#004851;color:#fff}
.grp-chip.on i{background:rgba(255,255,255,.18);color:#fff}
.grp-add{display:inline-flex;align-items:center;gap:5px;border:1px dashed #cdd3d7;background:transparent;border-radius:999px;padding:6px 11px;font:600 12px Inter,system-ui,sans-serif;color:#5d6a73;cursor:pointer}
.grp-add:hover{border-color:#004851;color:#004851}
.grp-row.lbs{gap:6px}
.grp-lt{font:700 10.5px Inter,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#98A2AA;margin-right:4px}
.grp-none{font-size:12px;color:#98A2AA}
.grp-lbf{display:inline-flex;align-items:center;gap:6px;border:1px solid transparent;background:var(--lb-bg);color:var(--lb-fg);border-radius:999px;padding:4px 10px;font:600 11.5px Inter,system-ui,sans-serif;cursor:pointer;transition:box-shadow .15s,transform .15s}
.grp-lbf i,.grp-lb i{width:7px;height:7px;border-radius:50%;background:currentColor;display:inline-block}
.grp-lbf em{font-style:normal;opacity:.7;font-size:10.5px}
.grp-lbf.on{box-shadow:0 0 0 2px currentColor}
.grp-lnk{border:0;background:none;color:#5d6a73;font:600 12px Inter,system-ui,sans-serif;text-decoration:underline;cursor:pointer;padding:4px}
.grp-hint{font-size:11.5px;color:#98A2AA}
.grp-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
.grp-lb{display:inline-flex;align-items:center;gap:5px;background:var(--lb-bg);color:var(--lb-fg);border-radius:999px;padding:2px 8px;font:600 10.5px Inter,system-ui,sans-serif;white-space:nowrap}
.grp-fd{display:inline-flex;align-items:center;gap:4px;background:#F2F4F5;color:#4B5560;border-radius:999px;padding:2px 8px;font:600 10.5px Inter,system-ui,sans-serif;white-space:nowrap}
.grp-mb{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:8px;color:#8A949C;cursor:pointer;flex:none;transition:background .15s,color .15s}
.grp-mb:hover,.grp-mb:focus-visible{background:#F2F4F5;color:#2B3640;outline:0}
.grp-pop{position:fixed;z-index:9000;width:270px;max-height:min(440px,80vh);overflow:auto;background:#fff;border:1px solid #E6E8EB;border-radius:14px;box-shadow:0 22px 48px -18px rgba(16,24,40,.35);padding:10px;opacity:0;transform:translateY(-4px) scale(.98);transition:opacity .16s,transform .16s cubic-bezier(.2,.8,.2,1);font-family:Inter,system-ui,sans-serif}
.grp-pop.on{opacity:1;transform:none}
.grp-ph{padding:4px 6px 8px;border-bottom:1px solid #F0F1F3;margin-bottom:6px}
.grp-ph b{display:block;font-size:13px;color:#171614}
.grp-ph small{font-size:11px;color:#98A2AA}
.grp-ps{font:700 10px Inter,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#98A2AA;margin:8px 6px 4px}
.grp-pl{display:flex;flex-direction:column;gap:1px}
.grp-pl > button{display:flex;align-items:center;gap:8px;width:100%;text-align:left;border:0;background:none;border-radius:8px;padding:7px 8px;font:500 12.5px Inter,system-ui,sans-serif;color:#2B3640;cursor:pointer}
.grp-pl > button:hover{background:#F5F6F7}
.grp-pl > button.on{background:#EEF6F6;color:#004851;font-weight:600}
.grp-pl > button.new{color:#004851;font-weight:600}
.grp-pl > button .ck{margin-left:auto;color:#004851;font-weight:700}
.grp-pnew{display:flex;gap:6px;margin-top:6px;padding:0 4px}
.grp-pnew input{flex:1;min-width:0;height:30px;border:1px solid #E6E8EB;border-radius:8px;padding:0 9px;font:inherit;font-size:12.5px}
.grp-pnew button{height:30px;border:0;border-radius:8px;background:#004851;color:#fff;font:600 12px Inter,system-ui,sans-serif;padding:0 12px;cursor:pointer}
.grp-mrow{display:flex;align-items:center;gap:6px;padding:5px 6px}
.grp-mrow .sp{flex:1}
.grp-mrow button{border:1px solid #E6E8EB;background:#fff;border-radius:7px;padding:3px 8px;font:600 11px Inter,system-ui,sans-serif;cursor:pointer;color:#3B4650}
.grp-mrow button.bad{color:#B42335}
.grp-ghost{position:fixed;left:0;top:0;z-index:9500;pointer-events:none;background:#fff;border:1px solid #E6E8EB;border-radius:12px;padding:8px 12px;box-shadow:0 18px 36px -14px rgba(0,0,0,.35);font-family:Inter,system-ui,sans-serif}
.grp-ghost b{display:block;font-size:12.5px}
.grp-ghost small{font-size:11px;color:#98A2AA}
body.grp-dragging [data-gf],body.grp-dragging [data-gnewf]{transition:transform .15s,box-shadow .15s}
body.grp-dragging [data-gf]:not([data-gf="unlinked"]),body.grp-dragging [data-gnewf]{box-shadow:0 0 0 2px rgba(0,72,81,.15)}
.grp-over{transform:scale(1.08);box-shadow:0 0 0 3px #E87722 !important}
.grp-lifted{opacity:.45}
body.grp-dragging{cursor:grabbing;user-select:none}
`;
const st = document.createElement('style'); st.id = 'grpCss'; st.textContent = css; (document.head || document.documentElement).appendChild(st);

window.EDGE_groups = {bar, labelRow, labelOk, tags, menuBtn, wire, shows, view, setView, labels, labelsOf, folderOf, setFolder, newFolder, addLabel, toggleLabel, deleteLabel, renameLabel, onChange: fn => subs.add(fn), changed, inactive};
})();
