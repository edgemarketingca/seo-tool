/* ==========================================================================
   CREATE AD / CREATE POST: write ads and posts for a client, share one link.

   Where:   Google Ads (Create ad), Social → Social ads (Create ad) and
            Social → Social media (Create post). Each of those pages lists its
            plans under its Create bar ([data-crlist="google|social_ad|post"]).
   What:    a plan in EDGE's ad-copy dossier format (the Electrogas HyperSight
            page): brief and project strip, the ads or posts with their copy
            and creative, targeting and budget, timeline, what's needed from
            the client. creative-view.js draws it, here and on the client link.
   Studio:  a full-screen editor. Every ad shows its feed preview beside its
            copy; click, drop or paste an image on the preview to swap it.
            Saves by itself.
   Claude:  Ask Claude opens Claude with the brief, the client's pages and ad
            accounts, and the exact call that fills the plan in the tool tab
            (EDGE_creative.fill), so Claude can research in Chrome and build it.
   Link:    publicViews/creative-<token> (approve.html?c=...), with two tabs:
            Content and Ad previews. Link admins can make a new link (the old
            one stops working), set or change an expiry date, and turn a link
            off or on again. Admins: state.settings.linkAdmins (emails); while
            that list is empty, everyone on the team is an admin.

   Storage (team, synced):
     users/{uid}/edgeCreative/{id}     {payload: JSON plan, kind, clientId, title, at, by}
     users/{uid}/edgeCreativeImg/{id}  {data: image as a data URL (resized), w, h, at}
   Public (anyone with the link): publicViews/creative-<token> {type: 'creative'|'revoked',
     payload, expiresAt, publishedAt, by} and publicViews/cimg-<token>-<image id> {type, data}.
   ========================================================================== */
(function () {
'use strict';
if (typeof document === 'undefined' || !document.getElementById('appShell')) return;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const $ = id => document.getElementById(id);
const S = () => (typeof state !== 'undefined' && state) ? state : {};
const toast = (m, k) => { try{ if (window.EDGE_OS && EDGE_OS.fx) EDGE_OS.fx.toast(m, k || 'ok'); else if (typeof toastMsg === 'function') toastMsg(m, k); }catch(e){} };
const meEmail = () => { try{ return (firebase.auth().currentUser || {}).email || ''; }catch(e){ return ''; } };
const meName = () => { const m = meEmail(); const tm = (S().teamMembers || []).find(t => t && t.email && String(t.email).toLowerCase() === m.toLowerCase()); return (tm && tm.name) || (m.split('@')[0] || 'Someone').replace(/^./, c => c.toUpperCase()); };
const clients = () => (S().seoClients || []).filter(Boolean).filter(c => !(window.EDGE_groups && EDGE_groups.inactive(c))).sort((a, b) => String(a.name).localeCompare(String(b.name)));
const clientById = id => (S().seoClients || []).find(c => c && c.id === id) || null;
const col = name => (typeof fbDb !== 'undefined' && fbDb && typeof fbUid !== 'undefined' && fbUid) ? fbDb.collection('users').doc(fbUid).collection(name) : null;
const pub = () => (typeof fbDb !== 'undefined' && fbDb) ? fbDb.collection('publicViews') : null;
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const newToken = () => { const a = new Uint8Array(16); (window.crypto || window.msCrypto).getRandomValues(a); return Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); };
const TOOL = () => location.origin + location.pathname.replace(/index\.html$/, '');
const linkUrl = tok => TOOL() + 'approve.html?c=creative-' + tok;
const fmtDay = t => new Date(t).toLocaleDateString('en-CA', {month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric'});
const today = () => new Date().toLocaleDateString('en-CA', {month: 'long', day: 'numeric', year: 'numeric'});
const lines = v => String(v || '').split('\n').map(x => x.trim()).filter(Boolean);
const csv = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
const KIND = {
  google: {l: 'Google Ads', item: 'Ad', items: 'Ads', where: 'ads'},
  social_ad: {l: 'Social ads', item: 'Ad', items: 'Ads', where: 'social'},
  post: {l: 'Social posts', item: 'Post', items: 'Posts', where: 'social'}
};
const CTAS = ['Learn More', 'Shop Now', 'Sign Up', 'Contact Us', 'Get Quote', 'Book Now', 'Apply Now', 'Download', 'Get Offer', 'Call Now', 'Subscribe', 'Watch More', 'Send Message', 'Request Time'];
const OBJECTIVES = ['Traffic → Website', 'Leads → Form', 'Awareness → Reach', 'Engagement', 'Video views', 'Sales → Website', 'Calls'];
const POST_NETS = ['facebook', 'instagram', 'youtube', 'linkedin', 'x'];
const AD_NETS = ['meta', 'youtube', 'linkedin', 'x'];
const V = () => window.CRV;
const RMO = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

/* ---------- plans and images (team-wide, live) ---------- */
const Store = {
  docs: {}, imgs: {}, unsub: null, started: false,
  start(){
    if (this.started) return; this.started = true;
    const go = () => {
      const c = col('edgeCreative'); if (!c){ setTimeout(go, 1500); return; }
      this.unsub = c.onSnapshot(snap => {
        const m = {};
        snap.forEach(d => { try{ const x = d.data() || {}; const p = JSON.parse(x.payload || '{}'); if (p && p.id) m[p.id] = p; }catch(e){} });
        /* the plan open in the studio keeps what is being typed */
        if (Studio.doc && m[Studio.doc.id] && Studio.dirty) m[Studio.doc.id] = Studio.doc;
        else if (Studio.doc && m[Studio.doc.id] && (m[Studio.doc.id].updatedAt || 0) > (Studio.doc.updatedAt || 0)){ Studio.doc = m[Studio.doc.id]; Studio.paint(); }
        this.docs = m; paintAll();
      }, () => {});
    };
    go();
  },
  list(kind){ return Object.keys(this.docs).map(k => this.docs[k]).filter(d => d && (!kind || d.kind === kind)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)); },
  async save(doc){
    const c = col('edgeCreative'); if (!c) throw new Error('Not signed in to the cloud yet.');
    if (doc._keepT) delete doc._keepT; else { doc.updatedAt = Date.now(); doc.updatedBy = meName(); }
    const str = JSON.stringify(doc);
    if (str.length > 900000) throw new Error('This plan is too big to save; shorten the copy.');
    this.docs[doc.id] = doc;
    await c.doc(doc.id).set({payload: str, kind: doc.kind, clientId: doc.clientId || '', title: String(doc.title || '').slice(0, 200), at: doc.updatedAt, by: doc.updatedBy});
    return doc;
  },
  async remove(id){ const c = col('edgeCreative'); delete this.docs[id]; if (c) await c.doc(id).delete(); paintAll(); },
  img(id){
    if (!id) return '';
    if (this.imgs[id] !== undefined) return this.imgs[id] || '';
    this.imgs[id] = '';
    const c = col('edgeCreativeImg');
    if (c) c.doc(id).get().then(d => { const u = d.exists ? String((d.data() || {}).data || '') : ''; if (u){ this.imgs[id] = u; Studio.refreshImages(); paintAll(); } }).catch(() => {});
    return '';
  },
  async putImg(data, w, h){
    const c = col('edgeCreativeImg'); if (!c) throw new Error('Not signed in to the cloud yet.');
    const id = 'i' + newId();
    await c.doc(id).set({data, w, h, at: Date.now(), by: meName()});
    this.imgs[id] = data;
    return id;
  }
};

/* ---------- images: resized in the browser before saving ---------- */
function readImage(file){
  return new Promise((res, rej) => {
    if (!file || !/^image\//.test(file.type)) return rej(new Error('That isn’t an image.'));
    if (file.size > 25e6) return rej(new Error('That image is over 25 MB.'));
    const fr = new FileReader();
    fr.onload = () => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('That image couldn’t be read.')); im.src = fr.result; };
    fr.onerror = () => rej(new Error('That image couldn’t be read.'));
    fr.readAsDataURL(file);
  });
}
async function shrink(file, max){
  const im = await readImage(file);
  max = max || 1600;
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d');
  const png = /png|gif|webp/.test(file.type) && max <= 600;   /* logos keep their transparency */
  if (!png){ cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); }
  cx.drawImage(im, 0, 0, w, h);
  let q = 0.86, out = cv.toDataURL(png ? 'image/png' : 'image/jpeg', q);
  while (!png && out.length > 850000 && q > 0.4){ q -= 0.12; out = cv.toDataURL('image/jpeg', q); }
  if (out.length > 900000) throw new Error('That image is too big even after resizing.');
  return {data: out, w, h};
}
const pickFile = () => new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => res(i.files && i.files[0]); i.click(); });

/* ---------- a new plan ---------- */
function blankItem(kind, net){
  const base = {id: 'a' + newId(), name: '', images: [], note: ''};
  if (kind === 'google') return Object.assign(base, {headlines: [], descriptions: [], destination: '', path1: '', path2: '', sitelinks: [], callouts: []});
  if (kind === 'post') return Object.assign(base, {networks: net ? [].concat(net) : ['facebook', 'instagram'], when: '', primary: '', hashtags: '', destination: '', visual: ''});
  return Object.assign(base, {network: net || 'meta', objective: 'Traffic → Website', format: 'Static', cta: 'Learn More', imageHeadline: '', visual: '', primary: '', headlines: [], descriptions: [], destination: ''});
}
function blankDoc(kind, c, title, net){
  const site = c && c.website ? String(c.website) : '';
  return {id: 'p' + newId(), kind, clientId: c ? c.id : '', clientName: c ? c.name : '', title: title || '', goal: '', status: 'draft',
    meta: {contact: '', objective: kind === 'google' ? 'Leads → Form' : kind === 'post' ? 'Engagement' : 'Traffic → Website', duration: '', budget: '', date: today(), preparedBy: meName()},
    docUrl: '', brand: {name: c ? c.name : '', with: '', domain: site.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, ''), handle: '', avatar: ''},
    items: [blankItem(kind, net)],
    targeting: kind === 'post' ? {} : {sets: [{name: kind === 'google' ? 'Search' : 'Cold audience', pct: 75, desc: '', money: []}, {name: kind === 'google' ? 'Brand' : 'Warm audience', pct: 25, desc: '', money: []}],
      boxes: [{l: 'Optimization', t: ''}, {l: 'Duration', t: ''}, {l: 'Budget', t: ''}], geo: [], demo: [], detailed: []},
    timeline: [], needed: {title: c ? 'Needed from ' + c.name : 'Needed from the client', due: '', items: []},
    brief: '', createdAt: Date.now(), createdBy: meName()};
}

/* ---------- client links ---------- */
function admins(){ const a = (S().settings || {}).linkAdmins; return Array.isArray(a) ? a.filter(Boolean).map(x => String(x).toLowerCase()) : []; }
function isAdmin(){ const a = admins(); return !a.length || a.indexOf(meEmail().toLowerCase()) > -1; }
function setAdmins(list){ const st = S(); st.settings = Object.assign({}, st.settings || {}, {linkAdmins: list}); try{ save(); }catch(e){} }
function linkState(doc){
  const sh = doc.share || {};
  if (!sh.token) return {k: 'none', l: 'No client link yet'};
  if (sh.revoked) return {k: 'off', l: 'Link turned off ' + (sh.revokedAt ? fmtDay(sh.revokedAt) : '')};
  if (sh.expiresAt && sh.expiresAt < Date.now()) return {k: 'expired', l: 'Link expired ' + fmtDay(sh.expiresAt)};
  return {k: 'live', l: 'Link live' + (sh.expiresAt ? ' until ' + fmtDay(sh.expiresAt) : '')};
}
/* What the client sees: the plan without the team's working notes. */
function publicCopy(doc){
  const p = JSON.parse(JSON.stringify(doc));
  ['share', 'brief', 'updatedBy', 'createdBy', 'createdAt', 'status', 'clientId'].forEach(k => delete p[k]);
  return p;
}
const sigOf = doc => { const c = publicCopy(doc); delete c.updatedAt; const s = JSON.stringify(c); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); };
const usedImgs = doc => { const ids = new Set(); (doc.items || []).forEach(it => (it.images || []).forEach(x => ids.add(x))); if (doc.brand && doc.brand.avatar) ids.add(doc.brand.avatar); return Array.from(ids).filter(Boolean); };
async function loadImg(id){ if (Store.imgs[id]) return Store.imgs[id]; const c = col('edgeCreativeImg'); if (!c) return ''; try{ const d = await c.doc(id).get(); const u = d.exists ? String((d.data() || {}).data || '') : ''; Store.imgs[id] = u; return u; }catch(e){ return ''; } }
const Link = {
  async publish(doc, opts){
    opts = opts || {};
    const P = pub(); if (!P) throw new Error('Not connected to the cloud.');
    const sh = doc.share || {};
    const tok = (!opts.fresh && sh.token && !sh.revoked) ? sh.token : (opts.token || newToken());
    const payload = JSON.stringify(publicCopy(doc));
    if (payload.length > 900000) throw new Error('This plan is too big for one link.');
    for (const id of usedImgs(doc)){ const u = await loadImg(id); if (u) await P.doc('cimg-' + tok + '-' + id).set({type: 'creativeimg', data: u, at: Date.now()}); }
    const expiresAt = opts.expiresAt !== undefined ? opts.expiresAt : (sh.token === tok ? (sh.expiresAt || 0) : 0);
    await P.doc('creative-' + tok).set({type: 'creative', kind: doc.kind, title: String(doc.title || '').slice(0, 200), payload, expiresAt: expiresAt || 0, publishedAt: Date.now(), by: meName()});
    const hist = (sh.history || []).slice(-20);
    if (sh.token && sh.token !== tok) hist.push({token: sh.token, until: Date.now(), why: opts.why || 'replaced'});
    doc.share = {token: tok, createdAt: sh.token === tok ? sh.createdAt : Date.now(), publishedAt: Date.now(), publishedSig: sigOf(doc), expiresAt: expiresAt || 0, by: meName(), revoked: false, history: hist};
    if (doc.status === 'draft') doc.status = 'sent';
    await Store.save(doc);
    return linkUrl(tok);
  },
  async off(doc, tok, why){
    const P = pub(); if (!P || !tok) return;
    try{ await P.doc('creative-' + tok).set({type: 'revoked', revokedAt: Date.now(), by: meName()}); }catch(e){}
    for (const id of usedImgs(doc)){ try{ await P.doc('cimg-' + tok + '-' + id).delete(); }catch(e){} }
  },
  async revoke(doc){
    if (!isAdmin()) throw new Error('Only link admins can turn a link off.');
    const sh = doc.share || {}; if (!sh.token) return;
    await this.off(doc, sh.token, 'off');
    doc.share = Object.assign({}, sh, {revoked: true, revokedAt: Date.now(), revokedBy: meName()});
    await Store.save(doc);
  },
  async restore(doc){
    if (!isAdmin()) throw new Error('Only link admins can turn a link back on.');
    const sh = doc.share || {}; if (!sh.token) return this.publish(doc);
    return this.publish(doc, {token: sh.token, fresh: true, expiresAt: sh.expiresAt && sh.expiresAt > Date.now() ? sh.expiresAt : 0});
  },
  async regenerate(doc){
    if (!isAdmin()) throw new Error('Only link admins can make a new link.');
    const sh = doc.share || {};
    if (sh.token && !sh.revoked) await this.off(doc, sh.token, 'regenerated');
    return this.publish(doc, {fresh: true, why: 'regenerated', expiresAt: sh.expiresAt && sh.expiresAt > Date.now() ? sh.expiresAt : 0});
  },
  async expire(doc, at){
    if (!isAdmin()) throw new Error('Only link admins can change when a link expires.');
    const sh = doc.share || {}; if (!sh.token || sh.revoked) throw new Error('Make the link first.');
    const P = pub(); await P.doc('creative-' + sh.token).set({expiresAt: at || 0}, {merge: true});
    doc.share = Object.assign({}, sh, {expiresAt: at || 0}); await Store.save(doc);
  }
};

/* ---------- the plans under each Create bar ---------- */
function card(doc){
  const c = clientById(doc.clientId), ls = linkState(doc), n = (doc.items || []).length, K = KIND[doc.kind] || KIND.social_ad;
  const changed = ls.k === 'live' && doc.share.publishedSig !== sigOf(doc);
  return '<div class="crl-card ' + ls.k + '" data-cropen="' + esc(doc.id) + '" tabindex="0" title="' + esc(doc.title || 'Untitled') + '">' +
    '<span class="crl-lg">' + (c && c.logoUrl ? '<img alt="" src="' + esc(c.logoUrl) + '" referrerpolicy="no-referrer">' : esc(String(doc.clientName || '?').charAt(0))) + '</span>' +
    '<div class="crl-t"><small>' + esc(doc.clientName || 'No client') + '</small><b>' + esc(doc.title || 'Untitled') + '</b><span>' + n + ' ' + esc(n === 1 ? K.item.toLowerCase() : K.items.toLowerCase()) + ' · updated ' + esc(fmtDay(doc.updatedAt || doc.createdAt || Date.now())) + (doc.updatedBy ? ' by ' + esc(doc.updatedBy) : '') + '</span></div>' +
    '<span class="crl-go" aria-hidden="true">→</span>' +
    '<div class="crl-foot"><span class="crl-st ' + ls.k + (changed ? ' stale' : '') + '">' + esc(changed ? 'Client sees an older version' : ls.l) + '</span>' +
    (ls.k === 'live' ? '<button type="button" class="crl-b" data-crcopy="' + esc(doc.id) + '" title="Copy the client link">Copy link</button>' : '') + '</div></div>';
}
function paintLists(root){
  (root || document).querySelectorAll('[data-crlist]').forEach(h => {
    const kind = h.dataset.crlist, list = Store.list(kind);
    const sig = JSON.stringify(list.map(d => [d.id, d.updatedAt, linkState(d).k, (d.share || {}).publishedSig === sigOf(d)]));
    if (h.dataset.sig === sig) return; h.dataset.sig = sig;
    h.innerHTML = list.length ? '<div class="crl">' + list.slice(0, 30).map(card).join('') + '</div>' : '';
  });
}
function paintAll(){ paintLists(document); }

/* ---------- small modal ---------- */
function modal(html, cls){
  const m = document.createElement('div'); m.className = 'crm-back';
  m.innerHTML = '<div class="crm ' + (cls || '') + '" role="dialog" aria-modal="true">' + html + '</div>';
  document.body.appendChild(m);
  const close = () => { m.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = e => { if (e.key === 'Escape'){ e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  m.addEventListener('mousedown', e => { if (e.target === m) close(); });
  m.querySelectorAll('[data-mclose]').forEach(b => b.addEventListener('click', close));
  return {el: m, close};
}

/* ---------- Create ad / Create post ---------- */
const Create = {
  open(kind, preset){
    preset = preset || {};
    const K = KIND[kind] || KIND.social_ad, cl = clients();
    const netPick = kind === 'post' ? '<label class="crm-l">Networks</label><div class="crm-nets">' + POST_NETS.map(n => '<label><input type="checkbox" value="' + n + '"' + (n === 'facebook' || n === 'instagram' ? ' checked' : '') + '> ' + esc(V().NETS[n].l) + '</label>').join('') + '</div>'
      : kind === 'social_ad' ? '<label class="crm-l">Network</label><select class="crm-in" data-net>' + AD_NETS.map(n => '<option value="' + n + '">' + esc(V().NETS[n].l) + '</option>').join('') + '</select>' : '';
    const m = modal('<h2>' + (kind === 'post' ? 'Create posts' : 'Create ' + (kind === 'google' ? 'Google ads' : 'social ads')) + '</h2>' +
      '<p class="crm-s">Write them here, or tell Claude what they’re for and it drafts them for you in this format. Either way you end up with one link to send the client: the copy on one tab, and how ' + (kind === 'post' ? 'the posts' : 'the ads') + ' will look on the other.</p>' +
      '<label class="crm-l">Client</label><select class="crm-in" data-c>' + cl.map(c => '<option value="' + esc(c.id) + '"' + (c.id === preset.clientId ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>' +
      '<label class="crm-l">What is it? <small>the title the client sees</small></label><input class="crm-in" data-t placeholder="' + (kind === 'post' ? 'December posts' : 'HyperSight thermal cameras') + '">' + netPick +
      '<label class="crm-l">Brief for Claude <small>optional · offer, audience, budget, dates, landing page, tone</small></label><textarea class="crm-in" rows="4" data-b placeholder="e.g. 4 ads for fire departments in AB, BC and SK, Dec 1 to Apr 30, $250 in December then $500/month, send people to the HyperSight page"></textarea>' +
      '<label class="crm-ck"><input type="checkbox" data-lk> When Claude is done, it also makes the client link</label>' +
      '<div class="crm-f"><button type="button" class="crm-btn" data-mclose>Cancel</button><button type="button" class="crm-btn" data-claude>' + spark + 'Ask Claude to draft it</button><button type="button" class="crm-btn go" data-here>Write it here</button></div>', 'wide');
    const get = () => {
      const c = clientById(m.el.querySelector('[data-c]').value), t = m.el.querySelector('[data-t]').value.trim();
      const nets = kind === 'post' ? Array.from(m.el.querySelectorAll('.crm-nets input:checked')).map(i => i.value) : null;
      const net = kind === 'social_ad' ? m.el.querySelector('[data-net]').value : null;
      const d = blankDoc(kind, c, t, nets || net);
      d.brief = m.el.querySelector('[data-b]').value.trim();
      return d;
    };
    m.el.querySelector('[data-here]').addEventListener('click', async () => { const d = get(); try{ await Store.save(d); }catch(e){ toast(e.message, 'del'); return; } m.close(); Studio.open(d.id, 'brief'); });
    m.el.querySelector('[data-claude]').addEventListener('click', async () => {
      const d = get(); if (!d.brief){ m.el.querySelector('[data-b]').focus(); toast('Tell Claude what the ' + K.items.toLowerCase() + ' are for', 'del'); return; }
      try{ await Store.save(d); }catch(e){ toast(e.message, 'del'); return; }
      const lk = m.el.querySelector('[data-lk]').checked;
      m.close(); Studio.open(d.id, 'items'); askClaude(d, d.brief, lk);
    });
    setTimeout(() => m.el.querySelector('[data-t]').focus(), 40);
  }
};

/* ---------- Ask Claude: the brief, the client, the format, and how to save it ---------- */
function clientFacts(c){
  if (!c) return [];
  const out = ['Client: ' + c.name + (c.website ? ' · website ' + c.website : '')];
  const so = c.social || {}, nets = ['facebook', 'instagram', 'youtube', 'linkedin', 'x', 'tiktok'].filter(k => so[k]);
  if (nets.length) out.push('Their pages: ' + nets.map(k => k + ' ' + so[k]).join(', '));
  const sa = c.socialAds || {}; const ads = Object.keys(sa).filter(k => sa[k] && sa[k].on);
  if (ads.length) out.push('Their ad accounts: ' + ads.map(k => k + (sa[k].account ? ' ' + sa[k].account : '')).join(', '));
  if (c.adsCustomerId) out.push('Google Ads customer ID: ' + c.adsCustomerId);
  if (so.note) out.push('Notes: ' + so.note);
  return out;
}
function schema(kind){
  if (kind === 'google') return '{title, goal, meta: {contact, objective, duration, budget, date, preparedBy}, brand: {name, domain}, items: [{name (the ad group / theme), destination (final URL), path1, path2 (≤15 chars each), headlines: [10–15, each ≤30 characters], descriptions: [4, each ≤90 characters], sitelinks: ["text | url", …4], callouts: [≤25 characters, 4], note}], targeting: {sets: [{name (campaign), pct (share of budget), desc, money: ["December: $…", "Jan–Apr / month: $…"]}], boxes: [{l: "Bidding", t}, {l: "Duration", t}, {l: "Budget", t}], geo: [], demo: [], detailed: [keyword themes]}, timeline: [{when, what}], needed: {title, due, items: [{t, d}]}}';
  if (kind === 'post') return '{title, goal, meta: {contact, objective, duration (posting window), date, preparedBy}, brand: {name, handle, domain}, items: [{name (the post’s idea), networks: ["facebook"|"instagram"|"youtube"|"linkedin"|"x"], when (planned date and time), primary (the caption), hashtags, destination (link, if any), visual (what the photo or video should show, for the designer), note}], timeline: [{when, what}], needed: {title, due, items: [{t, d}]}}';
  return '{title, goal, meta: {contact, objective, duration, budget, date, preparedBy}, brand: {name, with (e.g. "with HyperSight"), domain}, items: [{name (the audience or angle), network: "meta"|"youtube"|"linkedin"|"x", objective, format: "Static"|"Video"|"Carousel", cta (e.g. "Learn More"), imageHeadline (the words on the creative, ≤8 words), visual (what the image or video shows, for the designer), primary (primary text; Meta shows ~125 characters before "See more"), headlines: [5–10, ≤40 characters on Meta, ≤70 on LinkedIn, ≤30 on YouTube], descriptions: [2–4, ≤30 characters on Meta], destination (URL), note}], targeting: {sets: [{name (ad set), pct, desc, money: []}], boxes: [{l: "Optimization", t}, {l: "Duration", t}, {l: "Budget", t}], geo: [], demo: [], detailed: []}, timeline: [{when, what}], needed: {title, due, items: [{t, d}]}}';
}
function claudePrompt(doc, ask, link){
  const c = clientById(doc.clientId), K = KIND[doc.kind] || KIND.social_ad, has = (doc.items || []).some(i => i.primary || (i.headlines || []).length);
  return [
    'I’m on the EDGE Marketing team. Please ' + (has ? 'work on' : 'draft') + ' ' + K.l.toLowerCase() + ' for ' + (doc.clientName || 'a client') + ' in our tool, in my Chrome.',
    '',
    'What I want: ' + (ask || doc.brief || '(see the plan in the tool)'),
    '',
    clientFacts(c).join('\n'),
    '',
    'How:',
    '1. Read the client’s website' + (c && c.social && Object.keys(c.social).length ? ' and their social pages' : '') + ' in Chrome first, slowly, so every fact is right. Don’t invent prices, offers, results or claims; anything to confirm goes in that item’s "note".',
    '2. Follow EDGE’s ad-copy format (like the Electrogas HyperSight page): a short goal, the project strip (client contact, objective, duration, budget, date, prepared by), ' + (doc.kind === 'post' ? 'each post with its caption, hashtags, planned date and the visual to make, then the posting schedule' : 'each ad with its angle, the words on the creative, the visual to make, primary text, headlines and descriptions within the character limits, CTA and destination, then targeting and budget split by ad set, the timeline') + ', and what’s needed from the client by when.',
    '3. Open the tool tab (' + TOOL() + ', I’m signed in) and save it there, in the browser console of that tab or with your JavaScript tool:',
    '   await EDGE_creative.fill("' + doc.id + '", ' + schema(doc.kind) + ')',
    '   Send only the parts you write; anything you leave out stays as it is. "items" replaces the list of ' + K.items.toLowerCase() + '. Images can’t be sent: describe each one in "visual" and the team drops the real images in.',
    '4. Then run EDGE_creative.open("' + doc.id + '") so the plan is on screen for me to review.' + (link ? ' Then make the client link with await EDGE_creative.publish("' + doc.id + '") and give me the link it returns.' : ''),
    '',
    'Don’t create, publish or change anything in Google Ads, Meta, LinkedIn, X or YouTube, or on the client’s pages: this is a plan for the client to approve.'
  ].join('\n');
}
async function askClaude(doc, ask, link){
  const p = claudePrompt(doc, ask, link);
  let copied = false; try{ await navigator.clipboard.writeText(p); copied = true; }catch(e){}
  const url = 'https://claude.ai/new?q=' + encodeURIComponent(p);
  window.open(url.length < 7500 ? url : 'https://claude.ai/new', '_blank', 'noopener');
  toast(url.length < 7500 ? 'Claude opened with the brief' + (copied ? ' (also copied)' : '') : 'Brief copied: paste it into the new Claude chat', 'ok');
  return p;
}

/* ---------- the studio ---------- */
const spark = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 2l1.9 6.1L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9z"/></svg>';
const get = (o, path) => path.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
const set = (o, path, v) => { const ks = path.split('.'); let x = o; ks.slice(0, -1).forEach((k, i) => { if (x[k] == null || typeof x[k] !== 'object') x[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; x = x[k]; }); x[ks[ks.length - 1]] = v; };
const Studio = {
  doc: null, tab: 'items', dirty: false, timer: 0, el: null,
  open(id, tab){
    const d = Store.docs[id]; if (!d){ toast('That plan isn’t loaded yet', 'del'); return; }
    this.doc = JSON.parse(JSON.stringify(d)); this.tab = tab || 'items'; this.dirty = false;
    if (!this.el){
      this.el = document.createElement('div'); this.el.id = 'crStudio'; this.el.className = 'crs';
      document.body.appendChild(this.el);
      this.wire();
    }
    document.body.classList.add('crs-open');
    this.el.hidden = false;
    this.paint();
  },
  close(){ if (this.dirty) this.flush(); if (this.el) this.el.hidden = true; document.body.classList.remove('crs-open'); this.doc = null; paintAll(); },
  o(edit){ return {img: id => Store.img(id), edit: !!edit, logo: 'edge-logo.png'}; },
  K(){ return KIND[this.doc.kind] || KIND.social_ad; },
  /* every change: saved a moment later, previews redrawn now */
  touch(){
    this.dirty = true; this.saveState('Saving…');
    clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 700);
  },
  async flush(){
    clearTimeout(this.timer); if (!this.doc || !this.dirty) return;
    const d = this.doc; this.dirty = false;
    /* stamp the open copy first: the cloud echoes the save straight back, and an older stamp would redraw the studio mid-typing */
    d.updatedAt = Date.now(); d.updatedBy = meName();
    const c = JSON.parse(JSON.stringify(d)); c._keepT = true;
    try{ await Store.save(c); this.saveState('Saved'); }catch(e){ this.dirty = true; this.saveState('Not saved: ' + e.message, true); }
    this.paintBar();
  },
  saveState(t, bad){ const s = this.el && this.el.querySelector('[data-save]'); if (s){ s.innerHTML = '<i></i>' + esc(t); s.classList.toggle('bad', !!bad); s.classList.toggle('busy', /…$/.test(t)); } },
  paint(){
    if (!this.doc || !this.el) return;
    const d = this.doc, K = this.K();
    const tabs = [['brief', 'Brief'], ['items', K.items + ' (' + (d.items || []).length + ')']].concat(d.kind === 'post' ? [] : [['targeting', d.kind === 'google' ? 'Campaigns & budget' : 'Targeting & budget']]).concat([['plan', d.kind === 'post' ? 'Schedule & needs' : 'Timeline & needs'], ['link', 'Client link']]);
    this.el.innerHTML = '<div class="crs-bar"><button type="button" class="crs-b" data-crclose>← Back</button><div class="crs-ttl" data-ttl></div><span class="crs-save' + (this.dirty ? ' busy' : '') + '" data-save><i></i>' + (this.dirty ? 'Saving…' : 'Saved') + '</span><span class="crs-sp"></span>' +
      '<button type="button" class="crs-b" data-crask>' + spark + 'Ask Claude</button><button type="button" class="crs-b" data-crpreview>See what the client sees</button><button type="button" class="crs-b go" data-crtab="link">Share with client</button></div>' +
      '<div class="crs-tabs">' + tabs.map(t => '<button type="button" data-crtab="' + t[0] + '" class="' + (t[0] === this.tab ? 'on' : '') + '">' + esc(t[1]) + '</button>').join('') + '</div>' +
      '<div class="crs-body crs-fade" data-body>' + this['tab_' + this.tab]() + '</div>';
    this.paintBar(); this.afterPaint();
  },
  paintBar(){
    const t = this.el && this.el.querySelector('[data-ttl]'); if (!t || !this.doc) return;
    const ls = linkState(this.doc), changed = ls.k === 'live' && this.doc.share.publishedSig !== sigOf(this.doc);
    t.innerHTML = '<small>' + esc(V().kicker(this.doc)) + '</small><b>' + esc(this.doc.title || 'Untitled') + '</b><span class="crl-st ' + ls.k + (changed ? ' stale' : '') + '">' + esc(changed ? 'Changed since the client link was updated' : ls.l) + '</span>';
  },
  afterPaint(){
    this.el.querySelectorAll('[data-cnt]').forEach(n => this.count(n));
  },
  /* fields */
  f(label, path, o){
    o = o || {}; const v = get(this.doc, path), id = 'f' + path.replace(/\W/g, '_');
    const val = Array.isArray(v) ? v.join(o.csv ? ', ' : '\n') : (v == null ? '' : v);
    const hint = o.hint ? ' <small>' + esc(o.hint) + '</small>' : '';
    let inp;
    if (o.select) inp = '<select class="crs-in" id="' + id + '" data-f="' + esc(path) + '">' + o.select.map(x => { const [k, l] = Array.isArray(x) ? x : [x, x]; return '<option value="' + esc(k) + '"' + (String(val) === String(k) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + (o.select.some(x => (Array.isArray(x) ? x[0] : x) === val) || !val ? '' : '<option selected>' + esc(val) + '</option>') + '</select>';
    else if (o.rows) inp = '<textarea class="crs-in" id="' + id + '" rows="' + o.rows + '" data-f="' + esc(path) + '"' + (o.list ? ' data-list="1"' : '') + (o.csv ? ' data-csv="1"' : '') + (o.lim ? ' data-lim="' + o.lim + '"' : '') + ' placeholder="' + esc(o.ph || '') + '">' + esc(val) + '</textarea>';
    else inp = '<input class="crs-in" id="' + id + '" data-f="' + esc(path) + '"' + (o.csv ? ' data-csv="1"' : '') + (o.num ? ' type="number" min="0" max="100"' : '') + (o.lim ? ' data-lim="' + o.lim + '"' : '') + ' placeholder="' + esc(o.ph || '') + '" value="' + esc(val) + '">';
    return '<div class="crs-fld' + (o.wide ? ' wide' : '') + '"><label for="' + id + '">' + esc(label) + hint + '</label>' + inp + (o.lim || o.list ? '<div class="crs-cnt" data-cnt="' + esc(path) + '"></div>' : '') + '</div>';
  },
  count(n){
    const i = this.el.querySelector('[data-f="' + n.dataset.cnt + '"]'); if (!i) return;
    const lim = Number(i.dataset.lim) || 0;
    if (i.dataset.list) n.innerHTML = lines(i.value).map((x, k) => '<span class="' + (lim && x.length > lim ? 'over' : '') + '" title="' + esc(x) + '">' + (k + 1) + ': ' + x.length + (lim ? '/' + lim : '') + '</span>').join('') || '<span class="none">One per line</span>';
    else n.innerHTML = '<span class="' + (lim && i.value.length > lim ? 'over' : '') + '">' + i.value.length + (lim ? ' / ' + lim + (i.value.length > lim ? ' · the rest shows after “See more”' : '') : '') + '</span>';
  },
  tab_brief(){
    const d = this.doc, cl = clients();
    return '<div class="crs-grid">' +
      '<section class="crs-card"><h3>The plan</h3><div class="crs-flds">' +
        '<div class="crs-fld"><label>Client</label><select class="crs-in" data-client>' + cl.map(c => '<option value="' + esc(c.id) + '"' + (c.id === d.clientId ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></div>' +
        this.f('Title', 'title', {ph: 'HyperSight thermal cameras'}) +
        this.f('Goal', 'goal', {rows: 3, wide: true, ph: 'What these ' + this.K().items.toLowerCase() + ' should do, for whom, and where they send people.'}) +
        this.f('Client contact', 'meta.contact', {ph: 'Jillian — Electrogas'}) + this.f('Objective', 'meta.objective', {select: OBJECTIVES}) +
        this.f(d.kind === 'post' ? 'Posting window' : 'Duration', 'meta.duration', {ph: 'Dec 1, 2026 – Apr 30, 2027'}) + (d.kind === 'post' ? '' : this.f('Budget', 'meta.budget', {ph: '$2,250 total ($250 Dec, $500/mo Jan–Apr)'})) +
        this.f('Date', 'meta.date') + this.f('Prepared by', 'meta.preparedBy') +
        this.f('Strategy doc', 'docUrl', {ph: 'https://docs.google.com/…', hint: 'optional link, shown to the client', wide: true}) +
      '</div></section>' +
      '<section class="crs-card"><h3>How the page shows in the previews</h3><div class="crs-avrow"><button type="button" class="crs-av" data-cravatar title="The page’s profile picture: click, drop or paste">' + (Store.img(d.brand.avatar) ? '<img alt="" src="' + esc(Store.img(d.brand.avatar)) + '">' : '<span>Logo</span>') + '</button><small>Profile picture: click, drop or paste an image. The client’s logo works well.' + (d.brand.avatar ? ' <button type="button" class="crs-link" data-avrm>Remove</button>' : '') + '</small></div><div class="crs-flds">' +
        this.f('Page name', 'brand.name', {ph: 'Electrogas'}) + (d.kind === 'social_ad' ? this.f('With (optional)', 'brand.with', {ph: 'with HyperSight'}) : '') +
        this.f('Handle', 'brand.handle', {ph: '@electrogas', hint: 'Instagram and X'}) + this.f('Website', 'brand.domain', {ph: 'electrogasmonitors.com'}) +
      '</div></section>' +
      '<section class="crs-card wide"><h3>Notes for the team <small>never shown to the client</small></h3>' + this.f('Brief', 'brief', {rows: 4, wide: true, ph: 'The brief, links, anything Claude or the team should know.'}) + '</section></div>';
  },
  itemForm(it, i){
    const d = this.doc, p = 'items.' + i + '.', net = d.kind === 'google' ? 'google' : d.kind === 'post' ? 'post' : (it.network || 'meta');
    const L = V().LIMITS[net] || {};
    let f = this.f('Name', p + 'name', {ph: d.kind === 'post' ? 'Behind the scenes: install day' : d.kind === 'google' ? 'Thermal cameras for fire trucks' : 'Municipal fire departments', hint: d.kind === 'google' ? 'the ad group or theme' : 'the audience or angle'});
    if (d.kind === 'google'){
      f += this.f('Final URL', p + 'destination', {ph: 'https://…', wide: true}) + this.f('Path 1', p + 'path1', {lim: 15}) + this.f('Path 2', p + 'path2', {lim: 15}) +
        this.f('Headlines', p + 'headlines', {rows: 6, list: 1, lim: L.headlines, wide: true, hint: 'one per line · up to 15, ' + L.headlines + ' characters each'}) +
        this.f('Descriptions', p + 'descriptions', {rows: 4, list: 1, lim: L.descriptions, wide: true, hint: 'one per line · up to 4, ' + L.descriptions + ' characters each'}) +
        this.f('Sitelinks', p + 'sitelinks', {rows: 3, list: 1, wide: true, hint: 'one per line: text | url'}) + this.f('Callouts', p + 'callouts', {rows: 2, list: 1, lim: 25, wide: true});
    } else if (d.kind === 'post'){
      f += '<div class="crs-fld wide"><label>Networks</label><div class="crs-nets">' + POST_NETS.map(n => '<label><input type="checkbox" data-pnet="' + i + '" value="' + n + '"' + ((it.networks || []).indexOf(n) > -1 ? ' checked' : '') + '> ' + esc(V().NETS[n].l) + '</label>').join('') + '</div></div>' +
        this.f('Planned for', p + 'when', {ph: 'Tue Dec 9, 10:00'}) + this.f('Link', p + 'destination', {ph: 'https://… (optional)'}) +
        this.f('Caption', p + 'primary', {rows: 6, lim: Math.min.apply(null, (it.networks || ['facebook']).map(n => V().LIMITS.post[n] || 5000)), wide: true}) +
        this.f('Hashtags', p + 'hashtags', {ph: '#firefighting #thermalimaging', wide: true}) +
        this.f('Visual', p + 'visual', {rows: 2, wide: true, ph: 'What the photo or video shows (for the designer, until the real image is in)'});
    } else {
      f += this.f('Network', p + 'network', {select: AD_NETS.map(n => [n, V().NETS[n].l])}) + this.f('Objective', p + 'objective', {select: OBJECTIVES}) +
        this.f('Format', p + 'format', {select: ['Static', 'Video', 'Carousel']}) + this.f('Call to action', p + 'cta', {select: CTAS}) +
        this.f('Words on the creative', p + 'imageHeadline', {ph: 'See your crew through the smoke.', wide: true}) +
        this.f('Visual', p + 'visual', {rows: 2, wide: true, ph: 'What the image or video shows (for the designer, until the real creative is in)'}) +
        this.f('Primary text', p + 'primary', {rows: 5, lim: L.primary || 0, wide: true}) +
        this.f('Headlines', p + 'headlines', {rows: 5, list: 1, lim: L.headlines, wide: true, hint: 'one per line'}) +
        (L.descriptions ? this.f('Descriptions', p + 'descriptions', {rows: 3, list: 1, lim: L.descriptions, wide: true, hint: 'one per line'}) : '') +
        this.f('Destination', p + 'destination', {ph: 'https://…', wide: true});
    }
    f += this.f('Note for the client', p + 'note', {rows: 2, wide: true, ph: 'e.g. Goes live March 1 using the best-performing concept.'});
    return f;
  },
  thumbs(it, i){
    const imgs = it.images || [];
    return '<div class="crs-thumbs">' + imgs.map((id, k) => '<div class="crs-th"><img alt="" src="' + esc(Store.img(id)) + '"><div><button type="button" title="Earlier" data-imgmv="' + i + '|' + k + '|-1"' + (k ? '' : ' disabled') + '>‹</button><button type="button" title="Later" data-imgmv="' + i + '|' + k + '|1"' + (k < imgs.length - 1 ? '' : ' disabled') + '>›</button><button type="button" title="Remove" data-imgrm="' + i + '|' + k + '">×</button></div></div>').join('') +
      (imgs.length < 10 ? '<button type="button" class="crs-thadd" data-imgadd="' + i + '">+ ' + (imgs.length ? 'Another image' : 'Add image') + '</button>' : '') + '</div>';
  },
  preview(it){ const d = this.doc, pl = V().placements(d, it)[0]; return V().preview(d, it, this.o(true), pl[0]); },
  tab_items(){
    const d = this.doc, K = this.K();
    return (d.items || []).map((it, i) => '<article class="crs-item" data-item="' + i + '"><div class="crs-ihead"><span class="crv-num">' + K.item + ' ' + (i + 1) + '</span><b>' + esc(it.name || 'Untitled') + '</b><span class="crs-sp"></span>' +
      '<button type="button" class="crs-ib" data-mv="' + i + '|-1"' + (i ? '' : ' disabled') + ' title="Move up">↑</button><button type="button" class="crs-ib" data-mv="' + i + '|1"' + (i < d.items.length - 1 ? '' : ' disabled') + ' title="Move down">↓</button>' +
      '<button type="button" class="crs-ib" data-dup="' + i + '" title="Duplicate">Duplicate</button><button type="button" class="crs-ib del" data-del="' + i + '" title="Delete">Delete</button></div>' +
      '<div class="crs-ibody"><div class="crs-pvcol"><div class="crv crs-pv" data-pv="' + i + '">' + this.preview(it) + '</div>' + (d.kind === 'google' ? '' : this.thumbs(it, i)) + '</div><div class="crs-flds">' + this.itemForm(it, i) + '</div></div></article>').join('') +
      '<button type="button" class="crs-add" data-additem>+ Add ' + (K.item === 'Post' ? 'a post' : 'an ad') + '</button>';
  },
  tab_targeting(){
    const d = this.doc, t = d.targeting || (d.targeting = {}), sets = t.sets || (t.sets = []), boxes = t.boxes || (t.boxes = []);
    const G = d.kind === 'google';
    return '<div class="crs-grid"><section class="crs-card wide"><h3>' + (G ? 'Campaigns' : 'Ad sets') + '</h3>' + sets.map((s, i) => '<div class="crs-row"><div class="crs-flds">' +
        this.f(G ? 'Campaign' : 'Ad set', 'targeting.sets.' + i + '.name') + this.f('Share of budget (%)', 'targeting.sets.' + i + '.pct', {num: 1}) +
        this.f('Who / what', 'targeting.sets.' + i + '.desc', {rows: 2, wide: true}) + this.f('Money', 'targeting.sets.' + i + '.money', {rows: 2, list: 1, wide: true, hint: 'one per line, e.g. December: $187.50'}) +
        '</div><button type="button" class="crs-ib del" data-rm="targeting.sets|' + i + '">Remove</button></div>').join('') +
      '<button type="button" class="crs-add sm" data-addrow="targeting.sets">+ ' + (G ? 'Campaign' : 'Ad set') + '</button></section>' +
      '<section class="crs-card wide"><h3>At a glance</h3>' + boxes.map((b, i) => '<div class="crs-row"><div class="crs-flds">' + this.f('Label', 'targeting.boxes.' + i + '.l') + this.f('Text', 'targeting.boxes.' + i + '.t', {rows: 2, wide: true}) + '</div><button type="button" class="crs-ib del" data-rm="targeting.boxes|' + i + '">Remove</button></div>').join('') +
      '<button type="button" class="crs-add sm" data-addrow="targeting.boxes">+ Box</button></section>' +
      '<section class="crs-card wide"><h3>Audience</h3><div class="crs-flds">' + this.f('Geography', 'targeting.geo', {csv: 1, wide: true, hint: 'comma separated', ph: 'Alberta, British Columbia, Saskatchewan'}) +
        this.f('Demographics', 'targeting.demo', {csv: 1, wide: true, hint: 'comma separated', ph: 'Age 25–65+, All genders, English'}) +
        this.f(G ? 'Keyword themes' : 'Detailed targeting', 'targeting.detailed', {csv: 1, rows: 3, wide: true, hint: 'comma separated'}) + '</div></section></div>';
  },
  tab_plan(){
    const d = this.doc, tl = d.timeline || (d.timeline = []), n = d.needed || (d.needed = {items: []}); n.items = n.items || [];
    return '<div class="crs-grid"><section class="crs-card wide"><h3>' + (d.kind === 'post' ? 'Posting schedule' : 'Timeline and optimization') + '</h3>' + tl.map((r, i) => '<div class="crs-row"><div class="crs-flds">' + this.f('When', 'timeline.' + i + '.when', {ph: 'Dec 1'}) + this.f('What happens', 'timeline.' + i + '.what', {wide: true}) + '</div><button type="button" class="crs-ib del" data-rm="timeline|' + i + '">Remove</button></div>').join('') +
      '<button type="button" class="crs-add sm" data-addrow="timeline">+ Step</button></section>' +
      '<section class="crs-card wide"><h3>Needed from the client</h3><div class="crs-flds">' + this.f('Heading', 'needed.title') + this.f('Due', 'needed.due', {ph: 'By November 28'}) + '</div>' +
      n.items.map((r, i) => '<div class="crs-row"><div class="crs-flds">' + this.f('What', 'needed.items.' + i + '.t') + this.f('Details', 'needed.items.' + i + '.d', {wide: true}) + '</div><button type="button" class="crs-ib del" data-rm="needed.items|' + i + '">Remove</button></div>').join('') +
      '<button type="button" class="crs-add sm" data-addrow="needed.items">+ Item</button></section></div>';
  },
  tab_link(){
    const d = this.doc, sh = d.share || {}, ls = linkState(d), adm = isAdmin(), A = admins();
    const url = sh.token ? linkUrl(sh.token) : '', changed = ls.k === 'live' && sh.publishedSig !== sigOf(d);
    const exp = sh.expiresAt ? new Date(sh.expiresAt).toISOString().slice(0, 10) : '';
    const lock = adm ? '' : ' disabled title="Only link admins can do this"';
    return '<div class="crs-grid"><section class="crs-card wide crs-linkcard"><h3>Client link</h3>' +
      '<p class="crs-p">The client opens one page with two tabs: <b>Content</b> (the copy to read and approve) and <b>' + (d.kind === 'post' ? 'Posts' : 'Ads') + ' preview</b> (each one as it will look once it’s live). No sign-in needed; nobody can find it without the link.</p>' +
      (ls.k === 'none' ? '<div class="crs-linkrow"><label class="crs-fld"><span>Expires</span><select class="crs-in" data-expsel><option value="0">Never</option><option value="7">In 7 days</option><option value="14">In 14 days</option><option value="30" selected>In 30 days</option><option value="90">In 90 days</option></select></label><button type="button" class="crs-b go" data-lk="make">Make the client link</button></div>'
        : '<div class="crs-url ' + ls.k + '"><span class="crl-st ' + ls.k + '">' + esc(ls.l) + '</span><input class="crs-in" readonly value="' + esc(url) + '" data-urlbox><button type="button" class="crs-b" data-lk="copy"' + (ls.k === 'live' ? '' : ' disabled') + '>Copy</button><a class="crs-b" href="' + esc(url) + '" target="_blank" rel="noopener"' + (ls.k === 'live' ? '' : ' aria-disabled="true" tabindex="-1" style="pointer-events:none;opacity:.5"') + '>Open</a></div>' +
          (sh.publishedAt ? '<p class="crs-p sm">Last updated ' + esc(fmtDay(sh.publishedAt)) + (sh.by ? ' by ' + esc(sh.by) : '') + '.' + (changed ? ' <b class="crs-warn">You’ve changed the plan since then: the client still sees the older version.</b>' : '') + '</p>' : '') +
          '<div class="crs-acts">' + (ls.k === 'live' ? '<button type="button" class="crs-b go" data-lk="update"' + (changed ? '' : ' disabled') + '>Update the link with my changes</button>' : '') +
          (ls.k === 'off' ? '<button type="button" class="crs-b go" data-lk="restore"' + lock + '>Turn the link back on</button>' : '') +
          (ls.k === 'expired' ? '<button type="button" class="crs-b go" data-lk="extend"' + lock + '>Open it for 30 more days</button>' : '') + '</div>' +
          '<div class="crs-admin"><h4>Admin</h4><div class="crs-acts">' +
            '<label class="crs-fld inline"><span>Expires</span><input type="date" class="crs-in" data-expdate value="' + esc(exp) + '"' + lock + '></label><button type="button" class="crs-b" data-lk="setexp"' + lock + '>Set expiry</button>' + (sh.expiresAt ? '<button type="button" class="crs-b" data-lk="noexp"' + lock + '>Never expire</button>' : '') +
            '<button type="button" class="crs-b" data-lk="regen"' + lock + ' title="Makes a new address; the old link stops working">Make a new link</button>' +
            (ls.k !== 'off' ? '<button type="button" class="crs-b del" data-lk="revoke"' + lock + '>Turn the link off</button>' : '') + '</div>' +
            ((sh.history || []).length ? '<p class="crs-p sm">Older links (no longer working): ' + sh.history.slice(-5).reverse().map(h => esc(fmtDay(h.until)) + ' (' + esc(h.why || 'replaced') + ')').join(', ') + '</p>' : '') +
          '</div>') +
      '</section><section class="crs-card wide"><h3>Link admins</h3><p class="crs-p">' + (A.length ? 'Only these people can make a new link, change when one expires, or turn one off: <b>' + A.map(esc).join(', ') + '</b>.' : 'Everyone on the team can manage client links right now. Add the people who should be the only ones able to make new links, change expiry dates and turn links off.') + '</p>' +
      (adm ? '<div class="crs-linkrow"><input class="crs-in" data-admins placeholder="emails, comma separated" value="' + esc(A.join(', ')) + '"><button type="button" class="crs-b" data-lk="admins">Save admins</button></div>' + (A.length && A.indexOf(meEmail().toLowerCase()) < 0 ? '' : '') : '<p class="crs-p sm">You’re not a link admin, so those buttons are off for you.</p>') +
      '</section><section class="crs-card wide danger"><h3>Delete this plan</h3><p class="crs-p sm">Deletes the plan and turns its client link off. This can’t be undone.</p><button type="button" class="crs-b del" data-lk="delete">Delete plan</button></section></div>';
  },
  refreshImages(){
    if (!this.doc || !this.el || this.el.hidden) return;
    if (this.tab === 'items') (this.doc.items || []).forEach((it, i) => this.redrawItem(i));
    if (this.tab === 'brief'){ const a = this.el.querySelector('[data-cravatar]'); const u = Store.img(this.doc.brand.avatar); if (a && u) a.innerHTML = '<img alt="" src="' + esc(u) + '">'; }
  },
  redrawItem(i){
    const it = this.doc.items[i], box = this.el.querySelector('[data-pv="' + i + '"]'); if (!it || !box) return;
    box.innerHTML = this.preview(it);
    const th = box.parentNode.querySelector('.crs-thumbs'); if (th) th.outerHTML = this.thumbs(it, i);
    const h = this.el.querySelector('[data-item="' + i + '"] .crs-ihead b'); if (h) h.textContent = it.name || 'Untitled';
  },
  async addImage(i, file, replace){
    if (!file) return;
    const it = this.doc.items[i]; if (!it) return;
    const box = this.el.querySelector('[data-pv="' + i + '"] .crv-img'); if (box) box.classList.add('busy');
    try{
      const r = await shrink(file, 1600), id = await Store.putImg(r.data, r.w, r.h);
      it.images = it.images || [];
      if (replace && it.images.length) it.images[0] = id; else it.images.push(id);
      this.touch(); this.redrawItem(i); toast('Image added', 'ok');
    }catch(e){ toast(e.message, 'del'); if (box) box.classList.remove('busy'); }
  },
  async setAvatar(file){
    if (!file) return;
    try{ const r = await shrink(file, 400), id = await Store.putImg(r.data, r.w, r.h); this.doc.brand.avatar = id; this.touch(); this.paint(); }catch(e){ toast(e.message, 'del'); }
  },
  wire(){
    const el = this.el;
    el.addEventListener('input', e => {
      const t = e.target, path = t.dataset && t.dataset.f; if (!path || !this.doc) return;
      let v = t.value;
      if (t.dataset.list) v = lines(v); else if (t.dataset.csv) v = csv(v); else if (t.type === 'number') v = Number(v) || 0;
      set(this.doc, path, v);
      const cn = el.querySelector('[data-cnt="' + path + '"]'); if (cn) this.count(cn);
      const m = /^items\.(\d+)\./.exec(path); if (m) this.redrawItem(Number(m[1]));
      if (path === 'title') this.paintBar();
      this.touch();
    });
    el.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.client !== undefined){ const c = clientById(t.value); this.doc.clientId = c ? c.id : ''; this.doc.clientName = c ? c.name : ''; this.touch(); this.paintBar(); return; }
      if (t.dataset.pnet !== undefined){ const i = Number(t.dataset.pnet); this.doc.items[i].networks = Array.from(el.querySelectorAll('[data-pnet="' + i + '"]:checked')).map(x => x.value); this.touch(); this.redrawItem(i); return; }
      if (t.matches('select[data-f]')){ const m = /^items\.(\d+)\.network$/.exec(t.dataset.f); if (m){ this.paint(); } }
    });
    el.addEventListener('click', async e => {
      const b = e.target.closest('button, [data-crslot], a'); if (!b || !this.doc) return;
      const d = this.doc;
      if (b.dataset.crclose !== undefined) return this.close();
      if (b.dataset.crtab){ await this.flush(); this.tab = b.dataset.crtab; this.paint(); this.el.scrollTop = 0; return; }
      if (b.dataset.crpreview !== undefined){ await this.flush(); return Preview.open(this.doc); }
      if (b.dataset.crask !== undefined) return this.askBox();
      if (b.dataset.crslot !== undefined){ const i = Number(b.closest('[data-pv]').dataset.pv); const f = await pickFile(); return this.addImage(i, f, true); }
      if (b.dataset.cravatar !== undefined){ const f = await pickFile(); return this.setAvatar(f); }
      if (b.dataset.avrm !== undefined){ d.brand.avatar = ''; this.touch(); return this.paint(); }
      if (b.dataset.imgadd){ const f = await pickFile(); return this.addImage(Number(b.dataset.imgadd), f, false); }
      if (b.dataset.imgrm){ const [i, k] = b.dataset.imgrm.split('|').map(Number); const th = b.closest('.crs-th'); const go = () => { d.items[i].images.splice(k, 1); this.touch(); this.redrawItem(i); toast('Image removed', 'del'); };
        if (th && !RMO()){ th.classList.add('crs-pop'); setTimeout(go, 220); } else go(); return; }
      if (b.dataset.imgmv){ const [i, k, dir] = b.dataset.imgmv.split('|').map(Number); const a = d.items[i].images, j = k + dir; if (j < 0 || j >= a.length) return; [a[k], a[j]] = [a[j], a[k]]; this.touch(); return this.redrawItem(i); }
      if (b.dataset.additem !== undefined){ const last = d.items[d.items.length - 1]; d.items.push(blankItem(d.kind, last ? (d.kind === 'post' ? last.networks : last.network) : null)); this.touch(); this.paint(); setTimeout(() => { const n = el.querySelector('[data-item="' + (d.items.length - 1) + '"]'); if (n){ n.classList.add('crs-new'); n.scrollIntoView({behavior: RMO() ? 'auto' : 'smooth', block: 'start'}); const f = n.querySelector('[data-f]'); if (f) setTimeout(() => f.focus({preventScroll: true}), 400); } }, 30); return; }
      if (b.dataset.dup){ const i = Number(b.dataset.dup), c = JSON.parse(JSON.stringify(d.items[i])); c.id = 'a' + newId(); c.name = (c.name || '') + ' (copy)'; d.items.splice(i + 1, 0, c); this.touch(); this.paint(); const n = el.querySelector('[data-item="' + (i + 1) + '"]'); if (n) n.classList.add('crs-new'); toast('Duplicated', 'ok'); return; }
      if (b.dataset.del){
        const i = Number(b.dataset.del), nm = d.items[i].name || (this.K().item + ' ' + (i + 1));
        if (!(await confirmBox(b, '“' + nm + '” and its copy and images will be removed from this plan.', {title: 'Delete ' + nm + '?'}))) return;
        const card = el.querySelector('[data-item="' + i + '"]');
        const go = () => { d.items.splice(i, 1); if (!d.items.length) d.items.push(blankItem(d.kind)); this.touch(); this.paint(); toast(nm + ' deleted', 'del'); };
        if (card && !RMO()){ card.style.height = card.offsetHeight + 'px'; card.classList.add('crs-out'); requestAnimationFrame(() => { card.style.height = '0px'; }); setTimeout(go, 380); } else go();
        return;
      }
      if (b.dataset.mv){ const [i, dir] = b.dataset.mv.split('|').map(Number), j = i + dir; if (j < 0 || j >= d.items.length) return; [d.items[i], d.items[j]] = [d.items[j], d.items[i]]; this.touch(); this.paint(); const n = el.querySelector('[data-item="' + j + '"]'); if (n){ n.classList.add(dir < 0 ? 'crs-up' : 'crs-down'); n.scrollIntoView({behavior: RMO() ? 'auto' : 'smooth', block: 'nearest'}); } return; }
      if (b.dataset.addrow){ const p = b.dataset.addrow, a = get(d, p) || []; a.push(p === 'targeting.sets' ? {name: '', pct: 0, desc: '', money: []} : p === 'targeting.boxes' ? {l: '', t: ''} : p === 'timeline' ? {when: '', what: ''} : {t: '', d: ''}); set(d, p, a); this.touch(); return this.paint(); }
      if (b.dataset.rm){ const [p, i] = b.dataset.rm.split('|'); const row = b.closest('.crs-row'); const go = () => { const a = get(d, p) || []; a.splice(Number(i), 1); this.touch(); this.paint(); };
        if (row && !RMO()){ row.style.height = row.offsetHeight + 'px'; row.classList.add('crs-out'); requestAnimationFrame(() => { row.style.height = '0px'; }); setTimeout(go, 320); } else go(); return; }
      if (b.dataset.lk) return this.linkAction(b.dataset.lk, b);
    });
    /* drop and paste images onto a preview (or the profile picture) */
    el.addEventListener('dragover', e => { const s = e.target.closest('[data-crslot], [data-cravatar]'); if (!s) return; e.preventDefault(); s.classList.add('drag'); });
    el.addEventListener('dragleave', e => { const s = e.target.closest('[data-crslot], [data-cravatar]'); if (s) s.classList.remove('drag'); });
    el.addEventListener('drop', e => {
      const s = e.target.closest('[data-crslot], [data-cravatar]'); if (!s) return; e.preventDefault(); s.classList.remove('drag');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return;
      if (s.dataset.cravatar !== undefined) this.setAvatar(f); else this.addImage(Number(s.closest('[data-pv]').dataset.pv), f, true);
    });
    el.addEventListener('keydown', e => { const s = e.target.closest && e.target.closest('[data-crslot]'); if (s && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); s.click(); } });
    document.addEventListener('paste', e => {
      if (!this.doc || !this.el || this.el.hidden) return;
      const s = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-crslot], [data-cravatar]'); if (!s) return;
      const f = Array.from((e.clipboardData || {}).files || [])[0]; if (!f) return;
      e.preventDefault();
      if (s.dataset.cravatar !== undefined) this.setAvatar(f); else this.addImage(Number(s.closest('[data-pv]').dataset.pv), f, true);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && this.doc && !document.querySelector('.crm-back') && !this.el.hidden){ e.preventDefault(); this.close(); } });
  },
  askBox(){
    const d = this.doc;
    const m = modal('<h2>Ask Claude</h2><p class="crm-s">Claude opens in a new tab with this plan, the client’s website, pages and ad accounts, EDGE’s format and the call that saves its work here. Say what you want done.</p>' +
      '<textarea class="crm-in" rows="5" data-ask placeholder="e.g. Write 4 ads from the brief. Or: tighten the headlines on Ad 2 and add a wildfire-season version.">' + esc((d.items || []).some(i => i.primary) ? '' : (d.brief || '')) + '</textarea>' +
      '<label class="crm-ck"><input type="checkbox" data-lk> When Claude is done, it also makes the client link</label>' +
      '<div class="crm-f"><button type="button" class="crm-btn" data-mclose>Cancel</button><button type="button" class="crm-btn go" data-go>' + spark + 'Open Claude</button></div>');
    m.el.querySelector('[data-go]').addEventListener('click', async () => { const a = m.el.querySelector('[data-ask]').value.trim(); if (!a){ m.el.querySelector('[data-ask]').focus(); return; } await this.flush(); askClaude(this.doc, a, m.el.querySelector('[data-lk]').checked); m.close(); });
    setTimeout(() => m.el.querySelector('[data-ask]').focus(), 40);
  },
  async linkAction(k, b){
    const d = this.doc;
    await this.flush();
    try{
      b.disabled = true;
      if (k === 'make'){ const days = Number(this.el.querySelector('[data-expsel]').value) || 0; const url = await Link.publish(d, {expiresAt: days ? Date.now() + days * 864e5 : 0}); copy(url); toast('Client link made and copied', 'ok'); }
      else if (k === 'copy'){ copy(linkUrl(d.share.token)); toast('Link copied', 'ok'); }
      else if (k === 'update'){ await Link.publish(d); toast('The client now sees your latest changes', 'ok'); }
      else if (k === 'restore'){ await Link.restore(d); toast('Link back on', 'ok'); }
      else if (k === 'extend'){ await Link.expire(d, Date.now() + 30 * 864e5); toast('Link open for 30 more days', 'ok'); }
      else if (k === 'setexp'){ const v = this.el.querySelector('[data-expdate]').value; if (!v){ toast('Pick a date', 'del'); b.disabled = false; return; } await Link.expire(d, new Date(v + 'T23:59:59').getTime()); toast('Expiry set to ' + fmtDay(new Date(v + 'T12:00:00').getTime()), 'ok'); }
      else if (k === 'noexp'){ await Link.expire(d, 0); toast('The link no longer expires', 'ok'); }
      else if (k === 'regen'){ if (!(await confirmBox(b, 'The current link stops working straight away. The new one is copied for you.', {title: 'Make a new link?', yes: 'Make a new link', safe: true}))){ b.disabled = false; return; } const url = await Link.regenerate(d); copy(url); toast('New link made and copied; the old one is off', 'ok'); }
      else if (k === 'revoke'){ if (!(await confirmBox(b, 'The client won’t be able to open it until it’s turned back on.', {title: 'Turn the link off?', yes: 'Turn it off'}))){ b.disabled = false; return; } await Link.revoke(d); toast('Link turned off', 'del'); }
      else if (k === 'admins'){ const v = csv(this.el.querySelector('[data-admins]').value).map(x => x.toLowerCase()).filter(x => /@/.test(x)); if (v.length && v.indexOf(meEmail().toLowerCase()) < 0) v.push(meEmail().toLowerCase()); setAdmins(v); toast(v.length ? 'Link admins saved' : 'Everyone can manage links again', 'ok'); }
      else if (k === 'delete'){ if (!(await confirmBox(b, 'Its client link stops working. This can’t be undone.', {title: 'Delete “' + (d.title || 'this plan') + '”?', yes: 'Delete plan'}))){ b.disabled = false; return; } if (d.share && d.share.token && !d.share.revoked) await Link.off(d, d.share.token, 'deleted'); const id = d.id; this.dirty = false; this.close(); await Store.remove(id); toast('Plan deleted', 'del'); return; }
    }catch(e){ toast(e.message || String(e), 'del'); }
    this.doc = Store.docs[d.id] ? JSON.parse(JSON.stringify(Store.docs[d.id])) : d;
    this.paint();
  }
};
/* The tool's own "are you sure?" (the browser's confirm box can be blocked or skipped by the browser or an
   extension, and then nothing happened when people clicked Delete). Resolves true or false. */
function confirmBox(b, msg, o){
  o = o || {};
  return new Promise(res => {
    const m = modal('<div class="crc-ic ' + (o.safe ? 'safe' : '') + '" aria-hidden="true">' + (o.safe ? '↻' : '!') + '</div><h2>' + esc(o.title || 'Are you sure?') + '</h2><p class="crm-s">' + esc(msg) + '</p>' +
      '<div class="crm-f"><button type="button" class="crm-btn" data-no>Cancel</button><button type="button" class="crm-btn ' + (o.safe ? 'go' : 'danger') + '" data-yes>' + esc(o.yes || 'Delete') + '</button></div>', 'confirm');
    let done = false;
    const end = v => { if (done) return; done = true; m.close(); res(v); };
    m.el.querySelector('[data-yes]').addEventListener('click', () => end(true));
    m.el.querySelector('[data-no]').addEventListener('click', () => end(false));
    new MutationObserver((r, ob) => { if (!document.body.contains(m.el)){ ob.disconnect(); end(false); } }).observe(document.body, {childList: true});
    setTimeout(() => m.el.querySelector('[data-yes]').focus(), 30);
  });
}
const copy = t => { try{ navigator.clipboard.writeText(t); }catch(e){} };

/* "See what the client sees": the same page, inside the tool. */
const Preview = {
  open(doc){
    const m = modal('<div class="crp-bar"><b>What the client sees</b><span class="crp-tabs"><button type="button" class="on" data-pt="content">Content</button><button type="button" data-pt="previews">' + (doc.kind === 'post' ? 'Posts' : 'Ads') + ' preview</button></span><button type="button" class="crm-btn" data-mclose>Close</button></div>' +
      '<div class="crp-body"><div class="crv">' + V().header(doc, {img: id => Store.img(id), logo: 'edge-logo.png'}) + '<div data-pp="content">' + V().content(doc, {img: id => Store.img(id)}) + '</div><div data-pp="previews" hidden>' + V().previews(doc, {img: id => Store.img(id)}) + '</div>' + V().footer(doc) + '</div></div>', 'full');
    m.el.querySelectorAll('[data-pt]').forEach(b => b.addEventListener('click', () => { m.el.querySelectorAll('[data-pt]').forEach(x => x.classList.toggle('on', x === b)); m.el.querySelectorAll('[data-pp]').forEach(p => { p.hidden = p.dataset.pp !== b.dataset.pt; }); }));
  }
};

/* ---------- buttons anywhere in the tool ---------- */
document.addEventListener('click', e => {
  const c = e.target.closest && e.target.closest('[data-create]');
  if (c){ e.preventDefault(); Create.open(c.dataset.create); return; }
  const cp = e.target.closest && e.target.closest('[data-crcopy]');
  if (cp){ e.preventDefault(); e.stopPropagation(); const d = Store.docs[cp.dataset.crcopy]; if (d && d.share && d.share.token){ copy(linkUrl(d.share.token)); toast('Client link copied', 'ok'); } return; }
  const o = e.target.closest && e.target.closest('[data-cropen]');
  if (o){ e.preventDefault(); Studio.open(o.dataset.cropen); }
});
document.addEventListener('keydown', e => { const o = e.target.closest && e.target.closest('[data-cropen]'); if (o && e.key === 'Enter') Studio.open(o.dataset.cropen); });

/* ---------- what Claude calls from the tool tab ---------- */
function clean(v, depth){
  depth = depth || 0; if (depth > 6) return null;
  if (Array.isArray(v)) return v.slice(0, 60).map(x => clean(x, depth + 1)).filter(x => x != null);
  if (v && typeof v === 'object'){ const o = {}; Object.keys(v).slice(0, 60).forEach(k => { const x = clean(v[k], depth + 1); if (x != null) o[String(k).slice(0, 40)] = x; }); return o; }
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v;
  if (v == null) return null;
  return String(v).slice(0, 5000);
}
window.EDGE_creative = {
  list: kind => Store.list(kind).map(d => ({id: d.id, kind: d.kind, client: d.clientName, title: d.title, items: (d.items || []).length, link: linkState(d).l})),
  get: id => Store.docs[id] ? JSON.parse(JSON.stringify(Store.docs[id])) : null,
  async create(o){
    o = o || {}; const kind = KIND[o.kind] ? o.kind : 'social_ad';
    const c = clientById(o.client) || (S().seoClients || []).find(x => x && String(x.name).toLowerCase() === String(o.client || '').toLowerCase()) || null;
    const d = blankDoc(kind, c, o.title || '', o.network); d.brief = String(o.brief || '');
    await Store.save(d); paintAll(); return d.id;
  },
  async fill(id, data){
    const d = Store.docs[id]; if (!d) throw new Error('No plan with id ' + id + ' (EDGE_creative.list() shows them).');
    const x = clean(data || {}) || {};
    ['title', 'goal', 'docUrl'].forEach(k => { if (x[k] != null) d[k] = String(x[k]); });
    ['meta', 'brand'].forEach(k => { if (x[k] && typeof x[k] === 'object') d[k] = Object.assign({}, d[k] || {}, x[k]); });
    if (Array.isArray(x.items)) d.items = x.items.map(it => { const b = blankItem(d.kind, it.network || it.networks); const keep = (d.items || []).find(o => o.id === it.id); return Object.assign(b, keep || {}, it, {id: it.id || (keep && keep.id) || b.id, images: Array.isArray(it.images) ? it.images : keep ? keep.images : []}); });
    if (x.targeting && typeof x.targeting === 'object') d.targeting = Object.assign({}, d.targeting || {}, x.targeting);
    if (Array.isArray(x.timeline)) d.timeline = x.timeline;
    if (x.needed && typeof x.needed === 'object') d.needed = Object.assign({}, d.needed || {}, x.needed);
    await Store.save(d);
    if (Studio.doc && Studio.doc.id === id){ Studio.doc = JSON.parse(JSON.stringify(d)); Studio.dirty = false; Studio.paint(); }
    paintAll();
    return {ok: true, id, items: (d.items || []).length, open: 'EDGE_creative.open("' + id + '")'};
  },
  open: (id, tab) => Studio.open(id, tab),
  async publish(id, o){ const d = Store.docs[id]; if (!d) throw new Error('No plan with id ' + id); return Link.publish(JSON.parse(JSON.stringify(d)), {expiresAt: o && o.days ? Date.now() + o.days * 864e5 : undefined}); },
  paintLists, isAdmin, admins, linkState, prompt: (id, ask, link) => claudePrompt(Store.docs[id], ask, link),
  _store: Store, _link: Link
};

/* ---------- styles ---------- */
const css = `
.crl{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px;margin:14px 0 4px}
.crl-card{position:relative;display:grid;grid-template-columns:44px minmax(0,1fr) auto;grid-template-rows:auto auto;column-gap:12px;row-gap:10px;align-items:center;padding:14px 16px;background:#fff;border:1px solid #E6E9EC;border-radius:16px;cursor:pointer;overflow:hidden;
  transition:transform .3s cubic-bezier(.2,.8,.2,1),box-shadow .3s,border-color .3s;animation:crlIn .45s cubic-bezier(.2,.8,.2,1) both}
.crl-card:nth-child(2){animation-delay:.04s}.crl-card:nth-child(3){animation-delay:.08s}.crl-card:nth-child(4){animation-delay:.12s}.crl-card:nth-child(n+5){animation-delay:.16s}
@keyframes crlIn{from{opacity:0;transform:translateY(10px)}}
.crl-card::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:#d5dce2;transition:background .3s,width .3s}
.crl-card.live::before{background:#2fb47a}.crl-card.expired::before{background:#e07b39}.crl-card.off::before{background:#b7bec4}
.crl-card:hover,.crl-card:focus-visible{transform:translateY(-3px);box-shadow:0 22px 40px -28px rgba(0,40,46,.55);border-color:#d7dde2;outline:none}
.crl-card:hover::before{width:6px}
.crl-card:active{transform:translateY(-1px) scale(.99)}
.crl-lg{grid-row:span 2;align-self:start;width:44px;height:44px;border-radius:13px;background:#F2F4F6;display:grid;place-items:center;font:700 17px var(--ui,Inter,sans-serif);color:#6b7680;overflow:hidden;transition:transform .35s cubic-bezier(.2,.8,.2,1)}
.crl-card:hover .crl-lg{transform:rotate(-4deg) scale(1.05)}
.crl-lg img{width:100%;height:100%;object-fit:contain}
.crl-t{min-width:0}
.crl-t small{display:block;font:700 11px var(--ui,Inter,sans-serif);color:#8a949c;text-transform:uppercase;letter-spacing:.08em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crl-t b{display:block;font:700 15px/1.3 var(--ui,Inter,sans-serif);color:#1E2A32;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;margin:2px 0}
.crl-t span{display:block;font:500 12px var(--ui,Inter,sans-serif);color:#8a949c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crl-go{align-self:start;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#F2F4F6;color:#5b6873;font:700 15px var(--ui,Inter,sans-serif);transition:transform .3s cubic-bezier(.2,.8,.2,1),background .3s,color .3s}
.crl-card:hover .crl-go{transform:translateX(3px);background:#E87722;color:#fff}
.crl-foot{grid-column:2 / -1;display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.crl-st{display:inline-flex;align-items:center;gap:6px;font:600 11.5px var(--ui,Inter,sans-serif);border-radius:999px;padding:3px 10px;background:#F2F4F6;color:#5b6873;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.crl-st::before{content:"";flex:none;width:7px;height:7px;border-radius:50%;background:currentColor;opacity:.85}
.crl-st.live{background:#E7F6EE;color:#1a7f4b}.crl-st.live::before{animation:crlPulse 2s infinite}.crl-st.expired{background:#FDEDE6;color:#b5480f}.crl-st.off{background:#F1F1F3;color:#777}.crl-st.stale{background:#FFF4E5;color:#a8620b}
@keyframes crlPulse{50%{opacity:.3}}
.crl-b{flex:none;border:1px solid #E1E5E8;background:#fff;border-radius:9px;padding:5px 11px;font:600 12px var(--ui,Inter,sans-serif);color:#1E2A32;cursor:pointer;transition:all .2s}
.crl-b:hover{border-color:#E87722;color:#c9600f;transform:translateY(-1px)}
.crm-back{position:fixed;inset:0;z-index:9800;background:rgba(15,25,32,.42);backdrop-filter:blur(3px);display:grid;place-items:center;padding:20px;animation:crIn .16s ease}
@keyframes crIn{from{opacity:0}}
.crm{width:min(520px,100%);max-height:calc(100vh - 40px);overflow:auto;background:#fff;border-radius:20px;padding:24px 26px;box-shadow:0 40px 90px -30px rgba(0,0,0,.5);font:14px/1.5 var(--ui,Inter,sans-serif);color:#1E2A32}
.crm.wide{width:min(640px,100%)}.crm.confirm{width:min(420px,100%);text-align:center;padding:28px 26px 22px}.crm.confirm .crm-f{justify-content:center}
.crc-ic{width:52px;height:52px;margin:0 auto 12px;border-radius:50%;display:grid;place-items:center;font:800 24px var(--display,Inter,sans-serif);color:#c0392b;background:#fdecea;animation:crcPop .4s cubic-bezier(.2,.8,.2,1.4)}.crc-ic.safe{color:#c9600f;background:#fff1e6}
@keyframes crcPop{from{transform:scale(.4);opacity:0}}
.crm{animation:crmIn .3s cubic-bezier(.2,.8,.2,1)}@keyframes crmIn{from{opacity:0;transform:translateY(14px) scale(.97)}}.crm.full{width:min(1240px,100%);height:calc(100vh - 40px);padding:0;display:flex;flex-direction:column;overflow:hidden}
.crm h2{margin:0 0 6px;font:700 20px var(--display,Inter,sans-serif)}.crm-s{margin:0 0 14px;color:#5b6873}
.crm-l{display:block;font:600 12.5px var(--ui,Inter,sans-serif);color:#3b4650;margin:12px 0 5px}.crm-l small{font-weight:500;color:#8a949c}
.crm-in{width:100%;box-sizing:border-box;border:1px solid #DCE1E5;border-radius:10px;padding:9px 11px;font:14px var(--ui,Inter,sans-serif);background:#FAFBFB}
.crm-in:focus{outline:none;border-color:#E87722;background:#fff;box-shadow:0 0 0 4px rgba(232,119,34,.12)}
.crm-nets,.crs-nets{display:flex;flex-wrap:wrap;gap:6px 14px}.crm-nets label,.crs-nets label{display:inline-flex;gap:6px;align-items:center;font-weight:500}
.crm-ck{display:flex;gap:8px;align-items:center;margin:12px 0 0;color:#3b4650}
.crm-f{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:20px}
.crm-btn,.crs-b{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 14px;border:1px solid #DCE1E5;border-radius:10px;background:#fff;font:600 13.5px var(--ui,Inter,sans-serif);color:#1E2A32;cursor:pointer;text-decoration:none;white-space:nowrap}
.crm-btn:hover,.crs-b:hover{border-color:#b9c2c9;transform:translateY(-1px);box-shadow:0 8px 18px -12px rgba(0,0,0,.35)}.crm-btn:active,.crs-b:active,.crs-ib:active{transform:scale(.96)}
.crm-btn,.crs-b,.crs-ib{transition:transform .18s cubic-bezier(.2,.8,.2,1),box-shadow .2s,border-color .2s,background .2s,color .2s}
.crm-btn.danger{background:#c0392b;border-color:#c0392b;color:#fff}.crm-btn.danger:hover{background:#a93226}
.crm-btn.go:hover,.crs-b.go:hover{background:#d96a15;border-color:#d96a15;box-shadow:0 10px 22px -12px rgba(232,119,34,.9)}.crm-btn.go,.crs-b.go{background:#E87722;border-color:#E87722;color:#fff}.crs-b.del{color:#c0392b}.crs-b:disabled,.crm-btn:disabled{opacity:.45;cursor:not-allowed}
body.crs-open{overflow:hidden}
.crs{position:fixed;inset:0;z-index:9500;background:#F3F5F7;overflow:auto;font:14px/1.5 var(--ui,Inter,sans-serif);color:#1E2A32}.crs[hidden]{display:none}
.crs-bar{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:10px;padding:10px 20px;background:rgba(255,255,255,.95);backdrop-filter:blur(10px);border-bottom:1px solid #E6E9EC;flex-wrap:wrap}
.crs-ttl small{display:block;font:600 11.5px var(--ui,Inter,sans-serif);color:#8a949c;text-transform:uppercase;letter-spacing:.06em}.crs-ttl b{font:700 16px var(--display,Inter,sans-serif);margin-right:10px}
.crs-save{display:inline-flex;align-items:center;gap:6px;font:600 12px var(--ui,Inter,sans-serif);color:#1a7f4b;background:#E7F6EE;border-radius:999px;padding:4px 10px;transition:background .3s,color .3s}.crs-save i{width:7px;height:7px;border-radius:50%;background:currentColor}.crs-save.busy{color:#a8620b;background:#FFF4E5}.crs-save.busy i{animation:crlPulse .8s infinite}.crs-save.bad{color:#c0392b;background:#fdecea}
.crs-sp{flex:1}
.crs-tabs{display:flex;gap:4px;padding:10px 20px 0;max-width:1320px;margin:0 auto;overflow-x:auto}
.crs-tabs button{flex:none;border:0;background:none;padding:9px 14px;border-radius:10px 10px 0 0;font:600 13.5px var(--ui,Inter,sans-serif);color:#5b6873;cursor:pointer;border-bottom:2px solid transparent}
.crs-tabs button{transition:color .2s,background .2s,border-color .25s}.crs-tabs button:hover{color:#1E2A32;background:rgba(255,255,255,.6)}.crs-tabs button.on{color:#1E2A32;border-bottom-color:#E87722;background:#fff}
.crs-fade{animation:crsFade .35s cubic-bezier(.2,.8,.2,1)}@keyframes crsFade{from{opacity:0;transform:translateY(8px)}}
.crs-body{max-width:1320px;margin:0 auto;padding:18px 20px 80px}
.crs-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:16px}
.crs-card{background:#fff;border:1px solid #E6E9EC;border-radius:18px;padding:18px 20px;transition:box-shadow .3s,border-color .3s}.crs-card:focus-within{border-color:#f2c39d;box-shadow:0 18px 40px -32px rgba(232,119,34,.6)}.crs-card.wide{grid-column:1/-1}.crs-card h3{margin:0 0 12px;font:700 15px var(--display,Inter,sans-serif)}.crs-card h3 small{font-weight:500;color:#8a949c}
.crs-card.danger{border-color:#f3d4cf}
.crs-flds{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 14px}
.crs-fld{display:flex;flex-direction:column;gap:5px}.crs-fld.wide{grid-column:1/-1}.crs-fld.inline{flex-direction:row;align-items:center;gap:8px}
.crs-fld label,.crs-fld>span{font:600 12.5px var(--ui,Inter,sans-serif);color:#3b4650}.crs-fld label small{font-weight:500;color:#8a949c}
.crs-in{width:100%;box-sizing:border-box;border:1px solid #DCE1E5;border-radius:10px;padding:9px 11px;font:14px/1.45 var(--ui,Inter,sans-serif);background:#FAFBFB;color:#1E2A32;resize:vertical}
.crs-in:focus{outline:none;border-color:#E87722;background:#fff;box-shadow:0 0 0 4px rgba(232,119,34,.12)}
.crs-cnt{display:flex;flex-wrap:wrap;gap:4px}.crs-cnt span{font:600 11px var(--ui,Inter,sans-serif);color:#6b7680;background:#F2F4F6;border-radius:999px;padding:1px 7px}.crs-cnt span.over{background:#FDE7D5;color:#b54f05}.crs-cnt span.none{background:none;color:#a0a8ae;font-weight:500}
.crs-item{background:#fff;border:1px solid #E6E9EC;border-radius:18px;margin-bottom:16px;overflow:hidden;transition:box-shadow .3s,border-color .3s,height .35s cubic-bezier(.4,0,.2,1),opacity .3s,transform .35s,margin .35s}
.crs-item:focus-within{border-color:#f2c39d;box-shadow:0 22px 50px -36px rgba(232,119,34,.6)}
.crs-new{animation:crsNew .6s cubic-bezier(.2,.8,.2,1)}@keyframes crsNew{from{opacity:0;transform:translateY(18px) scale(.98);box-shadow:0 0 0 4px rgba(232,119,34,.35)}}
.crs-up{animation:crsUp .45s cubic-bezier(.2,.8,.2,1)}@keyframes crsUp{from{transform:translateY(40px)}}.crs-down{animation:crsDown .45s cubic-bezier(.2,.8,.2,1)}@keyframes crsDown{from{transform:translateY(-40px)}}
.crs-out{opacity:0;transform:scale(.97);margin-bottom:0 !important;padding-top:0 !important;padding-bottom:0 !important;overflow:hidden;transition:height .35s cubic-bezier(.4,0,.2,1),opacity .25s,transform .3s,margin .35s,padding .35s}
.crs-pop{animation:crsPopOut .22s ease forwards}@keyframes crsPopOut{to{opacity:0;transform:scale(.6)}}
.crs .crv-num{font:700 13px Montserrat,var(--ui,Inter),sans-serif;background:#E87722;color:#fff;border-radius:8px;padding:3px 9px;white-space:nowrap}
.crs-ihead{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #EEF0F2}.crs-ihead b{font:700 15px var(--display,Inter,sans-serif)}
.crs-ib{border:1px solid #E1E5E8;background:#fff;border-radius:8px;padding:5px 10px;font:600 12px var(--ui,Inter,sans-serif);color:#3b4650;cursor:pointer}.crs-ib:hover:not(:disabled){border-color:#b9c2c9;transform:translateY(-1px)}.crs-ib.del:hover:not(:disabled){background:#fdecea;border-color:#f3c3bd}.crs-ib:disabled{opacity:.35}.crs-ib.del{color:#c0392b}
.crs-ibody{display:grid;grid-template-columns:minmax(0,380px) minmax(0,1fr);gap:22px;padding:16px}
.crs-pvcol{position:sticky;top:120px;align-self:start}
.crs-pv.crv{background:none;font-size:14px}
.crs-thumbs{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.crs-th{width:72px}.crs-th img{width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid #E1E5E8;display:block}.crs-th div{display:flex;justify-content:space-between;margin-top:3px}
.crs-th button{border:0;background:#F2F4F6;border-radius:6px;width:22px;height:20px;font:700 12px var(--ui,Inter,sans-serif);cursor:pointer;color:#3b4650}.crs-th button:disabled{opacity:.3}
.crs-th img{transition:transform .3s cubic-bezier(.2,.8,.2,1),box-shadow .3s}.crs-th:hover img{transform:scale(1.05);box-shadow:0 10px 20px -12px rgba(0,0,0,.5)}
.crs-thadd:hover,.crs-add:hover{border-color:#E87722;color:#c9600f;background:#fff8f2}.crs-add,.crs-thadd{transition:all .2s}
.crs-thadd{height:72px;min-width:72px;padding:0 12px;border:1.5px dashed #CBD2D8;border-radius:10px;background:#FAFBFB;font:600 12px var(--ui,Inter,sans-serif);color:#5b6873;cursor:pointer}
.crv-img.busy::after{content:"Uploading…";position:absolute;inset:0;display:grid;place-items:center;background:rgba(0,72,81,.75);color:#fff;font:600 15px Montserrat,sans-serif;z-index:4}
.crs-add{display:block;width:100%;padding:14px;border:1.5px dashed #CBD2D8;border-radius:16px;background:#fff;font:600 14px var(--ui,Inter,sans-serif);color:#3b4650;cursor:pointer}.crs-add.sm{padding:9px;border-radius:12px;font-size:13px;margin-top:8px}
.crs-row{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:start;padding:12px 0;border-top:1px solid #EEF0F2}.crs-row:first-of-type{border-top:0}
.crs-avrow{display:flex;gap:14px;align-items:center;margin-bottom:12px}.crs-av{width:64px;height:64px;border-radius:50%;border:1.5px dashed #CBD2D8;background:#FAFBFB;cursor:pointer;overflow:hidden;padding:0;flex:none;font:600 12px var(--ui,Inter,sans-serif);color:#8a949c}.crs-av img{width:100%;height:100%;object-fit:cover}.crs-av.drag{border-color:#E87722}
.crs-link{border:0;background:none;color:#c0392b;font-weight:600;cursor:pointer;padding:0}
.crs-p{margin:0 0 12px;color:#3b4650}.crs-p.sm{font-size:13px;color:#6b7680}.crs-warn{color:#a8620b}
.crs-linkrow,.crs-acts{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0 10px}
.crs-url{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px;border:1px solid #E6E9EC;border-radius:14px;background:#FAFBFB;margin-bottom:8px}.crs-url .crs-in{flex:1;min-width:260px;font-family:ui-monospace,Menlo,monospace;font-size:12.5px}
.crs-admin{margin-top:14px;padding-top:12px;border-top:1px solid #EEF0F2}.crs-admin h4{margin:0 0 6px;font:700 12px var(--ui,Inter,sans-serif);text-transform:uppercase;letter-spacing:.08em;color:#8a949c}
.crp-bar{display:flex;align-items:center;gap:14px;padding:12px 18px;border-bottom:1px solid #E6E9EC}.crp-bar b{font:700 15px var(--display,Inter,sans-serif)}.crp-bar .crm-btn{margin-left:auto}
.crp-tabs{display:flex;gap:4px}.crp-tabs button{border:0;background:none;padding:7px 12px;border-radius:999px;font:600 13px var(--ui,Inter,sans-serif);cursor:pointer;color:#3b4650}.crp-tabs button.on{background:#004851;color:#fff}
.crp-body{flex:1;overflow:auto}
@media (max-width:900px){.crs-ibody{grid-template-columns:1fr}.crs-pvcol{position:static}.crs-flds{grid-template-columns:1fr}.crs-grid{grid-template-columns:1fr}}
`;
const st = document.createElement('style'); st.id = 'creativeCss'; st.textContent = css + (window.CRV ? window.CRV.css : ''); document.head.appendChild(st);
if (!window.CRV) document.addEventListener('DOMContentLoaded', () => { if (window.CRV) st.textContent = css + window.CRV.css; });

/* start once signed in */
(function boot(n){ if (typeof fbUid !== 'undefined' && fbUid && typeof fbDb !== 'undefined' && fbDb){ Store.start(); return; } if (n < 400) setTimeout(() => boot(n + 1), 1000); })(0);
})();
