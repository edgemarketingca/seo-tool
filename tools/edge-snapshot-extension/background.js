/* EDGE Snapshot: saves the Google results page you're looking at.

   Nothing here searches Google. It only reads the page you already have open,
   when you click the button (or press Alt+Shift+S), so there is no automated
   traffic and nothing for Google to flag.

   Each save keeps: every website result with its position (counted from the
   page number, so page 3's fourth result is about #24), the map pack, AI
   Overview, ads, "People also ask", related searches, where Google says you
   are, a screenshot with your client highlighted, and which client and
   tracked keyword it belongs to. Everything stays in this browser
   (chrome.storage.local) until Claude links it in the EDGE tool. */

const isSerp = u => { try{ const x = new URL(u); return /(^|\.)google\.(com|ca)$/.test(x.hostname) && x.pathname === '/search'; }catch(e){ return false; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- your clients, read from the EDGE tool ----------
   Only the client open in the SEO tool is looked for and highlighted, so a
   report for one client shows that client alone. With no client open, every
   client is looked for.
   Whenever a seo.edgemarketing.ca tab is open (and signed in), the client
   list is read from it: names, websites, extra matching domains and names,
   and every tracked keyword with its locations. It's kept here so saving
   works with the tool closed too. */
async function refreshClients(){
  const tabs = await chrome.tabs.query({url: 'https://seo.edgemarketing.ca/*'});
  for (const t of tabs){
    try{
      const [{result}] = await chrome.scripting.executeScript({target: {tabId: t.id}, world: 'MAIN', func: () => {
        try{
          if (typeof state === 'undefined' || !Array.isArray(state.seoClients)) return null;
          return {activeId: state.activeSeoClientId || null, list: state.seoClients.filter(c => c && !c.archived).map(c => ({
            id: c.id, name: c.name || '', website: c.website || '',
            domains: (c.matchProfile && c.matchProfile.domains) || [],
            names: (c.matchProfile && c.matchProfile.names) || [],
            keywords: (c.keywords || []).map(k => ({id: k.id, text: k.text || '', locs: (k.locations || []).map(l => ({id: l.id, label: l.label || '', lat: l.lat != null ? l.lat : null, lng: l.lng != null ? l.lng : null}))}))
          }))};
        }catch(e){ return null; }
      }});
      if (result && Array.isArray(result.list) && result.list.length){
        const active = result.list.find(c => c.id === result.activeId) || null;
        await chrome.storage.local.set({clients: result.list, activeId: active ? active.id : null, clientsAt: Date.now()});
        return {ok: true, n: result.list.length, active: active ? active.name : null};
      }
    }catch(e){}
  }
  return {ok: false};
}

/* ---------- reading the page (runs inside the Google tab) ----------
   Self-contained: Chrome copies this function into the page. */
async function readGooglePage(clients){
  const T = e => (e && (e.innerText || e.textContent) || '').replace(/\s+/g, ' ').trim();
  const clip = (t, n) => String(t || '').slice(0, n);
  const clean = h => { try{ const u = new URL(h, location.href); if (/(^|\.)google\./.test(u.hostname) && (u.pathname === '/url' || u.pathname === '/goto')){ const q = u.searchParams.get('q') || u.searchParams.get('url'); if (q) return clean(q); } return u.origin + u.pathname; }catch(e){ return ''; } };
  const isG = h => { try{ return /(^|\.)google\.|gstatic\.|youtube\.com\/results/.test(new URL(h).hostname); }catch(e){ return true; } };
  const host = u => { try{ return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); }catch(e){ return ''; } };
  const bare = d => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
  const norm = s => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
  if (location.pathname.startsWith('/sorry') || document.querySelector('#captcha-form, form[action*="sorry"]') || /unusual traffic/i.test(T(document.body).slice(0, 2000))) return {blocked: true};

  /* Which of your clients a result or place belongs to: their website (or an
     extra domain on their matching profile) first, then their exact name. */
  const cl = (clients || []).map(c => ({c, doms: [bare(c.website)].concat((c.domains || []).map(bare)).filter(d => d && d.indexOf('.') > 0),
    names: [c.name].concat(c.names || []).map(norm).filter(n => n.length > 3)}));
  const whoByUrl = u => { const h = host(u); if (!h) return null; const m = cl.find(x => x.doms.some(d => h === d || h.endsWith('.' + d))); return m ? m.c : null; };
  const whoByName = t => { const n = norm(t); if (!n) return null; const m = cl.find(x => x.names.some(nm => n === nm || n.indexOf(nm) === 0)); return m ? m.c : null; };

  const headOf = txt => [...document.querySelectorAll('h1,h2,h3,div[role="heading"],span,div')].find(e => e.children.length <= 2 && T(e) === txt);
  let aiHead = headOf('AI Overview');
  if (aiHead){
    for (let i = 0; i < 16 && /Generating|Searching/i.test(T(aiHead.closest('[data-hveid]') || aiHead.parentElement).slice(0, 300)); i++) await new Promise(r => setTimeout(r, 500));
    let box = aiHead; for (let i = 0; i < 8 && box && T(box).length < 220; i++) box = box.parentElement;
    const more = box && [...box.querySelectorAll('div[role="button"],button,span')].find(b => /^Show more$/i.test(T(b)));
    if (more){ more.click(); await new Promise(r => setTimeout(r, 700)); }
  }
  const out = {organic: [], pack: [], paa: [], rel: [], ads: [], chips: []};
  const inside = (el, sel) => !!el.closest(sel);
  document.querySelectorAll('#tads [data-text-ad], #tads > div > div').forEach(ad => {
    if (out.ads.length >= 1) return;
    const a = ad.querySelector('a[href^="http"]'); const h = ad.querySelector('[role="heading"]'); if (!a || !h) return;
    const lines = [...ad.querySelectorAll('div')].map(T).filter(t => t.length > 60 && t.indexOf(T(h)) < 0).sort((x, y) => y.length - x.length);
    const links = [...ad.querySelectorAll('a[href^="http"]')].filter(l => l !== a && T(l) && T(l).length < 60).slice(0, 5).map(l => { const d = T(l.parentElement).replace(T(l), '').trim(); return [clip(T(l), 50), clip(d, 90), clean(l.href)]; });
    const site = T(ad.querySelector('span[class] > span, .x2VHCd, .OSrXXb')) || '';
    out.ads.push([clip(T(h), 90), clean(a.getAttribute('data-pcu') || a.href), clip(T(ad.querySelector('[role="text"], .x2VHCd')) || '', 70), clip(lines[0] || '', 220), clip(site, 40), links]);
  });
  if (aiHead){
    let box = aiHead; for (let i = 0; i < 8 && box && T(box).length < 220; i++) box = box.parentElement;
    if (box){
      const refs = []; box.querySelectorAll('a[href^="http"]').forEach(a => { const u = clean(a.href); if (!u || isG(u) || refs.some(r => r[1] === u) || refs.length >= 8) return; const t = a.getAttribute('aria-label') || T(a); refs.push([clip(t, 80), u, clip(host(u), 40)]); });
      const cln = box.cloneNode(true);
      cln.querySelectorAll('button, [role="button"], svg, img, style, script, [aria-hidden="true"]').forEach(n => n.remove());
      cln.querySelectorAll('a').forEach(n => { if (T(n).length > 45 || n.querySelector('div')) n.remove(); });
      const hold = document.createElement('div'); hold.style.cssText = 'position:fixed;left:-10000px;top:0;width:680px;'; hold.appendChild(cln); document.body.appendChild(hold);
      const txt = (cln.innerText || '').replace(/(^|\s)(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\s*\+\s*\d+(?=\s|$)/gim, '$1').replace(/^AI Overview\s*/i, '').replace(/\n(Show (more|less|all)|Dive deeper in AI Mode|AI responses may include mistakes\.?.*|Learn more)$/gim, '').replace(/\n{3,}/g, '\n\n').trim();
      hold.remove();
      out.ai = {t: clip(txt, 3200), r: refs, a: 1};
    }
  }
  /* Map pack */
  const seenPl = new Set(), packEls = [];
  [...document.querySelectorAll('a, div[role="button"], span')].filter(e => /^Directions$/.test(T(e))).forEach(d => {
    let it = d; for (let i = 0; i < 8 && it && !it.querySelector('[role="heading"]'); i++) it = it.parentElement;
    const hd = it && it.querySelector('[role="heading"]'); if (!hd || seenPl.has(T(hd)) || out.pack.length >= 3) return; seenPl.add(T(hd));
    const web = [...it.querySelectorAll('a[href^="http"]')].find(a => /^Website$/.test(T(a)) || (!isG(a.href) && !/maps/.test(a.href)));
    const txt = T(it).replace(T(hd), '').replace(/Website|Directions/g, '').trim();
    const rm = /(\d\.\d)\s*\(([\d.,]+K?)\)/.exec(txt);
    const cidEl = it.querySelector('[data-cid]') || it.closest('[data-cid]');
    const title = clip(T(hd).replace(/\s*(My Ad Center)\s*/gi, ' ').trim(), 70);
    const url = web ? clean(web.href) : '';
    out.pack.push({title: title + (/My Ad Center|Sponsored/i.test(T(it)) ? ' Sponsored' : ''), url, desc: clip(txt.replace(rm ? rm[0] : '', '').replace(/\s*·\s*/g, ' · ').replace(/^[·\s]+/, ''), 140),
      rating: rm ? parseFloat(rm[1]) : null, votes: rm ? Math.round(parseFloat(rm[2].replace(/,/g, '')) * (/K/.test(rm[2]) ? 1000 : 1)) : null, cid: cidEl ? cidEl.getAttribute('data-cid') : ''});
    packEls.push({el: it, who: (url && whoByUrl(url)) || whoByName(title), rank: out.pack.length});
  });
  /* Website results, in page order. Positions continue from the page
     number: page 3 starts at #21. */
  const pageNo = Math.floor((parseInt(new URLSearchParams(location.search).get('start') || '0', 10) || 0) / 10) + 1;
  const base = (pageNo - 1) * 10;
  const seen = new Set(), resEls = []; let order = 0;
  document.querySelectorAll('#rso a h3, #rso h3 a, #botstuff a h3').forEach(h3 => {
    const a = h3.closest('a') || h3.querySelector('a'); if (!a) return;
    if (inside(h3, '#tads, #bottomads, [data-text-ad], g-section-with-header, [jsname="N760b"]') || (aiHead && aiHead.parentElement && inside(h3, '[data-hveid]') && h3.closest('[data-hveid]').contains(aiHead))) return;
    const card0 = h3.closest('.MjjYud, .g, [data-hveid]') || a.parentElement; let u = clean(a.href);
    if (isG(u)) { const ct = T(card0 && card0.querySelector('cite')); const m = /^((?:https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,})(.*)$/i.exec(ct); if (m) { const segs = m[2].split('›').map(x => x.trim()).filter(x => x && x !== '...'); u = (/^https?:/.test(m[1]) ? m[1] : 'https://' + m[1]) + (segs.length ? '/' + segs.join('/') : ''); } }
    if (!u || isG(u) || seen.has(u)) return;
    if (h3.closest('[data-q], .related-question-pair')) return;
    seen.add(u);
    const card = h3.closest('.MjjYud, .g, [data-hveid]') || a.parentElement;
    const cite = card.querySelector('cite');
    const siteEl = card.querySelector('.VuuXrf') || (cite && cite.parentElement && cite.parentElement.previousElementSibling);
    const sn = card.querySelector('.VwiC3b, [data-sncf], .ITZIwc') || [...card.querySelectorAll('div,span')].filter(e => !e.contains(h3) && T(e).length > 60).sort((x, y) => T(y).length - T(x).length)[0];
    const hl = sn ? [...sn.querySelectorAll('em, b')].map(T).filter(Boolean).slice(0, 5) : [];
    let snip = T(sn), date = '';
    const dm = /^([A-Z][a-z]{2} \d{1,2}, \d{4}) — /.exec(snip); if (dm){ date = dm[1]; snip = snip.slice(dm[0].length); }
    const links = [...card.querySelectorAll('a[href^="http"]')].filter(l => l !== a && !l.querySelector('h3') && T(l) && T(l).length < 40 && !isG(l.href)).slice(0, 4).map(l => [clip(T(l), 40), clean(l.href)]);
    const pos = base + (++order);
    out.organic.push({pos, page: pageNo, title: clip(T(h3), 90), url: u, snippet: clip(snip, 170), site: clip(T(siteEl), 40), crumb: clip(T(cite), 90), hl, date, links});
    resEls.push({el: card, who: whoByUrl(u), pos});
  });
  const query = (new URLSearchParams(location.search).get('q') || '').trim();
  document.querySelectorAll('[data-q]').forEach(q => { const t = q.getAttribute('data-q'); if (t && t.trim().toLowerCase() !== query.toLowerCase() && out.paa.length < 4 && out.paa.indexOf(t) < 0) out.paa.push(clip(t, 90)); });
  const relHead = headOf('People also search for') || headOf('Related searches');
  if (relHead){ let box = relHead; for (let i = 0; i < 6 && box && box.querySelectorAll('a[href*="/search"]').length < 3; i++) box = box.parentElement; if (box) box.querySelectorAll('a[href*="/search"]').forEach(a => { const t = T(a); if (t && t.length < 80 && out.rel.length < 8 && out.rel.indexOf(t) < 0) out.rel.push(t); }); }
  const tabs = document.querySelector('[role="navigation"], #hdtb');
  document.querySelectorAll('g-scrolling-carousel a, [data-hveid] > div > a[aria-pressed]').forEach(a => { const t = T(a); if (t && t.length < 30 && out.chips.length < 5 && !(tabs && tabs.contains(a)) && out.chips.indexOf(t) < 0 && /^(Open now|Top rated|Online appointments|Price|Rating|Hours|[A-Z][a-z]+( [a-z]+)?)$/.test(t)) out.chips.push(t); });
  out.next = !!document.querySelector('#pnnext, a[aria-label="Next page"]');

  /* Where Google thinks you are, from the line at the foot of the page. */
  /* e.g. "Calgary, Alberta - Based on your places" or "T4L, Alberta - From
     your IP address". Clicking Google's own "Next" drops a pinned location,
     so later pages often say "From your IP address": worth seeing. */
  let googleLoc = '';
  const srcEl = [...document.querySelectorAll('span')].find(e => e.children.length === 0 && /^(From your IP address|Based on your places.*|From your device|Using your device location|Based on your past activity.*)$/i.test(T(e)));
  if (srcEl){ let b = srcEl; for (let i = 0; i < 6 && b && !/\S\s+-\s+\S/.test(T(b)); i++) b = b.parentElement; googleLoc = clip(T(b || srcEl).replace(/\s*-?\s*Update location.*$/i, '').trim(), 120); }
  const sp = new URLSearchParams(location.search);

  /* Where each result and the map pack sat on the page, top to bottom, so
     the snapshot puts the map pack between the right results. */
  const placed = resEls.map((r, i) => ({el: r.el, set: v => { out.organic[i].abs = v; }}))
    .concat(packEls.map((p, i) => ({el: p.el, set: v => { out.pack[i].abs = v; }})));
  placed.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1).forEach((x, i) => x.set(i + 1));

  /* The client in the AI Overview: their name marked, their cited sources outlined. */
  const aiHits = [];
  if (aiHead && cl.length){
    let box = aiHead; for (let i = 0; i < 8 && box && T(box).length < 220; i++) box = box.parentElement;
    if (box){
      document.querySelectorAll('mark.edge-snap-ai').forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
      cl.forEach(x => {
        const names = [x.c.name].concat(x.c.names || []).filter(n => n && n.trim().length > 3);
        const re = names.length ? new RegExp('(' + names.map(n => n.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')).join('|') + ')(\\s*(&|and)\\s*\\w+)?', 'i') : null;
        const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
        const nodes = []; let n; while ((n = walker.nextNode())) nodes.push(n);
        let named = false;
        nodes.forEach(t => {
          if (!re || !t.parentElement || t.parentElement.closest('script,style,.edge-snap-mark')) return;
          const m = re.exec(t.nodeValue); if (!m) return;
          const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length);
          const mk = document.createElement('mark'); mk.className = 'edge-snap-ai';
          mk.style.cssText = 'background:#eb6834;color:#fff;border-radius:4px;padding:0 3px';
          try{ r.surroundContents(mk); named = true; }catch(e){}
        });
        const cited = [...box.querySelectorAll('a[href^="http"]')].filter(a => { const u = clean(a.href); return u && whoByUrl(u) === x.c; });
        cited.forEach(a => { a.style.outline = '2px solid #eb6834'; a.style.outlineOffset = '2px'; a.style.borderRadius = '8px'; });
        if (named || cited.length) aiHits.push({cid: x.c.id, name: x.c.name, named, cited: cited.length});
      });
    }
  }

  /* Your clients on this page, highlighted for the screenshot. */
  const hits = [];
  resEls.forEach(r => { if (r.who) hits.push({kind: 'web', cid: r.who.id, name: r.who.name, pos: r.pos, el: r.el}); });
  packEls.forEach(p => { if (p.who) hits.push({kind: 'pack', cid: p.who.id, name: p.who.name, pos: p.rank, el: p.el}); });
  document.querySelectorAll('.edge-snap-mark').forEach(n => n.remove());
  document.querySelectorAll('[data-edge-snap]').forEach(n => { n.style.outline = ''; n.style.outlineOffset = ''; n.style.borderRadius = ''; n.style.background = ''; n.removeAttribute('data-edge-snap'); });
  hits.forEach(h => {
    const el = h.el; el.setAttribute('data-edge-snap', '1');
    el.style.outline = '3px solid #eb6834'; el.style.outlineOffset = '6px'; el.style.borderRadius = '10px'; el.style.background = 'rgba(235,104,52,.07)';
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    const tag = document.createElement('div'); tag.className = 'edge-snap-mark';
    tag.textContent = '★ ' + h.name + ' · ' + (h.kind === 'pack' ? 'map pack #' + h.pos : 'position ' + h.pos + (pageNo > 1 ? ' (page ' + pageNo + ')' : ''));
    tag.style.cssText = 'position:absolute;top:-30px;left:0;z-index:2147483647;background:#eb6834;color:#fff;font:600 12px/1 Arial,sans-serif;padding:6px 9px;border-radius:6px;box-shadow:0 2px 6px rgba(0,0,0,.25);white-space:nowrap';
    el.appendChild(tag);
  });
  const first = hits.find(h => h.kind === 'web') || hits[0];
  if (first){ first.el.scrollIntoView({block: 'center'}); await new Promise(r => setTimeout(r, 450)); }

  return {
    q: query, page: pageNo, start: base, gl: sp.get('gl') || '', hl: sp.get('hl') || '',
    neutral: sp.get('pws') === '0', pinned: !!sp.get('uule'), googleLoc,
    organic: out.organic, pack: out.pack, paa: out.paa, rel: out.rel, ads: out.ads, chips: out.chips, ai: out.ai || null, next: out.next,
    hits: hits.map(h => ({kind: h.kind, cid: h.cid, name: h.name, pos: h.pos})), aiHits
  };
}

/* Which tracked keyword this search is: same words as one of the client's
   keywords (case, spacing and punctuation ignored). */
function suggestLink(snap, clients){
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  /* "Exact": the same letters in the same order; capitals and extra spaces don't count. */
  const exact = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const q = norm(snap.q);
  const order = (snap.hits || []).map(h => h.cid);
  const pool = (clients || []).slice().sort((a, b) => (order.indexOf(a.id) < 0 ? 99 : order.indexOf(a.id)) - (order.indexOf(b.id) < 0 ? 99 : order.indexOf(b.id)));
  for (const c of pool){
    for (const k of (c.keywords || [])){
      if (norm(k.text) !== q) continue;
      const byLoc = k.locs.find(l => snap.googleLoc && l.label && norm(snap.googleLoc).indexOf(norm(l.label)) > -1);
      const loc = byLoc || (k.locs.length === 1 ? k.locs[0] : null);
      return {cid: c.id, client: c.name, kid: k.id, kw: k.text, lid: loc ? loc.id : null, loc: loc ? loc.label : '', ll: loc && loc.lat != null ? [loc.lat, loc.lng] : null,
        exact: exact(k.text) === exact(snap.q), locSure: !!loc, locs: k.locs.length};
    }
  }
  return null;
}

/* Sends a saved page into the EDGE tool for its keyword: the tool matches
   and saves it with EDGE_chromeRecord, exactly like one of its own Chrome
   checks, so the row gets the rank, history and the "view the search" page. */
async function linkInTool(snap){
  const sg = snap.suggest;
  if (!sg || !sg.lid) return {ok: false, error: 'no keyword'};
  const [tab] = await chrome.tabs.query({url: 'https://seo.edgemarketing.ca/*'});
  if (!tab) return {ok: false, error: 'Open seo.edgemarketing.ca to link it.'};
  const page = {organic: snap.organic, pack: snap.pack, paa: snap.paa, rel: snap.rel, ads: snap.ads, chips: snap.chips, ai: snap.ai, pages: snap.page, exhausted: !snap.next};
  try{
    const [r] = await chrome.scripting.executeScript({target: {tabId: tab.id}, world: 'MAIN', args: [sg.cid, sg.kid, sg.lid, page],
      func: async (cid, kid, lid, page) => {
        if (typeof window.EDGE_chromeRecord !== 'function') return {status: 'error', error: 'The EDGE tool isn\u2019t ready (signed out?).'};
        try{ return await window.EDGE_chromeRecord(cid, kid, lid, page); }catch(e){ return {status: 'error', error: String(e && e.message || e)}; }
      }});
    const res = r && r.result;
    if (res && res.status === 'ok') return {ok: true, rank: res.rank, mapPack: res.mapPack || null};
    return {ok: false, error: (res && res.error) || 'The tool didn\u2019t accept it.'};
  }catch(e){ return {ok: false, error: String(e && e.message || e)}; }
}

async function saveSnapshot(tab){
  if (!tab || !isSerp(tab.url)) return {ok: false, error: 'Open a Google search results page first.'};
  await refreshClients();
  const {clients = [], activeId = null} = await chrome.storage.local.get(['clients', 'activeId']);
  const active = clients.find(c => c.id === activeId) || null;
  const lookFor = active ? [active] : clients;
  let res;
  try{
    const [r] = await chrome.scripting.executeScript({target: {tabId: tab.id}, func: readGooglePage, args: [lookFor]});
    res = r && r.result;
  }catch(e){ return {ok: false, error: 'Couldn’t read this page: ' + (e && e.message || e)}; }
  if (!res) return {ok: false, error: 'Couldn’t read this page.'};
  if (res.blocked) return {ok: false, error: 'Google is showing a check page. Solve it yourself, then save again.'};
  if (!res.organic.length && !res.pack.length) return {ok: false, error: 'No results found on this page.'};
  await sleep(200);
  let shot = null;
  try{ shot = await chrome.tabs.captureVisibleTab(tab.windowId, {format: 'jpeg', quality: 62}); }catch(e){}
  const snap = Object.assign({id: 'snap-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6), v: 1, capturedAt: Date.now(), url: tab.url, shot, linked: null}, res);
  snap.forClient = active ? {id: active.id, name: active.name} : null;
  snap.suggest = suggestLink(snap, lookFor);
  /* Straight into the tool when the search is one of the open client's
     keywords, letter for letter, and the client is on this page. A page
     without them is kept here but never replaces the keyword's rank. */
  const web0 = (res.hits || []).find(h => h.kind === 'web');
  let autoLink = null;
  if (active && snap.suggest && snap.suggest.exact){
    if (!web0) autoLink = {ok: false, why: 'client not on this page, so the keyword\u2019s rank was left alone'};
    else if (!snap.suggest.locSure) autoLink = {ok: false, why: 'this keyword is tracked in ' + snap.suggest.locs + ' locations and Google\u2019s location didn\u2019t say which'};
    else {
      const r = await linkInTool(snap);
      autoLink = r.ok ? {ok: true, rank: r.rank} : {ok: false, why: r.error};
      if (r.ok) snap.linked = {cid: snap.suggest.cid, kid: snap.suggest.kid, lid: snap.suggest.lid, rank: r.rank, at: Date.now(), auto: true};
    }
  }
  snap.autoLink = autoLink;
  const {snaps = []} = await chrome.storage.local.get('snaps');
  snaps.unshift(snap);
  await chrome.storage.local.set({snaps});
  const web = (res.hits || []).find(h => h.kind === 'web');
  chrome.action.setBadgeBackgroundColor({color: web ? '#0f7a58' : '#666'});
  chrome.action.setBadgeText({text: web ? '#' + web.pos : 'ok'});
  setTimeout(() => chrome.action.setBadgeText({text: ''}), 4000);
  return {ok: true, id: snap.id, autoLink, forClient: snap.forClient, aiHits: res.aiHits, q: res.q, page: res.page, hits: res.hits, suggest: snap.suggest, neutral: res.neutral, pinned: res.pinned, googleLoc: res.googleLoc};
}

/* The saved page in the EDGE tool's own shape (loc.snap, version 4), so the
   tool draws it as its mini Google page with every link live. */
function toToolSnap(s, client){
  /* The map centres on the keyword's location in the tool, when there is one. */
  const ll = s.suggest && Array.isArray(s.suggest.ll) ? [+Number(s.suggest.ll[0]).toFixed(5), +Number(s.suggest.ll[1]).toFixed(5)] : null;
  const host = u => { try{ return new URL(/^https?:/.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, '').toLowerCase(); }catch(e){ return ''; } };
  const bare = d => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
  const norm = x => String(x || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
  const doms = client ? [bare(client.website)].concat((client.domains || []).map(bare)).filter(d => d && d.indexOf('.') > 0) : [];
  const names = client ? [client.name].concat(client.names || []).map(norm).filter(n => n.length > 3) : [];
  const mineUrl = u => { const h = host(u); return !!h && doms.some(d => h === d || h.endsWith('.' + d)); };
  const mineName = t => { const n = norm(t); return !!n && names.some(nm => n === nm || n.indexOf(nm) === 0); };
  const short = u => String(u || '').replace(/^[a-z]+:\/\//i, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/$/, '');
  const rows = (s.organic || []).slice(0, 14).map(r => [r.pos, short(r.url).slice(0, 120), mineUrl(r.url) ? 1 : 0, String(r.title || '').slice(0, 90), String(r.snippet || '').slice(0, 170),
    String(r.site || '').slice(0, 40), String(r.crumb || '').slice(0, 90), (r.hl || []).slice(0, 5), String(r.date || '').slice(0, 20), (r.links || []).slice(0, 4)]);
  const p1 = s.page === 1;
  const pack = p1 && s.pack && s.pack.length ? s.pack.map((x, i) => [i + 1, String(x.title || '').slice(0, 60), (x.url && mineUrl(x.url)) || mineName(x.title) ? 1 : 0, String(x.desc || '').slice(0, 140), '',
    x.rating != null ? x.rating : null, x.votes != null ? x.votes : null, String(x.url || '').slice(0, 120), String(x.cid || ''), null, null]) : null;
  const packAbs = pack && s.pack[0].abs != null ? s.pack[0].abs : null;
  const pa = packAbs != null ? (s.organic || []).filter(r => r.abs != null && r.abs < packAbs).length : 0;
  const f = {};
  if (p1){ if (s.ai) f.ai = s.ai; if (s.ads && s.ads.length) f.ads = s.ads; if (s.chips && s.chips.length) f.chips = s.chips; }
  if (s.rel && s.rel.length) f.rel = s.rel;
  return {v: 4, src: 'chrome', f, gl: String(s.gl || 'ca').toLowerCase(), at: s.capturedAt, n: (s.organic || []).length, p: s.page, r: rows, m: pack, pa, ll, qa: p1 ? (s.paa || []).slice(0, 4) : []};
}

/* Opens a saved page in the EDGE tool's "view the search" window, for the
   client it was saved for. */
async function previewInTool(id){
  const {snaps = [], clients = []} = await chrome.storage.local.get(['snaps', 'clients']);
  const s = snaps.find(x => x.id === id); if (!s) return {ok: false, error: 'That saved page is gone.'};
  const client = clients.find(c => c.id === (s.forClient && s.forClient.id)) || clients.find(c => c.id === (s.suggest && s.suggest.cid)) || null;
  const snap = toToolSnap(s, client);
  const mine = snap.r.find(r => r[2] === 1);
  let [tab] = await chrome.tabs.query({url: 'https://seo.edgemarketing.ca/*'});
  if (!tab){ tab = await chrome.tabs.create({url: 'https://seo.edgemarketing.ca/'}); await sleep(6000); }
  await chrome.tabs.update(tab.id, {active: true}); await chrome.windows.update(tab.windowId, {focused: true});
  const [r] = await chrome.scripting.executeScript({target: {tabId: tab.id}, world: 'MAIN', args: [snap, mine ? mine[0] : 0, s.q, s.suggest ? s.suggest.loc : '', client ? {name: client.name, website: client.website} : {name: ''}, s.url],
    func: (snap, rank, q, label, c, url) => { if (typeof window.seoOpenSnapshot !== 'function') return 'not ready'; window.seoOpenSnapshot({snap, rank, label}, {text: q}, c, url); return 'ok'; }});
  return r && r.result === 'ok' ? {ok: true} : {ok: false, error: 'The EDGE tool isn\u2019t ready yet. Sign in there and try again.'};
}

chrome.commands.onCommand.addListener(async cmd => {
  if (cmd !== 'save-snapshot') return;
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
  await saveSnapshot(tab);
});
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    if (msg && msg.type === 'save'){ const [tab] = await chrome.tabs.query({active: true, currentWindow: true}); reply(await saveSnapshot(tab)); }
    else if (msg && msg.type === 'refreshClients') reply(await refreshClients());
    else if (msg && msg.type === 'preview') reply(await previewInTool(msg.id));
    else if (msg && msg.type === 'link'){
      const {snaps = []} = await chrome.storage.local.get('snaps'); const s = snaps.find(x => x.id === msg.id);
      if (!s) reply({ok: false, error: 'That saved page is gone.'});
      else { const r = await linkInTool(s); if (r.ok){ s.linked = {cid: s.suggest.cid, kid: s.suggest.kid, lid: s.suggest.lid, rank: r.rank, at: Date.now()}; await chrome.storage.local.set({snaps}); } reply(r); }
    }
    else if (msg && msg.type === 'toolSnap'){ const {snaps = [], clients = []} = await chrome.storage.local.get(['snaps', 'clients']); const s = snaps.find(x => x.id === msg.id); const c = s && clients.find(k => k.id === (s.forClient && s.forClient.id)); reply(s ? toToolSnap(s, c) : null); }
    else reply(null);
  })();
  return true;
});
