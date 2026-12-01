const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const isSerp = u => { try{ const x = new URL(u); return /(^|\.)google\.(com|ca)$/.test(x.hostname) && x.pathname === '/search'; }catch(e){ return false; } };
const when = t => new Date(t).toLocaleString(undefined, {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});

function status(html, cls){ const s = $('status'); s.innerHTML = html; s.className = cls || ''; s.style.display = 'block'; }

async function paintClients(){
  const {clients = [], clientsAt = 0, activeId = null} = await chrome.storage.local.get(['clients', 'clientsAt', 'activeId']);
  const active = clients.find(c => c.id === activeId);
  $('clients').textContent = !clients.length ? 'no clients yet' : active ? 'Highlighting: ' + active.name : 'all ' + clients.length + ' clients (none open)';
  $('clients').title = clientsAt ? 'Client list read ' + when(clientsAt) : '';
  if (!clients.length) status('Open <b>seo.edgemarketing.ca</b> in a tab (signed in) and press <i>Refresh client list</i>, so your clients can be found and highlighted.', 'warn');
}

async function paintList(){
  const {snaps = []} = await chrome.storage.local.get('snaps');
  $('count').textContent = snaps.length ? snaps.length + ' saved · ' + snaps.filter(s => s.linked).length + ' linked' : '';
  if (!snaps.length){ $('list').innerHTML = '<div class="empty">Nothing saved yet.</div>'; return; }
  $('list').innerHTML = snaps.slice(0, 200).map(s => {
    const web = (s.hits || []).find(h => h.kind === 'web'), pack = (s.hits || []).find(h => h.kind === 'pack');
    const who = web ? '<span class="pill hit">★ ' + esc(web.name) + ' #' + web.pos + '</span>' : pack ? '<span class="pill hit">★ ' + esc(pack.name) + ' map #' + pack.pos + '</span>' : '<span class="pill">no client on page</span>';
    const lk = s.linked ? '<span class="pill lk">in EDGE' + (s.linked.rank ? ' #' + s.linked.rank : '') + '</span>' : s.suggest ? '<span class="pill">→ ' + esc(s.suggest.kw) + '</span>' : '<span class="pill">no tracked keyword</span>';
    return '<li><div class="t"><div class="q" title="' + esc(s.q) + '">' + esc(s.q) + '</div><div class="m">' + who + lk + '</div>' +
      '<div class="m">Page ' + s.page + ' · ' + (s.pinned ? 'pinned location' : s.neutral ? 'not personalised' : 'personal view') + (s.googleLoc ? ' · ' + esc(s.googleLoc.slice(0, 40)) : '') + ' · ' + when(s.capturedAt) + '</div></div>' +
      (!s.linked && s.suggest && s.suggest.lid ? '<button data-link="' + s.id + '" title="Send the rank and this page to the keyword in the EDGE tool">Link</button>' : '') +
      '<button data-prev="' + s.id + '" title="Open it in the EDGE tool as the mini Google page, links live">Preview</button>' + (s.shot ? '<button data-shot="' + s.id + '" title="The screenshot taken when you saved it">Shot</button>' : '') + '<button data-del="' + s.id + '" title="Delete">✕</button></li>';
  }).join('');
}

$('list').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const {snaps = []} = await chrome.storage.local.get('snaps');
  if (b.dataset.link){
    const s = snaps.find(x => x.id === b.dataset.link);
    const here = s && (s.hits || []).some(h => h.kind === 'web');
    if (!here && !confirm('Your client isn’t on this page, so linking it saves “' + (s && s.suggest ? s.suggest.kw : '') + '” as not found on the pages read (replacing its current rank). Link it anyway?')) return;
    b.textContent = '…';
    const r = await chrome.runtime.sendMessage({type: 'link', id: b.dataset.link});
    if (r && r.ok) status('Linked to “' + esc(s.suggest.kw) + '” in EDGE' + (r.rank ? ': #' + r.rank : ': not found on this page') + '.', 'ok');
    else status(esc((r && r.error) || 'Couldn’t link it.'), 'err');
    paintList(); return;
  }
  if (b.dataset.prev){
    b.textContent = '…';
    const r = await chrome.runtime.sendMessage({type: 'preview', id: b.dataset.prev});
    b.textContent = 'Preview';
    if (!r || !r.ok) status(esc((r && r.error) || 'Couldn’t open the preview.'), 'err');
    return;
  }
  if (b.dataset.shot){
    const s = snaps.find(x => x.id === b.dataset.shot); if (!s || !s.shot) return;
    const w = window.open(); if (w){ w.document.title = s.q + ' · page ' + s.page; w.document.body.style.margin = '0'; const img = w.document.createElement('img'); img.src = s.shot; img.style.maxWidth = '100%'; w.document.body.appendChild(img); }
  } else if (b.dataset.del){
    const s = snaps.find(x => x.id === b.dataset.del);
    if (s && !s.linked && !confirm('Delete the saved page for “' + s.q + '”? It hasn’t been linked to a keyword yet.')) return;
    await chrome.storage.local.set({snaps: snaps.filter(x => x.id !== b.dataset.del)}); paintList();
  }
});

$('save').addEventListener('click', async () => {
  $('save').disabled = true; $('save').textContent = 'Saving…';
  const r = await chrome.runtime.sendMessage({type: 'save'});
  $('save').disabled = false; $('save').textContent = 'Save this Google page';
  if (!r || !r.ok){ status(esc((r && r.error) || 'Couldn’t save this page.'), 'err'); return; }
  const web = (r.hits || []).find(h => h.kind === 'web'), pack = (r.hits || []).find(h => h.kind === 'pack');
  let msg = 'Saved <b>' + esc(r.q) + '</b>, page ' + r.page + (r.forClient ? ' for <b>' + esc(r.forClient.name) + '</b>' : '') + '.<br>';
  msg += web ? '★ <b>' + esc(web.name) + '</b> found at <b>#' + web.pos + '</b> and highlighted.' : pack ? '★ <b>' + esc(pack.name) + '</b> is in the map pack (#' + pack.pos + ') but not in the website results on this page.' : 'None of your clients are on this page. If they’re further down, open the next page and save that one.';
  const ai = (r.aiHits || [])[0];
  if (ai) msg += '<br>AI Overview: ' + (ai.named ? 'mentions ' + esc(ai.name) : '') + (ai.named && ai.cited ? ' and ' : '') + (ai.cited ? 'cites their site' : '') + ' (highlighted).';
  if (r.autoLink && r.autoLink.ok) msg += '<br><b>✓ Sent to EDGE:</b> “' + esc(r.suggest.kw) + '”' + (r.suggest.loc ? ' · ' + esc(r.suggest.loc) : '') + ' is now <b>#' + r.autoLink.rank + '</b> with this page as its “view the search”.';
  else if (r.autoLink) msg += '<br>Not sent to EDGE: ' + esc(r.autoLink.why) + '.';
  else if (r.suggest) msg += '<br>Close to tracked keyword “' + esc(r.suggest.kw) + '” but not the same words, so it wasn’t sent. Use <i>Link</i> below if it’s the same search.';
  else if (r.forClient) msg += '<br>Not one of ' + esc(r.forClient.name) + '’s tracked keywords, so it’s only saved here.';
  if (r.googleLoc) msg += '<br><small>Google’s location: <b>' + esc(r.googleLoc) + '</b>' + (r.suggest && r.suggest.loc && r.googleLoc.toLowerCase().indexOf(r.suggest.loc.toLowerCase()) < 0 ? ' (not ' + esc(r.suggest.loc) + '; Google’s “Next” link drops the tool’s pinned location, so open deeper pages from the tool’s “See on Google” link instead)' : '') + '</small>';
  if (!r.neutral && !r.pinned) msg += '<br><small>This is your personal Google view (your history counts). For the neutral view, search from the tool’s “See on Google” link or an Incognito window.</small>';
  status(msg + '<div class="row"><button id="prevNow">Preview in EDGE</button></div>', web ? 'ok' : 'warn');
  $('prevNow').onclick = () => chrome.runtime.sendMessage({type: 'preview', id: r.id}).then(x => { if (!x || !x.ok) status(esc((x && x.error) || 'Couldn’t open the preview.'), 'err'); });
  paintList();
});

$('export').addEventListener('click', async () => {
  const all = await chrome.storage.local.get(['snaps', 'clients']);
  const blob = new Blob([JSON.stringify({exportedAt: Date.now(), snaps: all.snaps || []}, null, 1)], {type: 'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'edge-snapshots-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
});
$('refresh').addEventListener('click', async () => {
  $('refresh').textContent = 'Reading…';
  const r = await chrome.runtime.sendMessage({type: 'refreshClients'});
  $('refresh').textContent = 'Refresh client list';
  if (r && r.ok) status('Read ' + r.n + ' clients from the EDGE tool.', 'ok');
  else status('Couldn’t read the client list. Open <b>seo.edgemarketing.ca</b> in a tab, sign in, then try again.', 'err');
  paintClients();
});

(async () => {
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
  const ok = tab && isSerp(tab.url);
  $('save').disabled = !ok;
  if (!ok) $('tip').textContent = 'Open a Google search results page to save it.';
  chrome.runtime.sendMessage({type: 'refreshClients'}).then(paintClients);
  paintClients(); paintList();
})();
