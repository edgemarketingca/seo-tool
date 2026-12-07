/* ==========================================================================
   CREATIVE VIEW: how an ad or post plan looks, for the team and the client.

   One renderer, used in two places so they can never drift apart:
     creative.js   the studio inside the tool (live preview while typing)
     approve.html  the link the client opens (outside the tool, no sign-in)

   The look follows EDGE's ad-copy dossier (the Electrogas HyperSight page):
   a green header band with the project strip, then one card per ad with its
   copy, then targeting and budget, the timeline and what's needed from the
   client.

   A plan ("doc") is plain data:
     {kind: 'google' | 'social_ad' | 'post', title, goal, clientName,
      meta: {contact, objective, duration, budget, date, preparedBy}, docUrl,
      brand: {name, with, domain, handle, avatar},
      items: [{id, name, network, networks, objective, format, cta, imageHeadline, visual,
               primary, headlines[], descriptions[], destination, path1, path2,
               sitelinks[], callouts[], hashtags, when, images[], note}],
      targeting: {sets: [{name, pct, desc, money[]}], boxes: [{l, t}], geo[], demo[], detailed[]},
      timeline: [{when, what}], needed: {title, due, items: [{t, d}]}}
   Images are ids; the caller passes img(id) -> a URL (or '').

   window.CRV = {NETS, LIMITS, css, kicker, header, content, previews, preview, footer, limitFor, counts}
   ========================================================================== */
(function () {
'use strict';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const safeUrl = u => /^https?:\/\//i.test(String(u || '')) ? String(u) : (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(String(u || '')) ? 'https://' + u : '');
const dom = u => String(u || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0];
const arr = v => Array.isArray(v) ? v.filter(x => x != null && String(x).trim() !== '') : [];

/* The networks a plan can use, and where a paid one is bought. */
const NETS = {
  meta: {l: 'Facebook & Instagram', short: 'Meta', c: '#1877F2', paid: true},
  facebook: {l: 'Facebook', c: '#1877F2'},
  instagram: {l: 'Instagram', c: '#E1306C'},
  youtube: {l: 'YouTube', c: '#FF0000', paid: true},
  linkedin: {l: 'LinkedIn', c: '#0A66C2', paid: true},
  x: {l: 'X', c: '#111111', paid: true},
  google: {l: 'Google Search', c: '#4285F4', paid: true}
};
/* Character limits the platforms show before cutting text off (the counters turn orange past them). */
const LIMITS = {
  google: {headlines: 30, descriptions: 90, path: 15, maxHeadlines: 15, maxDescriptions: 4},
  meta: {primary: 125, headlines: 40, descriptions: 30},
  youtube: {primary: 0, headlines: 30, longHeadline: 90, descriptions: 90},
  linkedin: {primary: 150, headlines: 70, descriptions: 100},
  x: {primary: 280, headlines: 70},
  post: {facebook: 480, instagram: 2200, linkedin: 3000, x: 280, youtube: 5000}
};
const limitFor = (net, field) => ((LIMITS[net] || {})[field]) || 0;
const counts = (txt, lim) => { const n = String(txt || '').length; return '<span class="crv-n' + (lim && n > lim ? ' over' : '') + '"' + (lim ? ' title="The platform shows about ' + lim + ' characters"' : '') + '>' + n + (lim ? '/' + lim : '') + '</span>'; };

/* ---------- little icons (inline SVG, no fonts needed) ---------- */
const I = {
  globe: '<svg viewBox="0 0 16 16" width="11" height="11"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M1.5 8h13M8 1.5c2 2 2 11 0 13M8 1.5c-2 2-2 11 0 13" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>',
  like: '<svg viewBox="0 0 20 20" width="16" height="16"><path d="M6 9v8H3V9h3zm2 8V9l3-6c1.2 0 2 .9 2 2l-.5 3H17a1.6 1.6 0 0 1 1.6 1.9l-1.2 5.6A1.6 1.6 0 0 1 15.8 17H8z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  comment: '<svg viewBox="0 0 20 20" width="16" height="16"><path d="M3 4h14v9H8l-4 3v-3H3z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  share: '<svg viewBox="0 0 20 20" width="16" height="16"><path d="M11 4l6 6-6 6v-3.5C7 12.5 4.5 14 3 16c.5-4.5 3-8 8-8.5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  heart: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 20s-7.5-4.6-9.3-9.1C1.4 7.6 3.6 4.5 7 4.5c2 0 3.3 1.1 5 3 1.7-1.9 3-3 5-3 3.4 0 5.6 3.1 4.3 6.4C19.5 15.4 12 20 12 20z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  bubble: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M20.5 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-4.9A8.5 8.5 0 1 1 20.5 12z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  send: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  save: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M6 3h12v18l-6-4-6 4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  dots: '<svg viewBox="0 0 20 20" width="18" height="18"><circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="16" cy="10" r="1.6"/></svg>',
  play: '<svg viewBox="0 0 24 24" width="38" height="38"><circle cx="12" cy="12" r="11" fill="rgba(0,0,0,.55)"/><path d="M10 8l6 4-6 4z" fill="#fff"/></svg>',
  chev: '<svg viewBox="0 0 16 16" width="12" height="12"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  repost: '<svg viewBox="0 0 24 24" width="17" height="17"><path d="M7 7h11l-3-3M17 17H6l3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  bars: '<svg viewBox="0 0 24 24" width="17" height="17"><path d="M5 20V10M12 20V4M19 20v-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
};

/* ---------- pieces ---------- */
const kindLabel = doc => doc.kind === 'google' ? 'Google Ads copy' : doc.kind === 'post' ? 'Social posts' : (() => {
  const nets = Array.from(new Set((doc.items || []).map(i => i.network || 'meta')));
  return (nets.length === 1 ? (NETS[nets[0]] || NETS.meta).short || (NETS[nets[0]] || {}).l : 'Social') + ' ad copy';
})();
const kicker = doc => (doc.clientName ? doc.clientName + ' · ' : '') + kindLabel(doc);
const initials = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
const avatar = (doc, o) => { const u = o.img(doc.brand && doc.brand.avatar); const b = (doc.brand && doc.brand.name) || doc.clientName || '';
  return '<span class="crv-av">' + (u ? '<img alt="" src="' + esc(u) + '">' : esc(initials(b))) + '</span>'; };
const brandName = doc => (doc.brand && doc.brand.name) || doc.clientName || 'Your page';
const handleOf = doc => { const h = (doc.brand && doc.brand.handle) || brandName(doc); return '@' + String(h).replace(/^@/, '').replace(/\s+/g, '').toLowerCase(); };
const domainOf = (doc, item) => dom(item.destination) || (doc.brand && doc.brand.domain) || '';
const para = t => esc(t).replace(/\n/g, '<br>');

/* The creative: the first image, or the planned visual with its headline on the green panel. */
function creative(item, o, ratio, cls){
  const imgs = arr(item.images), u = imgs.length ? o.img(imgs[0]) : '';
  const slot = o.edit ? ' data-crslot="' + esc(item.id) + '" tabindex="0" title="Click, drop or paste an image to use here"' : '';
  const video = /video/i.test(item.format || '');
  return '<div class="crv-img ' + (u ? 'has ' : '') + (cls || '') + '" style="aspect-ratio:' + (ratio || '1/1') + '"' + slot + '>' +
    (u ? '<img alt="" src="' + esc(u) + '">' : '') +
    (!u && item.visual ? '<span class="crv-vis">' + esc(item.visual) + '</span>' : '') +
    (!u ? '<span class="crv-ov">' + esc(item.imageHeadline || item.name || '') + '</span>' : '') +
    (video ? '<span class="crv-play">' + I.play + '</span>' : '') +
    (imgs.length > 1 ? '<span class="crv-count">1 / ' + imgs.length + '</span>' : '') +
    (o.edit ? '<span class="crv-drop">' + (u ? 'Replace image' : 'Add image') + '</span>' : '') + '</div>';
}

/* ---------- previews: what each placement looks like ---------- */
function pvFacebook(doc, item, o, sponsored){
  const h = arr(item.headlines)[0] || '', d = arr(item.descriptions)[0] || '';
  return '<div class="crv-pv fb"><div class="crv-pvh">' + avatar(doc, o) + '<div><b>' + esc(brandName(doc)) + (doc.brand && doc.brand.with ? ' <span class="crv-with">' + esc(doc.brand.with) + '</span>' : '') + '</b><small>' + (sponsored ? 'Sponsored' : esc(item.when || 'Just now')) + ' · ' + I.globe + '</small></div><span class="crv-dots">' + I.dots + '</span></div>' +
    '<p class="crv-txt clamp">' + para(item.primary) + (item.hashtags ? '<span class="crv-tags"> ' + esc(item.hashtags) + '</span>' : '') + '</p>' +
    creative(item, o, sponsored ? '1/1' : '4/5') +
    (sponsored ? '<div class="crv-fbfoot"><div><small>' + esc(domainOf(doc, item)) + '</small><b>' + esc(h) + '</b>' + (d ? '<span>' + esc(d) + '</span>' : '') + '</div>' + (item.cta ? '<span class="crv-cta">' + esc(item.cta) + '</span>' : '') + '</div>' : '') +
    '<div class="crv-fbact"><span>' + I.like + 'Like</span><span>' + I.comment + 'Comment</span><span>' + I.share + 'Share</span></div></div>';
}
function pvInstagram(doc, item, o, sponsored){
  return '<div class="crv-pv ig"><div class="crv-pvh">' + avatar(doc, o) + '<div><b>' + esc(handleOf(doc).slice(1)) + '</b><small>' + (sponsored ? 'Sponsored' : '') + '</small></div><span class="crv-dots">' + I.dots + '</span></div>' +
    creative(item, o, sponsored ? '1/1' : '4/5') +
    (sponsored && item.cta ? '<div class="crv-igcta">' + esc(item.cta) + I.chev + '</div>' : '') +
    '<div class="crv-igact"><span>' + I.heart + I.bubble + I.send + '</span><span>' + I.save + '</span></div>' +
    '<p class="crv-txt clamp"><b>' + esc(handleOf(doc).slice(1)) + '</b> ' + para(item.primary) + (item.hashtags ? ' <span class="crv-tags">' + esc(item.hashtags) + '</span>' : '') + '</p></div>';
}
function pvLinkedin(doc, item, o, sponsored){
  const h = arr(item.headlines)[0] || '';
  return '<div class="crv-pv li"><div class="crv-pvh">' + avatar(doc, o) + '<div><b>' + esc(brandName(doc)) + '</b><small>' + (sponsored ? 'Promoted' : esc(item.when || '1h') + ' · ' + I.globe) + '</small></div><span class="crv-dots">' + I.dots + '</span></div>' +
    '<p class="crv-txt clamp">' + para(item.primary) + (item.hashtags ? ' <span class="crv-tags">' + esc(item.hashtags) + '</span>' : '') + '</p>' +
    creative(item, o, '1.91/1') +
    (sponsored || h ? '<div class="crv-lifoot"><div><b>' + esc(h) + '</b><small>' + esc(domainOf(doc, item)) + '</small></div>' + (sponsored && item.cta ? '<span class="crv-cta li">' + esc(item.cta) + '</span>' : '') + '</div>' : '') +
    '<div class="crv-fbact"><span>' + I.like + 'Like</span><span>' + I.comment + 'Comment</span><span>' + I.repost + 'Repost</span><span>' + I.send.replace(/22/g, '16') + 'Send</span></div></div>';
}
function pvX(doc, item, o, sponsored){
  const h = arr(item.headlines)[0] || '';
  return '<div class="crv-pv xx"><div class="crv-xrow">' + avatar(doc, o) + '<div class="crv-xbody"><div class="crv-xh"><b>' + esc(brandName(doc)) + '</b> <small>' + esc(handleOf(doc)) + (sponsored ? '' : ' · ' + esc(item.when || '1h')) + '</small></div>' +
    '<p class="crv-txt">' + para(item.primary) + (item.hashtags ? ' <span class="crv-tags">' + esc(item.hashtags) + '</span>' : '') + '</p>' +
    '<div class="crv-xcard">' + creative(item, o, '1.91/1') + (domainOf(doc, item) || h ? '<div class="crv-xdom">' + (h ? '<b>' + esc(h) + '</b>' : '') + '<small>From ' + esc(domainOf(doc, item)) + '</small></div>' : '') + '</div>' +
    '<div class="crv-xact"><span>' + I.comment + '</span><span>' + I.repost + '</span><span>' + I.heart.replace(/22/g, '17') + '</span><span>' + I.bars + '</span></div>' +
    (sponsored ? '<small class="crv-xad">Ad</small>' : '') + '</div></div></div>';
}
function pvYoutube(doc, item, o, sponsored){
  const h = arr(item.headlines)[0] || item.name || '', d = arr(item.descriptions)[0] || '';
  return '<div class="crv-pv yt">' + creative(Object.assign({}, item, {format: 'Video'}), o, '16/9') +
    '<div class="crv-ytrow">' + avatar(doc, o) + '<div><b>' + esc(sponsored ? h : (item.name || h)) + '</b><small>' + (sponsored ? '<span class="crv-adb">Sponsored</span> ' : '') + esc(brandName(doc)) + (sponsored ? '' : ' · ' + esc(item.when || 'New')) + '</small>' + (d ? '<span class="crv-ytd">' + esc(d) + '</span>' : (!sponsored && item.primary ? '<span class="crv-ytd">' + esc(String(item.primary).slice(0, 140)) + '</span>' : '')) + '</div></div>' +
    (sponsored && item.cta ? '<div class="crv-ytcta">' + esc(item.cta) + '</div>' : '') + '</div>';
}
function pvGoogle(doc, item, o, n){
  const H = arr(item.headlines), D = arr(item.descriptions), d = domainOf(doc, item) || 'example.com';
  const pick = (list, k, off) => { const out = []; for (let i = 0; i < k && list.length; i++) out.push(list[(i + off) % list.length]); return Array.from(new Set(out)); };
  const combos = [];
  for (let c = 0; c < (n || 2); c++) combos.push({h: pick(H, 3, c * 3), d: pick(D, 2, c * 2)});
  const path = [item.path1, item.path2].filter(Boolean).map(p => String(p).replace(/^\/+/, '')).join(' › ');
  return combos.map((cb, ci) => '<div class="crv-pv gg"><div class="crv-ggtop"><span class="crv-ggfav">' + esc(initials(brandName(doc)).charAt(0)) + '</span><div><b>' + esc(brandName(doc)) + '</b><small>' + esc(d) + (path ? ' › ' + esc(path) : '') + '</small></div></div>' +
    '<small class="crv-ggsp">Sponsored</small>' +
    '<a class="crv-ggh">' + (cb.h.length ? cb.h.map(esc).join(' | ') : '<i>Headlines go here</i>') + '</a>' +
    '<p class="crv-ggd">' + (cb.d.length ? cb.d.map(esc).join(' ') : '<i>Descriptions go here</i>') + '</p>' +
    (ci === 0 && arr(item.sitelinks).length ? '<div class="crv-ggsl">' + arr(item.sitelinks).slice(0, 4).map(s => '<a>' + esc(String(s).split('|')[0].trim()) + '</a>').join('') + '</div>' : '') +
    (ci === 0 && arr(item.callouts).length ? '<p class="crv-ggco">' + arr(item.callouts).slice(0, 4).map(esc).join(' · ') + '</p>' : '') + '</div>').join('');
}
/* Every placement an item will show in. */
function placements(doc, item){
  if (doc.kind === 'google') return [['google', 'Google search results']];
  if (doc.kind === 'post') return arr(item.networks).length ? arr(item.networks).map(n => [n, (NETS[n] || {l: n}).l]) : [['facebook', 'Facebook']];
  const n = item.network || 'meta';
  return n === 'meta' ? [['facebook', 'Facebook feed'], ['instagram', 'Instagram feed']] : [[n, (NETS[n] || {l: n}).l + ' feed']];
}
function preview(doc, item, o, net){
  const sp = doc.kind !== 'post';
  if (net === 'google') return pvGoogle(doc, item, o, o.combos || 2);
  if (net === 'instagram') return pvInstagram(doc, item, o, sp);
  if (net === 'linkedin') return pvLinkedin(doc, item, o, sp);
  if (net === 'x') return pvX(doc, item, o, sp);
  if (net === 'youtube') return pvYoutube(doc, item, o, sp);
  return pvFacebook(doc, item, o, sp);
}

/* ---------- the plan, as a page ---------- */
function header(doc, o){
  const m = doc.meta || {};
  const cells = [['Client', m.contact || doc.clientName], ['Objective', m.objective], [doc.kind === 'post' ? 'Posting window' : 'Duration', m.duration], ['Budget', doc.kind === 'post' ? '' : m.budget], ['Date', m.date], ['Prepared by', m.preparedBy]].filter(c => c[1]);
  return '<header class="crv-band crv-top"><div class="crv-wrap">' +
    '<div class="crv-topbar"><span class="crv-logo">' + (o.logo ? '<img alt="EDGE Marketing &amp; Design" src="' + esc(o.logo) + '">' : '<b>EDGE</b> Marketing &amp; Design') + '</span>' + (o.status ? '<span class="crv-status">' + o.status + '</span>' : '') + '</div>' +
    '<p class="crv-kicker">' + esc(kicker(doc)) + '</p><h1>' + esc(doc.title || 'Untitled plan') + '</h1>' + (doc.goal ? '<p class="crv-sub">' + para(doc.goal) + '</p>' : '') +
    (cells.length ? '<div class="crv-meta">' + cells.map(c => '<div><p class="crv-lbl">' + esc(c[0]) + '</p><p>' + esc(c[1]) + '</p></div>').join('') + '</div>' : '') + '</div></header>';
}
const itemWord = doc => doc.kind === 'post' ? 'Post' : 'Ad';
function chips(doc, item){
  const c = [];
  if (doc.kind === 'post') arr(item.networks).forEach(n => c.push((NETS[n] || {l: n}).l));
  else if (doc.kind === 'social_ad') c.push((NETS[item.network || 'meta'] || NETS.meta).l);
  if (item.objective) c.push(item.objective);
  if (item.format) c.push(item.format);
  if (item.cta) c.push('CTA: ' + item.cta);
  if (item.when) c.push(item.when);
  return c.map(x => '<span class="crv-chip">' + esc(x) + '</span>').join('');
}
/* Content tab: the copy, block by block (the client reads and approves the words). */
function contentItem(doc, item, i, o){
  const net = doc.kind === 'google' ? 'google' : doc.kind === 'post' ? 'post' : (item.network || 'meta');
  const L = LIMITS[net] || {};
  const list = (lbl, xs, lim) => xs.length ? '<div class="crv-blk"><p class="crv-lbl">' + esc(lbl) + ' (' + xs.length + ')</p><ul class="crv-hl">' + xs.map(x => '<li>' + esc(x) + counts(x, lim) + '</li>').join('') + '</ul></div>' : '';
  const imgs = arr(item.images).map(id => o.img(id)).filter(Boolean);
  let body = '';
  if (doc.kind === 'google'){
    body = list('Headlines', arr(item.headlines), L.headlines) + list('Descriptions', arr(item.descriptions), L.descriptions) +
      (item.path1 || item.path2 ? '<div class="crv-blk"><p class="crv-lbl">Display path</p><p>' + esc(domainOf(doc, item)) + '/' + esc([item.path1, item.path2].filter(Boolean).join('/')) + '</p></div>' : '') +
      list('Sitelinks', arr(item.sitelinks).map(s => String(s).split('|')[0].trim()), 25) + list('Callouts', arr(item.callouts), 25);
  } else {
    if (item.imageHeadline) body += '<div class="crv-blk"><p class="crv-lbl">Image headline</p><h3 class="crv-ih">' + esc(item.imageHeadline) + '</h3></div>';
    if (item.primary) body += '<div class="crv-blk crv-primary"><p class="crv-lbl">' + (doc.kind === 'post' ? 'Caption' : 'Primary text') + ' ' + counts(item.primary, doc.kind === 'post' ? Math.min.apply(null, arr(item.networks).map(n => LIMITS.post[n] || 5000).concat([5000])) : L.primary) + '</p><p>' + para(item.primary) + '</p></div>';
    if (item.hashtags) body += '<div class="crv-blk"><p class="crv-lbl">Hashtags</p><p class="crv-tags">' + esc(item.hashtags) + '</p></div>';
    body += list('Headlines', arr(item.headlines), L.headlines) + list('Descriptions', arr(item.descriptions), L.descriptions);
    if (item.visual) body += '<div class="crv-blk"><p class="crv-lbl">Visual</p><p>' + esc(item.visual) + '</p></div>';
  }
  if (safeUrl(item.destination)) body += '<div class="crv-blk"><p class="crv-lbl">Destination</p><a class="crv-dest" href="' + esc(safeUrl(item.destination)) + '" target="_blank" rel="noopener">' + esc(String(item.destination).replace(/^https?:\/\//, '')) + '</a></div>';
  return '<article class="crv-ad" id="item-' + (i + 1) + '"><div class="crv-adhead"><span class="crv-num">' + itemWord(doc) + ' ' + (i + 1) + '</span><h3>' + esc(item.name || itemWord(doc) + ' ' + (i + 1)) + '</h3><div class="crv-chips">' + chips(doc, item) + '</div></div>' +
    '<div class="crv-adbody' + (imgs.length ? '' : ' noimg') + '">' + (imgs.length ? '<div class="crv-thumbs">' + imgs.map(u => '<img alt="" src="' + esc(u) + '">').join('') + '</div>' : '') + '<div class="crv-copy">' + (body || '<p class="crv-empty">No copy yet.</p>') + '</div></div>' +
    (item.note ? '<p class="crv-note">' + esc(item.note) + '</p>' : '') + '</article>';
}
function targeting(doc){
  const t = doc.targeting || {}, sets = Array.isArray(t.sets) ? t.sets.filter(s => s && (s.name || s.desc)) : [], boxes = Array.isArray(t.boxes) ? t.boxes.filter(b => b && b.t) : [];
  const cols = [['Geography', arr(t.geo)], ['Demographics', arr(t.demo)], [doc.kind === 'google' ? 'Keyword themes' : 'Detailed targeting', arr(t.detailed)]].filter(c => c[1].length);
  if (doc.kind === 'post' || (!sets.length && !boxes.length && !cols.length)) return '';
  return '<section class="crv-band alt" id="targeting"><div class="crv-wrap"><h2>' + (doc.kind === 'google' ? 'Campaigns and budget' : 'Targeting and budget') + '</h2>' +
    (sets.length ? '<div class="crv-sets">' + sets.map((s, i) => { const p = Math.max(0, Math.min(100, Number(s.pct) || 0)); return '<div class="crv-set' + (i % 2 ? ' warm' : '') + '"><div class="crv-top2"><div><span class="crv-tag">' + (doc.kind === 'google' ? 'Campaign ' : 'Ad set ') + (i + 1) + '</span><h3>' + esc(s.name) + '</h3></div>' + (p ? '<span class="crv-big">' + p + '%</span>' : '') + '</div>' +
      (p ? '<div class="crv-bar"><i style="width:' + p + '%"></i></div>' : '') + (s.desc ? '<p>' + esc(s.desc) + '</p>' : '') + (arr(s.money).length ? '<div class="crv-money">' + arr(s.money).map(x => '<span>' + esc(x) + '</span>').join('') + '</div>' : '') + '</div>'; }).join('') + '</div>' : '') +
    (boxes.length ? '<div class="crv-stats">' + boxes.map(b => '<div class="crv-stat"><p class="crv-lbl">' + esc(b.l) + '</p><p>' + esc(b.t) + '</p></div>').join('') + '</div>' : '') +
    (cols.length ? '<div class="crv-aud">' + cols.map(c => '<div class="crv-box' + (c[1].length > 6 ? ' wide' : '') + '"><p class="crv-lbl">' + esc(c[0]) + '</p><div class="crv-chips">' + c[1].map(x => '<span class="crv-chip">' + esc(x) + '</span>').join('') + '</div></div>').join('') + '</div>' : '') +
    '</div></section>';
}
function timeline(doc){
  const tl = Array.isArray(doc.timeline) ? doc.timeline.filter(r => r && (r.when || r.what)) : [];
  if (!tl.length) return '';
  return '<section class="crv-band" id="timeline"><div class="crv-wrap"><h2>' + (doc.kind === 'post' ? 'Posting schedule' : 'Timeline and optimization') + '</h2><ul class="crv-tl">' + tl.map(r => '<li><b>' + esc(r.when) + '</b><span>' + esc(r.what) + '</span></li>').join('') + '</ul></div></section>';
}
function needed(doc){
  const n = doc.needed || {}, items = Array.isArray(n.items) ? n.items.filter(x => x && (x.t || x.d)) : [];
  if (!items.length) return '';
  return '<section class="crv-band alt" id="needed"><div class="crv-wrap"><div class="crv-needhead"><h2>' + esc(n.title || ('Needed from ' + (doc.clientName || 'you'))) + '</h2>' + (n.due ? '<span class="crv-due">' + esc(n.due) + '</span>' : '') + '</div>' +
    '<ul class="crv-need">' + items.map(x => '<li><div><b>' + esc(x.t) + '</b>' + (x.d ? '<span>' + esc(x.d) + '</span>' : '') + '</div></li>').join('') + '</ul></div></section>';
}
function content(doc, o){
  const items = Array.isArray(doc.items) ? doc.items : [];
  return '<section class="crv-band" id="copy"><div class="crv-wrap narrow"><h2>' + (doc.kind === 'post' ? 'Post copy' : 'Ad copy') + '</h2>' +
    (items.length ? items.map((it, i) => contentItem(doc, it, i, o)).join('') : '<p class="crv-empty">Nothing here yet.</p>') + '</div></section>' + targeting(doc) + timeline(doc) + needed(doc);
}
/* Previews tab: every item in every placement, as people will see it once it's live. */
function previews(doc, o){
  const items = Array.isArray(doc.items) ? doc.items : [];
  return '<section class="crv-band crv-pvband"><div class="crv-wrap"><h2>' + (doc.kind === 'post' ? 'How the posts will look' : 'How the ads will look') + '</h2><p class="crv-pvnote">' +
    (doc.kind === 'google' ? 'Google mixes the headlines and descriptions, so each ad can show in different combinations. Two of them are shown here.' : doc.kind === 'post' ? 'Each post as it will appear on each network it goes to.' : 'Each ad as it will appear in the feed once it is approved and running. Facebook & Instagram ads show on both.') + '</p>' +
    (items.length ? items.map((it, i) => '<div class="crv-pvitem"><div class="crv-pvlbl"><span class="crv-num">' + itemWord(doc) + ' ' + (i + 1) + '</span><b>' + esc(it.name || '') + '</b></div><div class="crv-pvgrid">' +
      placements(doc, it).map(p => '<figure><figcaption>' + esc(p[1]) + '</figcaption>' + preview(doc, it, o, p[0]) + '</figure>').join('') + '</div></div>').join('') : '<p class="crv-empty">Nothing here yet.</p>') + '</div></section>';
}
function footer(doc){
  return '<footer class="crv-band crv-foot"><div class="crv-wrap"><span>Prepared by EDGE Marketing &amp; Design' + (doc.clientName ? ' for ' + esc(doc.clientName) : '') + ((doc.meta || {}).date ? ' · ' + esc(doc.meta.date) : '') + '</span>' +
    (safeUrl(doc.docUrl) ? '<a href="' + esc(safeUrl(doc.docUrl)) + '" target="_blank" rel="noopener">Strategy doc</a>' : '') + '<a href="https://edgemarketing.ca" target="_blank" rel="noopener">edgemarketing.ca</a></div></footer>';
}

/* ---------- styles (scoped to .crv) ---------- */
const css = `
.crv{--orange:#E87722;--green:#004851;--grey:#333F48;--light:#DDE5ED;--panel:#EEF2F6;--card:#fff;--ink:#333F48;--soft:#5b6873;--line:#d5dde4;
  background:#fff;color:var(--ink);font:16px/1.6 "Open Sans",system-ui,-apple-system,"Segoe UI",sans-serif;overflow-x:clip}
.crv *{box-sizing:border-box;min-width:0}
.crv h1,.crv h2,.crv h3,.crv .crv-lbl,.crv .crv-num,.crv .crv-chip,.crv .crv-kicker{font-family:Montserrat,"Segoe UI",system-ui,sans-serif}
.crv h1{font-size:clamp(30px,4.4vw,46px);line-height:1.05;margin:0;color:#fff;font-weight:700;text-wrap:balance}
.crv h2{font-size:clamp(24px,3vw,32px);line-height:1.1;margin:0 0 18px;color:var(--orange);font-weight:700}
.crv h3{font-family:Merriweather,Georgia,serif;font-size:19px;line-height:1.3;margin:0;color:var(--ink)}
.crv .crv-lbl{font-size:13px;color:var(--soft);font-weight:700;margin:0 0 6px;display:flex;align-items:center;gap:8px}
.crv a{color:var(--orange)}
.crv-band{padding:clamp(28px,4vw,56px) max(3vw,16px)}.crv-band.alt{background:var(--panel)}
.crv-wrap{max-width:1180px;margin:0 auto}.crv-wrap.narrow{max-width:1100px}
.crv-top{background:var(--green);color:#fff}
.crv-topbar{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:28px}
.crv-logo{background:#fff;border-radius:10px;padding:10px 14px;display:inline-flex;align-items:center;color:var(--green);font:600 15px Montserrat,sans-serif}
.crv-logo img{height:40px;display:block}
.crv-status{font:600 13px Montserrat,sans-serif;background:rgba(255,255,255,.14);border-radius:999px;padding:6px 12px;color:#fff}
.crv-kicker{font-weight:600;color:var(--light);font-size:15px;margin:0 0 10px}
.crv-sub{color:var(--light);max-width:62ch;margin:14px 0 0}
.crv-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1px;background:rgba(255,255,255,.18);border-radius:12px;overflow:hidden;margin-top:28px}
.crv-meta div{background:#00393f;padding:14px 16px}.crv-meta .crv-lbl{color:#9fc0c4}.crv-meta p{margin:0;color:#fff;font-weight:600}
.crv-ad{background:var(--card);border:1px solid var(--line);border-radius:16px;margin-bottom:28px;overflow:hidden;scroll-margin-top:80px}
.crv-adhead{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding:16px 20px;border-bottom:1px solid var(--line)}
.crv-num{font-weight:700;font-size:14px;background:var(--orange);color:#fff;border-radius:8px;padding:4px 10px;white-space:nowrap}
.crv-adhead h3{flex:1 1 220px}
.crv-chips{display:flex;flex-wrap:wrap;gap:6px}
.crv-chip{font-size:13px;font-weight:600;background:var(--panel);border-radius:999px;padding:3px 10px;white-space:nowrap}
.crv-adbody{display:grid;grid-template-columns:minmax(0,220px) minmax(0,1fr);gap:24px;padding:20px}.crv-adbody.noimg{grid-template-columns:1fr}
.crv-thumbs{display:grid;gap:8px;align-content:start}.crv-thumbs img{width:100%;border-radius:10px;display:block;border:1px solid var(--line)}
.crv-blk{margin-bottom:18px}.crv-blk p{margin:0}
.crv-ih{font-family:Montserrat,sans-serif !important;color:var(--orange) !important}
.crv-primary p{white-space:normal}
.crv-hl{list-style:none;margin:0;padding:0;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.crv-hl li{display:flex;justify-content:space-between;gap:12px;padding:9px 12px;border-top:1px solid var(--line);font-size:15px}.crv-hl li:first-child{border-top:0}
.crv-n{flex:none;font:600 12px Montserrat,sans-serif;color:var(--soft);background:var(--panel);border-radius:999px;padding:2px 8px;align-self:center}.crv-n.over{background:#fde7d5;color:#b54f05}
.crv-dest{word-break:break-all;font-weight:600}
.crv-note{margin:0;padding:12px 20px;background:#fff8f1;border-top:1px solid #f3e0cf;font-size:14px;color:#8a4b17}
.crv-tags{color:#1d6fb8}
.crv-empty{color:var(--soft);font-style:italic}
.crv-sets{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}
.crv-set{background:#fff;border-radius:14px;padding:18px;border:1px solid var(--line)}.crv-set.warm .crv-bar i{background:#9595D2}
.crv-top2{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.crv-tag{font:700 12px Montserrat,sans-serif;color:var(--soft);text-transform:uppercase;letter-spacing:.06em}
.crv-big{font:700 30px Montserrat,sans-serif;color:var(--green)}
.crv-bar{height:8px;border-radius:99px;background:var(--panel);margin:12px 0;overflow:hidden}.crv-bar i{display:block;height:100%;background:var(--orange);border-radius:99px}
.crv-set p{margin:0 0 8px;font-size:15px}
.crv-money{display:flex;flex-wrap:wrap;gap:8px}.crv-money span{font:600 13px Montserrat,sans-serif;background:var(--panel);border-radius:8px;padding:4px 10px}
.crv-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:16px}
.crv-stat,.crv-box{background:#fff;border-radius:12px;padding:14px 16px;border:1px solid var(--line)}.crv-stat p{margin:0}
.crv-aud{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:12px}.crv-box.wide{grid-column:1/-1}
.crv-tl{list-style:none;margin:0;padding:0;border-left:3px solid var(--orange)}
.crv-tl li{display:grid;grid-template-columns:140px 1fr;gap:16px;padding:10px 0 10px 18px;position:relative}
.crv-tl li::before{content:"";position:absolute;left:-8px;top:17px;width:13px;height:13px;border-radius:50%;background:#fff;border:3px solid var(--orange)}
.crv-tl b{font-family:Montserrat,sans-serif}
.crv-needhead{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px}.crv-needhead h2{margin:0}
.crv-due{font:700 14px Montserrat,sans-serif;background:var(--orange);color:#fff;border-radius:999px;padding:6px 14px}
.crv-need{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.crv-need li{background:#fff;border-radius:12px;padding:14px 16px;border:1px solid var(--line)}.crv-need b{display:block;font-family:Montserrat,sans-serif}.crv-need span{font-size:14.5px;color:var(--soft)}
.crv-foot{background:var(--green);color:var(--light);font-size:14px}.crv-foot .crv-wrap{display:flex;gap:18px;flex-wrap:wrap;align-items:center}.crv-foot span{flex:1 1 300px}.crv-foot a{color:#fff;font-weight:600}
/* previews */
.crv-pvnote{color:var(--soft);margin:-8px 0 22px;max-width:70ch}
.crv-pvitem{margin-bottom:34px}.crv-pvlbl{display:flex;align-items:center;gap:10px;margin-bottom:12px}.crv-pvlbl b{font-family:Merriweather,Georgia,serif;font-size:17px}
.crv-pvgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,380px));gap:22px;align-items:start}
.crv-pvgrid figure{margin:0}.crv-pvgrid figcaption{font:600 12.5px Montserrat,sans-serif;color:var(--soft);margin:0 0 8px;text-transform:uppercase;letter-spacing:.06em}
.crv-pv{background:#fff;border:1px solid #dadde1;border-radius:12px;overflow:hidden;font:14px/1.4 system-ui,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;color:#1c1e21;box-shadow:0 10px 30px -22px rgba(0,0,0,.45)}
.crv-pvh{display:flex;gap:9px;align-items:center;padding:11px 12px}.crv-pvh b{display:block;font-size:14px;line-height:1.2}.crv-pvh small{display:flex;align-items:center;gap:4px;color:#65676b;font-size:12.5px}
.crv-with{font-weight:400;color:#65676b}
.crv-dots{margin-left:auto;color:#65676b;fill:currentColor}
.crv-av{width:38px;height:38px;border-radius:50%;background:var(--green);color:#fff;display:grid;place-items:center;font:700 14px Montserrat,sans-serif;flex:none;overflow:hidden}.crv-av img{width:100%;height:100%;object-fit:cover}
.crv-txt{margin:0 12px 10px;white-space:normal;word-wrap:break-word}.crv-txt.clamp{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.crv-img{position:relative;background:var(--green);display:grid;place-items:center;overflow:hidden;width:100%}
.crv-img img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.crv-ov{position:relative;z-index:1;padding:20px;text-align:center;color:#fff;font:700 22px/1.15 Montserrat,sans-serif;text-wrap:balance}
.crv-vis{position:absolute;top:10px;left:12px;right:12px;z-index:1;font-size:12px;line-height:1.35;color:#cfe0e3;text-align:center}
.crv-play{position:absolute;z-index:2;display:grid;place-items:center}
.crv-count{position:absolute;top:10px;right:10px;z-index:2;font-size:12px;background:rgba(0,0,0,.55);color:#fff;border-radius:999px;padding:2px 8px}
.crv-drop{position:absolute;bottom:10px;left:50%;transform:translateX(-50%);z-index:3;font:600 12.5px system-ui,sans-serif;background:rgba(0,0,0,.6);color:#fff;border-radius:999px;padding:5px 12px;white-space:nowrap;opacity:0;transition:opacity .15s}
[data-crslot]{cursor:pointer}[data-crslot]:hover .crv-drop,[data-crslot]:focus .crv-drop,.crv-img:not(.has)[data-crslot] .crv-drop{opacity:1}
[data-crslot]:focus{outline:3px solid var(--orange);outline-offset:-3px}[data-crslot].drag{outline:3px dashed var(--orange);outline-offset:-6px}
.crv-fbfoot{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;background:#f0f2f5}
.crv-fbfoot small{display:block;color:#65676b;font-size:12px;text-transform:uppercase}.crv-fbfoot b{display:block;font-size:15px;line-height:1.25}.crv-fbfoot span{display:block;color:#65676b;font-size:13px}
.crv-cta{flex:none;font:600 14px system-ui,sans-serif;background:#e4e6eb;border-radius:6px;padding:8px 12px;color:#050505}.crv-cta.li{background:none;border:1.5px solid #0a66c2;color:#0a66c2;border-radius:999px;padding:5px 14px}
.crv-fbact{display:flex;justify-content:space-around;padding:6px 8px;border-top:1px solid #e4e6eb;color:#65676b;font-weight:600;font-size:13.5px}.crv-fbact span{display:flex;align-items:center;gap:6px}
.crv-igcta{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:#3897f0;color:#fff;font-weight:600}.crv-igcta svg{color:#fff}
.crv-igact{display:flex;justify-content:space-between;padding:8px 10px 4px}.crv-igact span{display:flex;gap:12px}
.crv-pv.ig .crv-txt{margin-top:2px}
.crv-lifoot{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;background:#eef3f8}.crv-lifoot b{display:block;font-size:14px}.crv-lifoot small{color:#666}
.crv-xrow{display:flex;gap:10px;padding:12px}.crv-xbody{flex:1}.crv-xh b{font-size:15px}.crv-xh small{color:#536471}
.crv-pv.xx .crv-txt{margin:2px 0 10px}
.crv-xcard{border:1px solid #cfd9de;border-radius:16px;overflow:hidden;position:relative}.crv-xdom{padding:8px 12px}.crv-xdom b{display:block;font-size:14px}.crv-xdom small{color:#536471}
.crv-xact{display:flex;justify-content:space-between;color:#536471;padding:10px 4px 0}
.crv-xad{display:block;color:#536471;font-size:12.5px;margin-top:6px}
.crv-ytrow{display:flex;gap:10px;padding:10px 12px}.crv-ytrow b{display:block;font-size:15px;line-height:1.3}.crv-ytrow small{color:#606060;font-size:12.5px}.crv-ytd{display:block;color:#606060;font-size:13px;margin-top:2px}
.crv-adb{font-weight:700;color:#0f0f0f}
.crv-ytcta{margin:0 12px 12px;background:#065fd4;color:#fff;text-align:center;font-weight:600;border-radius:999px;padding:8px}
.crv-pv.gg{padding:14px 16px;font-family:Arial,system-ui,sans-serif;margin-bottom:14px}
.crv-ggtop{display:flex;gap:10px;align-items:center}.crv-ggtop b{display:block;font-size:14px;font-weight:400;color:#202124}.crv-ggtop small{color:#4d5156;font-size:12px}
.crv-ggfav{width:26px;height:26px;border-radius:50%;background:#f1f3f4;border:1px solid #dadce0;display:grid;place-items:center;font:700 12px Arial,sans-serif;color:#1a0dab}
.crv-ggsp{display:block;font-weight:700;font-size:12px;color:#202124;margin:8px 0 2px}
.crv .crv-ggh{display:block;color:#1a0dab;font-size:20px;line-height:1.3;text-decoration:none;cursor:default}
.crv-ggd{margin:4px 0 0;color:#4d5156;font-size:14px;line-height:1.58}
.crv-ggsl{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:8px}.crv .crv-ggsl a{color:#1a0dab;font-size:14px;text-decoration:none}
.crv-ggco{margin:6px 0 0;color:#4d5156;font-size:13px}
@media (max-width:720px){.crv-adbody{grid-template-columns:1fr}.crv-tl li{grid-template-columns:1fr;gap:2px}.crv-pvgrid{grid-template-columns:1fr}}
`;

window.CRV = {NETS, LIMITS, css, kicker, kindLabel, header, content, previews, preview, placements, footer, limitFor, counts, contentItem, esc, safeUrl};
})();
