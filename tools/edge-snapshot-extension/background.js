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
          return state.seoClients.filter(c => c && !c.archived).map(c => ({
            id: c.id, name: c.name || '', website: c.website || '',
            domains: (c.matchProfile && c.matchProfile.domains) || [],
            names: (c.matchProfile && c.matchProfile.names) || [],
            keywords: (c.keywords || []).map(k => ({id: k.id, text: k.text || '', locs: (k.locations || []).map(l => ({id: l.id, label: l.label || ''}))}))
          }));
        }catch(e){ return null; }
      }});
      if (Array.isArray(result) && result.length){
        await chrome.storage.local.set({clients: result, clientsAt: Date.now()});
        return {ok: true, n: result.length};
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
    hits: hits.map(h => ({kind: h.kind, cid: h.cid, name: h.name, pos: h.pos}))
  };
}

/* Which tracked keyword this search is: same words as one of the client's
   keywords (case, spacing and punctuation ignored). */
function suggestLink(snap, clients){
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const q = norm(snap.q);
  const order = (snap.hits || []).map(h => h.cid);
  const pool = (clients || []).slice().sort((a, b) => (order.indexOf(a.id) < 0 ? 99 : order.indexOf(a.id)) - (order.indexOf(b.id) < 0 ? 99 : order.indexOf(b.id)));
  for (const c of pool){
    for (const k of (c.keywords || [])){
      if (norm(k.text) !== q) continue;
      const loc = k.locs.find(l => snap.googleLoc && norm(snap.googleLoc).indexOf(norm(l.label)) > -1) || k.locs[0] || null;
      return {cid: c.id, client: c.name, kid: k.id, kw: k.text, lid: loc ? loc.id : null, loc: loc ? loc.label : ''};
    }
  }
  return null;
}

async function saveSnapshot(tab){
  if (!tab || !isSerp(tab.url)) return {ok: false, error: 'Open a Google search results page first.'};
  await refreshClients();
  const {clients = []} = await chrome.storage.local.get('clients');
  let res;
  try{
    const [r] = await chrome.scripting.executeScript({target: {tabId: tab.id}, func: readGooglePage, args: [clients]});
    res = r && r.result;
  }catch(e){ return {ok: false, error: 'Couldn’t read this page: ' + (e && e.message || e)}; }
  if (!res) return {ok: false, error: 'Couldn’t read this page.'};
  if (res.blocked) return {ok: false, error: 'Google is showing a check page. Solve it yourself, then save again.'};
  if (!res.organic.length && !res.pack.length) return {ok: false, error: 'No results found on this page.'};
  await sleep(200);
  let shot = null;
  try{ shot = await chrome.tabs.captureVisibleTab(tab.windowId, {format: 'jpeg', quality: 62}); }catch(e){}
  const snap = Object.assign({id: 'snap-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6), v: 1, capturedAt: Date.now(), url: tab.url, shot, linked: null}, res);
  snap.suggest = suggestLink(snap, clients);
  const {snaps = []} = await chrome.storage.local.get('snaps');
  snaps.unshift(snap);
  await chrome.storage.local.set({snaps});
  const web = (res.hits || []).find(h => h.kind === 'web');
  chrome.action.setBadgeBackgroundColor({color: web ? '#0f7a58' : '#666'});
  chrome.action.setBadgeText({text: web ? '#' + web.pos : 'ok'});
  setTimeout(() => chrome.action.setBadgeText({text: ''}), 4000);
  return {ok: true, id: snap.id, q: res.q, page: res.page, hits: res.hits, suggest: snap.suggest, neutral: res.neutral, pinned: res.pinned, googleLoc: res.googleLoc};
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
    else reply(null);
  })();
  return true;
});
