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

/* ---------- the plan, as a page (magazine-style, EDGE branded) ---------- */
const metaVal = v => String(v || '').split(/\s+·\s+/).filter(Boolean).map(x => '<span>' + esc(x) + '</span>').join('');
function header(doc, o){
  const m = doc.meta || {};
  const cells = [['Client', m.contact || doc.clientName], ['Objective', m.objective], [doc.kind === 'post' ? 'Posting window' : 'Duration', m.duration], ['Budget', doc.kind === 'post' ? '' : m.budget], ['Date', m.date], ['Prepared by', m.preparedBy]].filter(c => c[1]);
  return '<header class="crv-band crv-top"><span class="crv-arc" aria-hidden="true"></span><div class="crv-wrap">' +
    '<div class="crv-topbar"><span class="crv-logo">' + (o.logo ? '<img alt="EDGE Marketing &amp; Design" src="' + esc(o.logo) + '">' : '<b>EDGE</b> Marketing &amp; Design') + '</span>' +
      '<span class="crv-for">Prepared for <b>' + esc(doc.clientName || 'you') + '</b></span>' + (o.status ? '<span class="crv-status"><i></i>' + o.status + '</span>' : '') + '</div>' +
    '<p class="crv-kicker"><span>' + esc(kindLabel(doc)) + '</span><em>For your review</em></p><h1>' + esc(doc.title || 'Untitled plan') + '</h1>' + (doc.goal ? '<p class="crv-sub">' + para(doc.goal) + '</p>' : '') +
    (cells.length ? '<div class="crv-meta">' + cells.map(c => '<div><p class="crv-lbl">' + esc(c[0]) + '</p><p class="crv-mv">' + metaVal(c[1]) + '</p></div>').join('') + '</div>' : '') + '</div></header>';
}
const itemWord = doc => doc.kind === 'post' ? 'Post' : 'Ad';
const two = n => (n < 10 ? '0' : '') + n;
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
/* one headline / description / callout, with how much of the platform's limit it uses */
function tile(x, lim){
  const n = String(x).length, p = lim ? Math.min(100, Math.round(n / lim * 100)) : 0;
  return '<li class="crv-tile' + (lim && n > lim ? ' over' : '') + '"><span class="crv-tt">' + esc(x) + '</span>' + (lim ? '<span class="crv-meter" title="' + n + ' of ' + lim + ' characters"><i style="width:' + p + '%"></i></span>' : '') + counts(x, lim) + '</li>';
}
/* Content tab: the copy, block by block (the client reads and approves the words). */
function contentItem(doc, item, i, o){
  const net = doc.kind === 'google' ? 'google' : doc.kind === 'post' ? 'post' : (item.network || 'meta');
  const L = LIMITS[net] || {};
  const list = (lbl, xs, lim, cls) => xs.length ? '<div class="crv-blk crv-rv"><p class="crv-lbl">' + esc(lbl) + ' <b>' + xs.length + '</b></p><ul class="crv-tiles ' + (cls || '') + '">' + xs.map(x => tile(x, lim)).join('') + '</ul></div>' : '';
  const imgs = arr(item.images).map(id => o.img(id)).filter(Boolean);
  let body = '';
  if (doc.kind === 'google'){
    body = list('Headlines', arr(item.headlines), L.headlines) +
      (arr(item.descriptions).length ? '<div class="crv-blk crv-rv"><p class="crv-lbl">Descriptions <b>' + arr(item.descriptions).length + '</b></p>' + arr(item.descriptions).map(x => '<blockquote class="crv-quote">' + esc(x) + counts(x, L.descriptions) + '</blockquote>').join('') + '</div>' : '') +
      (item.path1 || item.path2 ? '<div class="crv-blk crv-rv"><p class="crv-lbl">Display path</p><p class="crv-path">' + esc(domainOf(doc, item)) + '<b>/' + esc([item.path1, item.path2].filter(Boolean).join('/')) + '</b></p></div>' : '') +
      (arr(item.sitelinks).length ? '<div class="crv-blk crv-rv"><p class="crv-lbl">Sitelinks <b>' + arr(item.sitelinks).length + '</b></p><div class="crv-links">' + arr(item.sitelinks).map(s => { const [t, u] = String(s).split('|').map(x => x.trim()); return safeUrl(u) ? '<a class="crv-sl" href="' + esc(safeUrl(u)) + '" target="_blank" rel="noopener">' + esc(t) + '<i>' + I.chev + '</i></a>' : '<span class="crv-sl">' + esc(t) + '</span>'; }).join('') + '</div></div>' : '') +
      (arr(item.callouts).length ? '<div class="crv-blk crv-rv"><p class="crv-lbl">Callouts <b>' + arr(item.callouts).length + '</b></p><div class="crv-chips">' + arr(item.callouts).map(x => '<span class="crv-chip big">' + esc(x) + '</span>').join('') + '</div></div>' : '');
  } else {
    if (item.imageHeadline) body += '<div class="crv-blk crv-rv"><p class="crv-lbl">On the creative</p><h3 class="crv-ih">“' + esc(item.imageHeadline) + '”</h3></div>';
    if (item.primary) body += '<div class="crv-blk crv-primary crv-rv"><p class="crv-lbl">' + (doc.kind === 'post' ? 'Caption' : 'Primary text') + ' ' + counts(item.primary, doc.kind === 'post' ? Math.min.apply(null, arr(item.networks).map(n => LIMITS.post[n] || 5000).concat([5000])) : L.primary) + '</p><p class="crv-dropcap">' + para(item.primary) + '</p></div>';
    if (item.hashtags) body += '<div class="crv-blk crv-rv"><p class="crv-lbl">Hashtags</p><p class="crv-tags">' + esc(item.hashtags) + '</p></div>';
    body += list('Headlines', arr(item.headlines), L.headlines) + list('Descriptions', arr(item.descriptions), L.descriptions, 'one');
    if (item.visual) body += '<div class="crv-blk crv-rv"><p class="crv-lbl">The visual</p><p class="crv-visual">' + esc(item.visual) + '</p></div>';
  }
  if (safeUrl(item.destination)) body += '<div class="crv-blk crv-rv"><p class="crv-lbl">Where it sends people</p><a class="crv-dest" href="' + esc(safeUrl(item.destination)) + '" target="_blank" rel="noopener"><span><b>' + esc(dom(item.destination)) + '</b><small>' + esc(String(item.destination).replace(/^https?:\/\/[^/]+/, '') || '/') + '</small></span><i>' + I.chev + '</i></a></div>';
  return '<article class="crv-ad crv-rv" id="item-' + (i + 1) + '"><aside class="crv-adside"><span class="crv-big-n" aria-hidden="true">' + two(i + 1) + '</span><span class="crv-num">' + itemWord(doc) + ' ' + (i + 1) + '</span><h3>' + esc(item.name || itemWord(doc) + ' ' + (i + 1)) + '</h3><div class="crv-chips">' + chips(doc, item) + '</div>' +
    (imgs.length ? '<div class="crv-thumbs">' + imgs.map(u => '<button type="button" class="crv-zoom" data-zoom><img alt="" src="' + esc(u) + '"></button>').join('') + '</div>' : '') + '</aside>' +
    '<div class="crv-copy">' + (body || '<p class="crv-empty">No copy yet.</p>') + (item.note ? '<div class="crv-note crv-rv"><span class="crv-note-ic" aria-hidden="true">✦</span><div><p class="crv-lbl">A note from EDGE</p><p>' + para(item.note) + '</p></div></div>' : '') + '</div></article>';
}
function secHead(n, title, sub){ return '<div class="crv-sechead crv-rv"><span class="crv-secn">' + two(n) + '</span><div><h2>' + esc(title) + '</h2>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div></div>'; }
function targeting(doc, n){
  const t = doc.targeting || {}, sets = Array.isArray(t.sets) ? t.sets.filter(s => s && (s.name || s.desc)) : [], boxes = Array.isArray(t.boxes) ? t.boxes.filter(b => b && b.t) : [];
  const cols = [['Geography', arr(t.geo)], ['Demographics', arr(t.demo)], [doc.kind === 'google' ? 'Keyword themes' : 'Detailed targeting', arr(t.detailed)]].filter(c => c[1].length);
  if (doc.kind === 'post' || (!sets.length && !boxes.length && !cols.length)) return '';
  return '<section class="crv-band alt" id="targeting"><div class="crv-wrap">' + secHead(n, doc.kind === 'google' ? 'Campaigns and budget' : 'Targeting and budget', 'Who sees the ads, and how the budget is split.') +
    (sets.length ? '<div class="crv-sets">' + sets.map((s, i) => { const p = Math.max(0, Math.min(100, Number(s.pct) || 0)); return '<div class="crv-set crv-rv' + (i % 2 ? ' warm' : '') + '"><div class="crv-top2"><div><span class="crv-tag">' + (doc.kind === 'google' ? 'Campaign ' : 'Ad set ') + (i + 1) + '</span><h3>' + esc(s.name) + '</h3></div>' + (p ? '<span class="crv-big">' + p + '<small>%</small></span>' : '') + '</div>' +
      (p ? '<div class="crv-bar"><i style="--w:' + p + '%"></i></div>' : '') + (s.desc ? '<p>' + esc(s.desc) + '</p>' : '') + (arr(s.money).length ? '<div class="crv-money">' + arr(s.money).map(x => '<span>' + esc(x) + '</span>').join('') + '</div>' : '') + '</div>'; }).join('') + '</div>' : '') +
    (boxes.length ? '<div class="crv-stats">' + boxes.map(b => '<div class="crv-stat crv-rv"><p class="crv-lbl">' + esc(b.l) + '</p><p>' + esc(b.t) + '</p></div>').join('') + '</div>' : '') +
    (cols.length ? '<div class="crv-aud">' + cols.map(c => '<div class="crv-box crv-rv' + (c[1].length > 4 || c[1].some(x => String(x).length > 40) ? ' wide' : '') + '"><p class="crv-lbl">' + esc(c[0]) + '</p><div class="crv-chips">' + c[1].map(x => '<span class="crv-chip big">' + esc(x) + '</span>').join('') + '</div></div>').join('') + '</div>' : '') +
    '</div></section>';
}
function timeline(doc, n){
  const tl = Array.isArray(doc.timeline) ? doc.timeline.filter(r => r && (r.when || r.what)) : [];
  if (!tl.length) return '';
  return '<section class="crv-band" id="timeline"><div class="crv-wrap">' + secHead(n, doc.kind === 'post' ? 'Posting schedule' : 'Timeline and optimization', 'What happens, and when.') + '<ol class="crv-tl">' + tl.map(r => '<li class="crv-rv"><b>' + esc(r.when) + '</b><span>' + esc(r.what) + '</span></li>').join('') + '</ol></div></section>';
}
function needed(doc, n){
  const nd = doc.needed || {}, items = Array.isArray(nd.items) ? nd.items.filter(x => x && (x.t || x.d)) : [];
  if (!items.length) return '';
  return '<section class="crv-band alt" id="needed"><div class="crv-wrap"><div class="crv-needhead">' + secHead(n, nd.title || ('Needed from ' + (doc.clientName || 'you'))) + (nd.due ? '<span class="crv-due">' + esc(nd.due) + '</span>' : '') + '</div>' +
    '<ul class="crv-need">' + items.map((x, i) => '<li class="crv-rv"><span class="crv-chk">' + (i + 1) + '</span><div><b>' + esc(x.t) + '</b>' + (x.d ? '<span>' + esc(x.d) + '</span>' : '') + '</div></li>').join('') + '</ul></div></section>';
}
function content(doc, o){
  const items = Array.isArray(doc.items) ? doc.items : [];
  let n = 1; const T = targeting(doc, 2), n2 = T ? 3 : 2, TL = timeline(doc, n2), N = needed(doc, TL ? n2 + 1 : n2);
  return '<section class="crv-band" id="copy"><div class="crv-wrap">' + secHead(n, doc.kind === 'post' ? 'Post copy' : 'Ad copy', items.length + ' ' + (doc.kind === 'post' ? (items.length === 1 ? 'post' : 'posts') : (items.length === 1 ? 'ad' : 'ads')) + ' to read and approve.') +
    (items.length ? items.map((it, i) => contentItem(doc, it, i, o)).join('') : '<p class="crv-empty">Nothing here yet.</p>') + '</div></section>' + T + TL + N;
}
/* Previews tab: every item in every placement, as people will see it once it's live. */
function previews(doc, o){
  const items = Array.isArray(doc.items) ? doc.items : [];
  return '<section class="crv-band crv-pvband"><div class="crv-wrap">' + secHead(1, doc.kind === 'post' ? 'How the posts will look' : 'How the ads will look',
    doc.kind === 'google' ? 'Google mixes the headlines and descriptions, so each ad shows in different combinations. Two are shown here. Click one to see it larger.' : doc.kind === 'post' ? 'Each post as it will appear on each network. Click one to see it larger.' : 'Each ad as it will appear in the feed once it’s approved and running. Facebook & Instagram ads show on both. Click one to see it larger.') +
    (items.length ? items.map((it, i) => '<div class="crv-pvitem crv-rv"><div class="crv-pvlbl"><span class="crv-num">' + itemWord(doc) + ' ' + (i + 1) + '</span><b>' + esc(it.name || '') + '</b></div><div class="crv-pvgrid">' +
      placements(doc, it).map(p => '<figure class="crv-fig" data-zoom tabindex="0"><figcaption>' + esc(p[1]) + '</figcaption><div class="crv-device">' + preview(doc, it, o, p[0]) + '</div></figure>').join('') + '</div></div>').join('') : '<p class="crv-empty">Nothing here yet.</p>') + '</div></section>';
}
function footer(doc){
  return '<footer class="crv-band crv-foot"><div class="crv-wrap"><span class="crv-flogo">EDGE <em>Marketing &amp; Design</em></span><span>Prepared' + (doc.clientName ? ' for ' + esc(doc.clientName) : '') + ((doc.meta || {}).date ? ' · ' + esc(doc.meta.date) : '') + '</span>' +
    (safeUrl(doc.docUrl) ? '<a href="' + esc(safeUrl(doc.docUrl)) + '" target="_blank" rel="noopener">Strategy doc</a>' : '') + '<a href="https://edgemarketing.ca" target="_blank" rel="noopener">edgemarketing.ca</a></div></footer>';
}

/* ---------- styles (scoped to .crv) ---------- */
const css = `
.crv{--orange:#E87722;--orange-d:#c9600f;--green:#004851;--green-d:#00363d;--grey:#333F48;--light:#DDE5ED;--panel:#F1F4F7;--card:#fff;--ink:#22303a;--soft:#5b6873;--line:#dfe5ea;--lav:#9595D2;
  --ease:cubic-bezier(.2,.8,.2,1);background:#fff;color:var(--ink);font:16.5px/1.65 "Open Sans",system-ui,-apple-system,"Segoe UI",sans-serif;overflow-x:clip;-webkit-font-smoothing:antialiased}
.crv *{box-sizing:border-box;min-width:0}
.crv h1,.crv h2,.crv .crv-lbl,.crv .crv-num,.crv .crv-chip,.crv .crv-kicker{font-family:Montserrat,"Segoe UI",system-ui,sans-serif}
.crv h1{font-size:clamp(36px,5.6vw,68px);line-height:1.02;letter-spacing:-.025em;margin:0;color:#fff;font-weight:800;text-wrap:balance;max-width:16ch}
.crv h2{font-size:clamp(26px,3.4vw,40px);line-height:1.08;letter-spacing:-.015em;margin:0;color:var(--ink);font-weight:800}
.crv h3{font-family:Merriweather,Georgia,serif;font-size:20px;line-height:1.3;margin:0;color:var(--ink)}
.crv .crv-lbl{font-size:11.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--soft);font-weight:700;margin:0 0 10px;display:flex;align-items:center;gap:8px}
.crv .crv-lbl b{font-weight:700;color:var(--orange);letter-spacing:0}
.crv a{color:var(--orange)}
.crv-band{padding:clamp(40px,6vw,88px) max(4vw,18px);position:relative}.crv-band.alt{background:var(--panel)}
.crv-wrap{max-width:1180px;margin:0 auto;position:relative}
/* header */
.crv-top{background:radial-gradient(900px 500px at 105% -10%,rgba(232,119,34,.28),transparent 60%),radial-gradient(700px 400px at -10% 120%,rgba(149,149,210,.22),transparent 60%),linear-gradient(160deg,#00505a,var(--green) 45%,var(--green-d));color:#fff;overflow:hidden;padding-bottom:clamp(40px,6vw,72px)}
.crv-arc{position:absolute;right:-180px;top:-200px;width:620px;height:620px;border-radius:50%;border:80px solid rgba(232,119,34,.10);pointer-events:none;animation:crvFloat 14s ease-in-out infinite}
@keyframes crvFloat{50%{transform:translate(-30px,24px) rotate(8deg)}}
.crv-topbar{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:clamp(36px,6vw,70px)}
.crv-logo{background:#fff;border-radius:12px;padding:9px 13px;display:inline-flex;align-items:center;color:var(--green);font:700 15px Montserrat,sans-serif;box-shadow:0 10px 30px -14px rgba(0,0,0,.5)}
.crv-logo img{height:34px;display:block}
.crv-for{flex:1;font:500 14px Montserrat,sans-serif;color:#b9d2d5}.crv-for b{color:#fff;font-weight:700}
.crv-status{display:inline-flex;align-items:center;gap:8px;font:600 12.5px Montserrat,sans-serif;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:6px 13px;color:#fff;backdrop-filter:blur(6px)}
.crv-status i{width:7px;height:7px;border-radius:50%;background:#5fe0a0;box-shadow:0 0 0 0 rgba(95,224,160,.6);animation:crvPulse 2s infinite}
@keyframes crvPulse{70%{box-shadow:0 0 0 8px rgba(95,224,160,0)}100%{box-shadow:0 0 0 0 rgba(95,224,160,0)}}
.crv-kicker{display:flex;align-items:center;gap:14px;flex-wrap:wrap;font-weight:700;font-size:12.5px;letter-spacing:.16em;text-transform:uppercase;margin:0 0 18px;color:#ffd2ae}
.crv-kicker span::after{content:"";display:inline-block;width:42px;height:2px;background:var(--orange);margin-left:14px;vertical-align:middle}
.crv-kicker em{font-style:normal;color:#9fc0c4}
.crv-sub{font-family:Merriweather,Georgia,serif;font-weight:300;font-style:italic;font-size:clamp(17px,1.7vw,21px);line-height:1.6;color:#d8e6e8;max-width:60ch;margin:22px 0 0}
.crv-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:clamp(30px,4vw,48px)}
.crv-meta>div{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:14px 16px;transition:background .25s,transform .25s var(--ease)}
.crv-meta>div:hover{background:rgba(255,255,255,.12);transform:translateY(-2px)}
.crv-meta .crv-lbl{color:#8fb6bb;margin-bottom:6px}
.crv-mv{margin:0;color:#fff;font-weight:600;font-size:14.5px;line-height:1.45;overflow-wrap:anywhere}.crv-mv span{display:block}.crv-mv span+span{font-weight:400;color:#cfe0e2;font-size:13.5px}
/* section heads */
.crv-sechead{display:flex;align-items:flex-start;gap:18px;margin-bottom:clamp(26px,3.5vw,44px)}
.crv-secn{font:800 15px Montserrat,sans-serif;color:var(--orange);border:2px solid var(--orange);border-radius:999px;padding:6px 10px;line-height:1;margin-top:8px}
.crv-sechead p{margin:8px 0 0;color:var(--soft);max-width:62ch}
/* an ad, laid out like a spread */
.crv-ad{display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:clamp(20px,4vw,56px);padding:clamp(24px,3vw,40px) 0;border-top:1px solid var(--line);scroll-margin-top:90px}
.crv-ad:first-of-type{border-top:0}
.crv-adside{position:sticky;top:90px;align-self:start}
.crv-big-n{display:block;font:800 clamp(64px,8vw,104px)/.9 Montserrat,sans-serif;color:transparent;-webkit-text-stroke:2px var(--orange);opacity:.9;margin-bottom:14px;letter-spacing:-.04em}
.crv-num{display:inline-block;font-weight:700;font-size:12px;letter-spacing:.08em;text-transform:uppercase;background:var(--orange);color:#fff;border-radius:999px;padding:4px 11px;white-space:nowrap}
.crv-adside h3{font-size:clamp(21px,2.2vw,26px);margin:12px 0 14px}
.crv-chips{display:flex;flex-wrap:wrap;gap:6px}
.crv-chip{font-size:12.5px;font-weight:600;background:#fff;border:1px solid var(--line);border-radius:999px;padding:4px 11px;line-height:1.35;overflow-wrap:anywhere;transition:border-color .2s,color .2s,transform .2s var(--ease)}
.crv-chip:hover{border-color:var(--orange);color:var(--orange-d);transform:translateY(-1px)}
.crv-chip.big{font-size:13.5px;padding:6px 13px;background:var(--panel);border-color:transparent}.alt .crv-chip.big{background:#fff}
.crv-thumbs{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:18px}
.crv-zoom{border:0;padding:0;background:none;cursor:zoom-in;border-radius:12px;overflow:hidden;display:block}
.crv-zoom img{width:100%;aspect-ratio:1;object-fit:cover;display:block;transition:transform .5s var(--ease)}.crv-zoom:hover img{transform:scale(1.06)}
.crv-blk{margin-bottom:28px}.crv-blk>p{margin:0}
.crv-tiles{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:8px}.crv-tiles.one{grid-template-columns:1fr}
.crv-tile{display:grid;grid-template-columns:1fr auto;grid-template-rows:auto auto;column-gap:10px;row-gap:8px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;transition:transform .25s var(--ease),box-shadow .25s,border-color .25s}
.crv-tile:hover{transform:translateY(-2px);box-shadow:0 14px 28px -20px rgba(0,40,46,.45);border-color:#f2c39d}
.crv-tt{font-weight:600;font-size:15px;line-height:1.35;color:var(--ink);overflow-wrap:anywhere}
.crv-meter{grid-column:1;height:4px;border-radius:9px;background:var(--panel);overflow:hidden}.crv-meter i{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,#f7b27a,var(--orange))}
.crv-tile.over .crv-meter i{background:#d2541b}
.crv-tile .crv-n{grid-row:span 2}
.crv-n{flex:none;font:600 11.5px Montserrat,sans-serif;color:var(--soft);background:var(--panel);border-radius:999px;padding:2px 8px;align-self:center;white-space:nowrap}.crv-n.over{background:#fde7d5;color:#b54f05}
.crv-quote{margin:0 0 10px;padding:14px 18px 14px 20px;border-left:3px solid var(--orange);background:linear-gradient(90deg,#fff7f0,#fff);border-radius:0 12px 12px 0;font-family:Merriweather,Georgia,serif;font-size:16.5px;line-height:1.6;display:flex;gap:12px;justify-content:space-between;align-items:flex-start;transition:background .25s}
.crv-quote:hover{background:linear-gradient(90deg,#ffefe2,#fff)}
.crv-path{font:600 15px Montserrat,sans-serif;color:var(--soft)}.crv-path b{color:var(--green)}
.crv-links{display:flex;flex-wrap:wrap;gap:8px}
.crv-sl{display:inline-flex;align-items:center;gap:8px;font:600 14px Montserrat,sans-serif;color:var(--green) !important;text-decoration:none;background:#fff;border:1px solid var(--line);border-radius:12px;padding:9px 12px 9px 14px;transition:all .25s var(--ease)}
.crv-sl i{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--panel);transition:transform .25s var(--ease),background .25s}
a.crv-sl:hover{border-color:var(--green);transform:translateY(-2px)}a.crv-sl:hover i{transform:translateX(3px);background:var(--orange);color:#fff}
.crv-ih{font-family:Montserrat,sans-serif !important;font-weight:800 !important;font-size:clamp(24px,2.6vw,32px) !important;color:var(--orange) !important;letter-spacing:-.015em;line-height:1.15 !important}
.crv-dropcap{font-family:Merriweather,Georgia,serif;font-size:17.5px;line-height:1.75}
.crv-dropcap::first-letter{float:left;font:800 58px/.86 Montserrat,sans-serif;color:var(--orange);margin:6px 10px 0 0}
.crv-visual{padding:14px 16px;border-radius:12px;background:var(--panel);color:var(--soft);font-size:15px}
.crv-dest{display:flex;align-items:center;justify-content:space-between;gap:14px;text-decoration:none;background:var(--green);color:#fff !important;border-radius:14px;padding:14px 18px;transition:transform .25s var(--ease),box-shadow .25s}
.crv-dest b{display:block;font:700 15px Montserrat,sans-serif;overflow-wrap:anywhere}.crv-dest small{display:block;color:#a9c9cd;font-size:13px;overflow-wrap:anywhere}
.crv-dest i{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--orange);transition:transform .25s var(--ease)}
.crv-dest:hover{transform:translateY(-2px);box-shadow:0 18px 30px -18px rgba(0,72,81,.7)}.crv-dest:hover i{transform:translateX(4px)}
.crv-note{display:flex;gap:14px;margin-top:6px;padding:16px 18px;border-radius:14px;background:linear-gradient(135deg,#fff6ee,#fffaf5);border:1px solid #f6dcc5}
.crv-note p{margin:0;font-size:14.5px;color:#6d4219}.crv-note .crv-lbl{color:#b0631f;margin-bottom:4px}
.crv-note-ic{flex:none;width:30px;height:30px;border-radius:50%;background:var(--orange);color:#fff;display:grid;place-items:center;font-size:14px}
.crv-tags{color:#1d6fb8;font-weight:600}
.crv-empty{color:var(--soft);font-style:italic}
/* targeting */
.crv-sets{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}
.crv-set,.crv-stat,.crv-box{background:#fff;border-radius:18px;padding:22px;border:1px solid var(--line);transition:transform .3s var(--ease),box-shadow .3s}
.crv-set:hover,.crv-stat:hover,.crv-box:hover{transform:translateY(-3px);box-shadow:0 22px 40px -28px rgba(0,40,46,.5)}
.crv-set.warm .crv-bar i{background:linear-gradient(90deg,#b9b9e6,var(--lav))}
.crv-top2{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.crv-tag{font:700 11.5px Montserrat,sans-serif;color:var(--soft);text-transform:uppercase;letter-spacing:.12em}
.crv-set h3{margin-top:4px}
.crv-big{font:800 44px/1 Montserrat,sans-serif;color:var(--green);letter-spacing:-.03em}.crv-big small{font-size:22px;margin-left:2px;color:var(--soft)}
.crv-bar{height:8px;border-radius:99px;background:var(--panel);margin:16px 0;overflow:hidden}.crv-bar i{display:block;height:100%;width:var(--w);background:linear-gradient(90deg,#f7b27a,var(--orange));border-radius:99px;transition:width 1.1s var(--ease) .15s}
.crv-anim .crv-set:not(.in) .crv-bar i{width:0}
.crv-set p{margin:0 0 10px;font-size:15px;color:var(--soft)}
.crv-money{display:flex;flex-wrap:wrap;gap:8px}.crv-money span{font:600 13px Montserrat,sans-serif;background:var(--panel);border-radius:10px;padding:6px 11px}
.crv-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;margin-top:16px}.crv-stat p{margin:0;font-size:15px}
.crv-aud{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin-top:16px}.crv-box.wide{grid-column:1/-1}
/* timeline */
.crv-tl{list-style:none;margin:0;padding:0;position:relative;counter-reset:t}
.crv-tl::before{content:"";position:absolute;left:7px;top:8px;bottom:8px;width:2px;background:linear-gradient(var(--orange),#f6c9a5)}
.crv-tl li{display:grid;grid-template-columns:180px 1fr;gap:18px;padding:14px 0 14px 38px;position:relative;border-radius:12px;transition:background .25s}
.crv-tl li:hover{background:var(--panel)}
.crv-tl li::before{content:"";position:absolute;left:0;top:19px;width:16px;height:16px;border-radius:50%;background:#fff;border:3px solid var(--orange);transition:transform .3s var(--ease),background .3s}
.crv-tl li:hover::before{transform:scale(1.25);background:var(--orange)}
.crv-tl b{font-family:Montserrat,sans-serif;color:var(--green)}
/* needed */
.crv-needhead{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}.crv-needhead .crv-sechead{margin-bottom:24px}
.crv-due{font:700 13.5px Montserrat,sans-serif;background:var(--orange);color:#fff;border-radius:999px;padding:8px 16px;margin-top:10px;box-shadow:0 10px 24px -12px rgba(232,119,34,.8)}
.crv-need{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px}
.crv-need li{display:flex;gap:14px;background:#fff;border-radius:16px;padding:18px;border:1px solid var(--line);transition:transform .3s var(--ease),box-shadow .3s,border-color .3s}
.crv-need li:hover{transform:translateY(-3px);box-shadow:0 20px 36px -26px rgba(0,40,46,.5);border-color:#f2c39d}
.crv-chk{flex:none;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font:800 13px Montserrat,sans-serif;color:var(--orange);border:2px solid var(--orange)}
.crv-need b{display:block;font-family:Montserrat,sans-serif;margin-bottom:2px}.crv-need span{font-size:14.5px;color:var(--soft)}
/* footer */
.crv-foot{background:var(--green-d);color:#a9c4c8;font-size:14px;padding-top:36px;padding-bottom:36px}.crv-foot .crv-wrap{display:flex;gap:22px;flex-wrap:wrap;align-items:center}.crv-foot span:not(.crv-flogo){flex:1 1 260px}.crv-foot a{color:#fff;font-weight:600;text-decoration:none;border-bottom:1px solid rgba(255,255,255,.3)}.crv-foot a:hover{border-color:var(--orange)}
.crv-flogo{font:800 18px Montserrat,sans-serif;color:#fff}.crv-flogo em{font-style:normal;font-weight:500;color:var(--orange)}
/* scroll reveal (only on the client page: .crv-anim) */
.crv-anim .crv-rv{opacity:0;transform:translateY(22px);transition:opacity .7s var(--ease),transform .7s var(--ease)}
.crv-anim .crv-rv.in{opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){.crv-anim .crv-rv{opacity:1;transform:none;transition:none}.crv-arc,.crv-status i{animation:none}}
/* previews */
.crv-pvitem{margin-bottom:46px}.crv-pvlbl{display:flex;align-items:center;gap:12px;margin-bottom:16px}.crv-pvlbl b{font-family:Merriweather,Georgia,serif;font-size:19px}
.crv-pvgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,380px));gap:26px;align-items:start}
.crv-fig{margin:0;cursor:zoom-in;outline:none}
.crv-fig figcaption{font:700 11.5px Montserrat,sans-serif;color:var(--soft);margin:0 0 10px;text-transform:uppercase;letter-spacing:.12em;display:flex;align-items:center;gap:8px}
.crv-fig figcaption::before{content:"";width:18px;height:2px;background:var(--orange)}
.crv-device{border-radius:18px;padding:10px;background:linear-gradient(160deg,#f4f6f8,#e9edf1);box-shadow:inset 0 0 0 1px #e1e6ea;transition:transform .35s var(--ease),box-shadow .35s}
.crv-fig:hover .crv-device,.crv-fig:focus .crv-device{transform:translateY(-5px) rotate(-.4deg);box-shadow:inset 0 0 0 1px #e1e6ea,0 30px 50px -30px rgba(0,40,46,.55)}
.crv-pvband .crv-device .crv-pv{box-shadow:none}
.crv-lb{position:fixed;inset:0;z-index:100;background:rgba(0,30,34,.78);backdrop-filter:blur(6px);display:grid;place-items:center;padding:30px;animation:crvFade .25s ease;cursor:zoom-out}
.crv-lb>div{max-width:min(560px,92vw);max-height:90vh;overflow:auto;animation:crvPop .35s var(--ease)}.crv-lb img{max-width:92vw;max-height:88vh;border-radius:14px;display:block}
.crv-lb .crv-device{transform:none !important}
@keyframes crvFade{from{opacity:0}}@keyframes crvPop{from{opacity:0;transform:scale(.94) translateY(10px)}}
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
@media (max-width:820px){.crv-ad{grid-template-columns:1fr}.crv-adside{position:static}.crv-big-n{font-size:60px}.crv-tl li{grid-template-columns:1fr;gap:2px}.crv-pvgrid{grid-template-columns:1fr}.crv-sechead{gap:12px}}
`;

window.CRV = {NETS, LIMITS, css, kicker, kindLabel, header, content, previews, preview, placements, footer, limitFor, counts, contentItem, esc, safeUrl, tile};
})();
