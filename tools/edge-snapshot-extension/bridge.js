/* EDGE Snapshot ↔ the EDGE tool (seo.edgemarketing.ca only).

   Lets the tool tab, or Claude working in it, read the saved Google pages and
   mark them linked once they're attached to a keyword:

     window.postMessage({source: 'edge-tool', type: 'snapshots:list', reqId: 1, withShots: false}, location.origin)
     window.postMessage({source: 'edge-tool', type: 'snapshots:mark', reqId: 2, ids: [...], link: {cid, kid, lid}}, location.origin)

   Answers come back as {source: 'edge-ext', reqId, ...}. */
window.addEventListener('message', async e => {
  if (e.source !== window || !e.data || e.data.source !== 'edge-tool') return;
  const {type, reqId} = e.data;
  const reply = payload => window.postMessage(Object.assign({source: 'edge-ext', reqId}, payload), location.origin);
  try{
    if (type === 'snapshots:list'){
      const {snaps = []} = await chrome.storage.local.get('snaps');
      reply({snaps: snaps.map(s => { const c = Object.assign({}, s); if (!e.data.withShots) delete c.shot; return c; })});
    } else if (type === 'snapshots:mark'){
      const {snaps = []} = await chrome.storage.local.get('snaps');
      const ids = new Set(e.data.ids || []);
      snaps.forEach(s => { if (ids.has(s.id)) s.linked = e.data.link ? Object.assign({at: Date.now()}, e.data.link) : null; });
      await chrome.storage.local.set({snaps});
      reply({ok: true});
    } else if (type === 'snapshots:ping'){
      reply({ok: true, version: chrome.runtime.getManifest().version});
    }
  }catch(err){ reply({error: String(err && err.message || err)}); }
});
document.documentElement.setAttribute('data-edge-snapshot', chrome.runtime.getManifest().version);
