const KEY = 'eric-projects-v1';
const bridge = window.api || null;
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let data = loadData((bridge && bridge.load()) || localStorage.getItem(KEY));
let filter = 'all', query = '', openId = null, saveTimer = null;
const opt = k => (data.settings.adv ? data.adv : ADV_DEFAULTS)[k];

// ---------- persistence ----------
function saveNow() { clearTimeout(saveTimer); saveTimer = null; const j = JSON.stringify(data); if (bridge) bridge.save(j); else localStorage.setItem(KEY, j); }
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 300); }
window.addEventListener('beforeunload', () => { if (saveTimer) saveNow(); });
saveNow();

const statusOf = id => data.statuses.find(s => s.id === id) || { name: id, color: '#9aa0c3' };
const colorOf = p => p.color || statusOf(p.status).color;
const tracked = p => p.sections.filter(s => s.track).flatMap(s => s.items);
function prog(p) {
  if (p.progressMode === 'none') return null;
  if (p.progressMode === 'manual') return p.progress;
  const it = tracked(p); return it.length ? Math.round(it.filter(i => i.done).length / it.length * 100) : 0;
}
const nextStep = p => tracked(p).find(i => !i.done);
const cur = () => data.projects.find(p => p.id === openId);
const touch = p => { p.updated = Date.now(); save(); };
function toast(msg, undo) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button class="undo">Undo</button>' : ''}`;
  if (undo) t.querySelector('.undo').onclick = () => { undo(); t.classList.remove('show'); };
  t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), undo ? opt('undoSecs') * 1000 : 2200);
}
// Snapshot a project, run a destructive change, and offer Undo.
function undoable(p, msg, change) {
  const snap = JSON.stringify(p); change();
  touch(p); renderDrawer(); render();
  toast(msg, () => { const i = data.projects.findIndex(x => x.id === p.id); if (i < 0) return; data.projects[i] = JSON.parse(snap); saveNow(); if (openId === p.id) renderDrawer(); render(); });
}

// ---------- custom dropdowns (replace the plain Windows ones) ----------
const DD = {};
function dropdown(id, options, value, onPick) {
  DD[id] = { options, onPick };
  const cur = options.find(o => o.v === value) || options[0] || { l: '' };
  return `<div class="dd" data-dd="${id}"><button class="dd-btn" type="button">${cur.c ? `<i class="dot" style="background:${cur.c}"></i>` : ''}<span>${esc(cur.l)}</span><b>⌄</b></button></div>`;
}
function closeDD() { document.querySelectorAll('.dd-menu').forEach(m => m.remove()); document.querySelectorAll('.dd.open').forEach(d => d.classList.remove('open')); }
document.addEventListener('mousedown', e => {
  if (e.target.closest('.dd-menu')) return;
  const btn = e.target.closest('.dd-btn');
  const wasOpen = btn && btn.parentElement.classList.contains('open');
  closeDD();
  if (!btn || wasOpen) return;
  e.preventDefault();
  const dd = btn.parentElement, conf = DD[dd.dataset.dd]; if (!conf) return;
  dd.classList.add('open');
  const r = btn.getBoundingClientRect(), m = document.createElement('div');
  m.className = 'dd-menu';
  m.innerHTML = conf.options.map((o, i) => `<button data-i="${i}">${o.c ? `<i class="dot" style="background:${o.c}"></i>` : ''}${esc(o.l)}</button>`).join('');
  document.body.appendChild(m);
  const h = m.offsetHeight, below = window.innerHeight - r.bottom - 10;
  m.style.minWidth = r.width + 'px';
  m.style.left = Math.min(r.left, window.innerWidth - m.offsetWidth - 10) + 'px';
  m.style.top = (h > below && r.top > below ? r.top - h - 6 : r.bottom + 6) + 'px';
  m.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; closeDD(); conf.onPick(conf.options[+b.dataset.i].v); };
});
window.addEventListener('resize', closeDD);
document.addEventListener('scroll', closeDD, true);
function ago(ms) {
  const m = Math.round((Date.now() - ms) / 6e4);
  if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago';
  const d = Math.round(h / 24); return d < 30 ? d + ' day' + (d > 1 ? 's' : '') + ' ago' : new Date(ms).toLocaleDateString();
}
function fmtDate(iso) {
  const d = new Date(iso.length <= 10 ? iso + 'T00:00' : iso), p = n => String(n).padStart(2, '0');
  switch (opt('dateFmt')) {
    case 'dmy': return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
    case 'mdy': return `${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()}`;
    case 'iso': return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    default: return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
function ring(v, col, size = 62, sw = 6) {
  const r = size / 2 - sw / 2 - 1, C = 2 * Math.PI * r, c = size / 2;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}"><circle cx="${c}" cy="${c}" r="${r}" fill="none" style="stroke:rgba(var(--w),.1)" stroke-width="${sw}"/>${v == null ? '' : `<circle class="arc" cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - v / 100)}"/>`}</svg><span>${v == null ? '–' : v + '%'}</span></div>`;
}
function avatarHTML() { const a = data.profile.avatar; return a ? `<img src="${a}" alt="">` : `<span>${esc((data.profile.name || 'E')[0].toUpperCase())}</span>`; }

// ---------- theme ----------
// Advanced settings only take effect while Advanced mode is on (opt() returns the
// standard defaults when it's off), so switching it off gives the standard look.
let lastTitlebar = '', lastBgImg = null, lastWin = '';
const ADV_CLASSES = ['adv', 'light', 'no-stats', 'no-tags', 'no-upd', 'accent-solid', 'no-shadow', 'motion-fast', 'motion-off', 'sb-thin', 'sb-hidden',
  'bg-still', 'bg-dots', 'bg-solid', 'bg-image', 'card-solid', 'card-outline', 'card-minimal', 'cols-fixed', 'no-emoji', 'no-badge', 'no-steps',
  'no-strip', 'no-cglow', 'no-lift', 'no-desc', 'side-right', 'side-hidden', 'no-profile', 'no-counts', 'no-dots', 'no-greet', 'no-sub',
  'no-search', 'no-sort', 'no-strike', 'hide-done'];
function applyTheme() {
  const s = data.settings, on = !!s.adv, r = document.documentElement.style, cl = document.body.classList;
  const B = BASES.find(b => b.id === opt('base')) || BASES[0];
  const bg = opt('bg') || B.bg;
  const vars = {
    '--a': s.themeA, '--b': s.themeB, '--bg': bg, '--surface': opt('surface') || B.surface,
    '--title': opt('bg') ? bg : B.title, '--side': B.side, '--tx': opt('tx') || B.tx, '--mu': B.mu, '--w': B.w,
    '--c': opt('glowC') || B.c, '--glow': opt('glow') / 100, '--bs': opt('blur') / 100, '--rs': opt('radius') / 100,
    '--font': (FONTS.find(f => f.v === opt('font')) || FONTS[0]).css, '--hs': opt('headingScale') / 100, '--bw': opt('border') + 'px',
    '--cardmin': opt('cardMin') + 'px', '--sidew': opt('sideW') + 'px', '--gap': opt('gap') + 'px', '--cols': opt('columns') || 1,
    '--desc-lines': opt('descLines') || 1, '--glowdur': (22 / (opt('glowSpeed') / 100)).toFixed(2) + 's',
    '--bgdim': opt('bgDim') / 100, '--bgblur': opt('bgBlur') + 'px',
  };
  for (const k in vars) r.setProperty(k, vars[k]);
  const img = opt('bgStyle') === 'image' && opt('bgImage') ? opt('bgImage') : '';
  if (img !== lastBgImg) { lastBgImg = img; r.setProperty('--bgimg', img ? `url("${img}")` : 'none'); }
  const want = {
    adv: on, light: !!B.light, 'no-stats': !opt('showStats'), 'no-tags': !opt('showTags'), 'no-upd': !opt('showUpdated'),
    'accent-solid': opt('accentStyle') === 'solid', 'no-shadow': !opt('shadows'), 'motion-fast': opt('motion') === 'fast', 'motion-off': opt('motion') === 'off',
    'sb-thin': opt('scrollbar') === 'thin', 'sb-hidden': opt('scrollbar') === 'hidden',
    'bg-still': opt('bgStyle') === 'still', 'bg-dots': opt('bgStyle') === 'dots', 'bg-solid': opt('bgStyle') === 'solid', 'bg-image': !!img,
    'card-solid': opt('cardStyle') === 'solid', 'card-outline': opt('cardStyle') === 'outline', 'card-minimal': opt('cardStyle') === 'minimal',
    'cols-fixed': opt('columns') > 0, 'no-emoji': !opt('showEmoji'), 'no-badge': !opt('showBadge'), 'no-steps': !opt('showSteps'),
    'no-strip': !opt('strip'), 'no-cglow': !opt('cardGlow'), 'no-lift': !opt('hoverLift'), 'no-desc': opt('descLines') === 0,
    'side-right': opt('sidePos') === 'right', 'side-hidden': !!opt('sideHidden'), 'no-profile': !opt('sideProfile'), 'no-counts': !opt('sideCounts'),
    'no-dots': !opt('sideDots'), 'no-greet': !opt('showGreeting'), 'no-sub': !opt('showSub'), 'no-search': !opt('showSearch'), 'no-sort': !opt('showSort'),
    'no-strike': !opt('strike'), 'hide-done': !!opt('hideDone'),
  };
  for (const c of ADV_CLASSES) cl.toggle(c, !!want[c]);
  cl.toggle('noanim', !s.anim); cl.toggle('compact', !!s.compact);
  if (bridge && bridge.setZoom) bridge.setZoom(opt('zoom') / 100);
  const tb = vars['--title'] + '|' + (B.light ? '#3a3f5c' : '#c9cdea');
  if (bridge && bridge.titlebar && tb !== lastTitlebar) { lastTitlebar = tb; bridge.titlebar(...tb.split('|')); }
  const w = JSON.stringify({ onTop: !!opt('alwaysOnTop'), opacity: opt('opacity') / 100, login: !!opt('startWithWindows') });
  if (bridge && bridge.windowOpts && w !== lastWin) { lastWin = w; bridge.windowOpts(JSON.parse(w)); }
}

// ---------- main view ----------
function render() {
  applyTheme();
  const P = data.profile, ps = data.projects;
  $('#avatarBtn').innerHTML = avatarHTML();
  $('#pname').textContent = P.name || 'Eric'; $('#ptag').textContent = P.tagline || '';
  $('#ver').textContent = bridge ? 'v' + bridge.version() : '';
  const h = new Date().getHours();
  const custom = String(opt('greeting')).trim();
  $('#greet').textContent = custom ? custom.replace(/\{name\}/gi, P.name || 'Eric') : `${h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}, ${P.name || 'Eric'} 👋`;
  $('#sub').textContent = ps.length ? `You're tracking ${ps.length} project${ps.length > 1 ? 's' : ''}. Keep building.` : 'Your workshop is ready. Add your first project.';
  $('#sortDD').innerHTML = dropdown('sort', data.settings.adv ? [...SORTS_BASIC, ...SORTS_ADV] : SORTS_BASIC,
    sortKey(), v => { data.settings.sort = v; save(); render(); });
  $('#advTools').innerHTML = advToolsHTML();

  const all = ps.flatMap(tracked), withP = ps.map(prog).filter(v => v != null);
  const last = ps.reduce((a, p) => Math.max(a, p.updated), 0);
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const st = [
    ['stProjects', () => ps.length, 'Projects'],
    ['stSteps', () => `${all.filter(i => i.done).length}<small>/${all.length}</small>`, 'Steps done'],
    ['stAvg', () => (withP.length ? Math.round(withP.reduce((a, b) => a + b, 0) / withP.length) : 0) + '%', 'Average progress'],
    ['stLast', () => last ? ago(last) : '–', 'Last update'],
    ['stDone', () => ps.filter(p => prog(p) === 100).length, 'Completed'],
    ['stPinned', () => ps.filter(p => p.pinned).length, 'Pinned'],
    ['stLogs', () => ps.reduce((a, p) => a + p.log.length, 0), 'Log entries'],
    ['stWeek', () => ps.reduce((a, p) => a + p.log.filter(l => l.date >= weekAgo).length, 0), 'Logged this week'],
  ].filter(([k]) => opt(k));
  $('#stats').style.gridTemplateColumns = `repeat(${Math.min(Math.max(st.length, 1), 4)},1fr)`;
  $('#stats').innerHTML = st.map(([, f, l], i) => `<div class="stat" style="animation-delay:${i * 60}ms"><b>${f()}</b><span>${l}</span></div>`).join('');

  const tabs = [['all', 'All projects', ps.length, null], ['pinned', '★ Pinned', ps.filter(p => p.pinned).length, null],
    ...data.statuses.map(s => [s.id, s.name, ps.filter(p => p.status === s.id).length, s.color])]
    .filter(([k, , n]) => !opt('hideEmpty') || n > 0 || k === 'all' || k === filter);
  $('#nav').innerHTML = tabs.map(([k, l, n, c]) => `<button data-filter="${esc(k)}" class="${filter === k ? 'on' : ''}">${c ? `<i class="dot" style="background:${c}"></i>` : ''}<span>${esc(l)}</span><em>${n}</em></button>`).join('');
  renderGrid();
}

function progHTML(v, col) {
  switch (opt('progStyle')) {
    case 'bar': return `<div class="ptext">${v == null ? '–' : v + '%'}</div>`;
    case 'text': return `<div class="pbig">${v == null ? '–' : v + '<small>%</small>'}</div>`;
    case 'none': return '';
    default: return ring(v, col, 62, opt('ringWidth'));
  }
}
const SORTS_BASIC = [{ v: 'manual', l: 'My order (drag)' }, { v: 'updated', l: 'Recently updated' }, { v: 'progress', l: 'Progress' }, { v: 'name', l: 'Name' }];
const SORTS_ADV = [{ v: 'created', l: 'Newest first' }, { v: 'status', l: 'Status' }, { v: 'left', l: 'Fewest steps left' }, { v: 'steps', l: 'Most steps' },
  { v: 'logged', l: 'Last log entry' }, { v: 'tag', l: 'Tag (A–Z)' }, { v: 'color', l: 'Colour' }];
// Extra sorts only count while Advanced mode is on; otherwise fall back to "My order".
const sortKey = () => { const s = data.settings.sort; return SORTS_BASIC.some(o => o.v === s) || (data.settings.adv && SORTS_ADV.some(o => o.v === s)) ? s : 'manual'; };
const VIEWS = [['grid', '▦', 'Cards'], ['list', '☰', 'List'], ['board', '▥', 'Board']];
const FILTER_KEYS = ['hideComplete', 'onlyNext', 'progMin', 'progMax', 'tagFilter'];
const filtersOn = () => data.settings.adv ? FILTER_KEYS.filter(k => JSON.stringify(opt(k)) !== JSON.stringify(ADV_DEFAULTS[k])).length : 0;
const allTags = () => [...new Set(data.projects.flatMap(p => p.tags.map(t => t.trim()).filter(Boolean)))].sort((a, b) => a.localeCompare(b));

function advToolsHTML() {
  if (!data.settings.adv || !opt('showToolbar')) return '';
  const n = filtersOn(), v = opt('view');
  return `<button class="tbtn ${opt('sortRev') ? 'on' : ''}" data-tool="rev" title="Reverse the order">⇅</button>
    <div class="vseg">${VIEWS.map(([k, ic, l]) => `<button class="${v === k ? 'on' : ''}" data-tool="view" data-v="${k}" title="${l} view">${ic}</button>`).join('')}</div>
    ${n ? `<button class="tbtn fchip" data-tool="clear" title="Clear filters">Filters ${n} ✕</button>` : ''}`;
}

function visibleProjects() {
  const A = data.settings.adv, scope = opt('searchScope');
  let list = data.projects.filter(p => {
    if (!(filter === 'all' || (filter === 'pinned' ? p.pinned : p.status === filter))) return false;
    if (query) {
      const steps = p.sections.flatMap(s => s.items.map(i => i.text));
      const hay = scope === 'names' ? [p.name] : scope === 'steps' ? steps : [p.name, p.desc, p.tags.join(' '), ...p.fields.map(f => f.v), ...steps];
      if (!hay.join(' ').toLowerCase().includes(query)) return false;
    }
    if (!A) return true;
    const v = prog(p);
    if (opt('hideComplete') && v === 100) return false;
    if (opt('onlyNext') && !nextStep(p)) return false;
    if ((opt('progMin') > 0 || opt('progMax') < 100) && (v == null || v < opt('progMin') || v > opt('progMax'))) return false;
    const tf = opt('tagFilter');
    if (tf.length && !p.tags.some(t => tf.includes(t.trim()))) return false;
    return true;
  });
  const s = sortKey(), stIdx = id => { const i = data.statuses.findIndex(x => x.id === id); return i < 0 ? 99 : i; };
  const left = p => tracked(p).filter(i => !i.done).length, lastLog = p => p.log.reduce((a, l) => l.date > a ? l.date : a, '');
  const cmp = {
    name: (a, b) => a.name.localeCompare(b.name),
    progress: (a, b) => (prog(b) ?? -1) - (prog(a) ?? -1),
    updated: (a, b) => b.updated - a.updated,
    created: (a, b) => b.created - a.created,
    status: (a, b) => stIdx(a.status) - stIdx(b.status) || a.name.localeCompare(b.name),
    left: (a, b) => (tracked(a).length ? left(a) : 1e9) - (tracked(b).length ? left(b) : 1e9),
    steps: (a, b) => tracked(b).length - tracked(a).length,
    logged: (a, b) => lastLog(b).localeCompare(lastLog(a)),
    tag: (a, b) => (a.tags[0] || '\uffff').localeCompare(b.tags[0] || '\uffff'),
    color: (a, b) => colorOf(a).localeCompare(colorOf(b)),
  }[s];
  if (cmp) list.sort(cmp);
  if (A && opt('sortRev')) list.reverse();
  if (!A || opt('pinnedFirst')) list.sort((a, b) => b.pinned - a.pinned);
  return list;
}

function groupsOf(list) {
  const g = data.settings.adv ? opt('groupBy') : 'none';
  if (g === 'none') return [{ name: null, items: list }];
  const map = new Map(), add = (k, name, color, p) => { if (!map.has(k)) map.set(k, { name, color, items: [] }); map.get(k).items.push(p); };
  if (g === 'status') data.statuses.forEach(s => map.set(s.id, { name: s.name, color: s.color, items: [] }));
  if (g === 'progress') [['0', 'Not started'], ['1', 'In progress'], ['2', 'Finished'], ['3', 'Not tracked']].forEach(([k, n]) => map.set(k, { name: n, items: [] }));
  for (const p of list) {
    if (g === 'status') { const st = statusOf(p.status); add(p.status, st.name, st.color, p); }
    else if (g === 'tag') { const t = (p.tags[0] || '').trim(); add(t ? 't:' + t : '~', t || 'No tag', null, p); }
    else { const v = prog(p); add(v == null ? '3' : v === 100 ? '2' : v === 0 ? '0' : '1', '', null, p); }
  }
  let out = [...map.values()].filter(x => x.items.length);
  if (g === 'tag') out.sort((a, b) => (a.name === 'No tag') - (b.name === 'No tag') || a.name.localeCompare(b.name));
  return out;
}

function cardHTML(p, i, drag) {
  const st = statusOf(p.status), col = colorOf(p), v = prog(p), it = tracked(p), nx = nextStep(p);
  return `<div class="card ${openId === p.id ? 'sel' : ''}" data-id="${p.id}" ${drag ? 'draggable="true"' : ''} style="--col:${col};animation-delay:${Math.min(i, 12) * 40}ms">
      <div class="row top"><div class="ttl"><div class="emo">${esc(p.emoji)}</div><div><span class="badge" style="background:${st.color}">${esc(st.name)}</span>${p.pinned ? '<span class="pin">★</span>' : ''}<h3>${esc(p.name)}</h3></div></div>${progHTML(v, col)}</div>
      <p class="desc">${esc(p.desc) || '<i>No description yet.</i>'}</p>
      ${data.settings.showNext && nx ? `<div class="next"><b>Next</b>${esc(nx.text)}</div>` : ''}
      <div class="tags">${p.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}${it.length ? `<span class="tag steps">✓ ${it.filter(x => x.done).length}/${it.length}</span>` : ''}<span class="tag upd">${ago(p.updated)}</span></div>${opt('progStyle') === 'bar' && v != null ? `<div class="pbar"><i style="width:${v}%"></i></div>` : ''}</div>`;
}
function rowHTML(p, i, drag) {
  const st = statusOf(p.status), col = colorOf(p), v = prog(p), it = tracked(p), nx = nextStep(p);
  return `<div class="card lrow ${openId === p.id ? 'sel' : ''}" data-id="${p.id}" ${drag ? 'draggable="true"' : ''} style="--col:${col};animation-delay:${Math.min(i, 12) * 25}ms">
    <div class="emo">${esc(p.emoji)}</div>
    <div class="lmain"><h3>${p.pinned ? '<span class="pin">★</span>' : ''}${esc(p.name)}</h3><small>${data.settings.showNext && nx ? '<b>Next</b> ' + esc(nx.text) : esc(p.desc) || '<i>No description yet.</i>'}</small></div>
    <span class="badge" style="background:${st.color}">${esc(st.name)}</span>
    <div class="tags">${p.tags.slice(0, 3).map(t => `<span class="tag">${esc(t)}</span>`).join('')}${it.length ? `<span class="tag steps">✓ ${it.filter(x => x.done).length}/${it.length}</span>` : ''}</div>
    <div class="lprog">${v == null ? '<span class="mu">–</span>' : `<div class="pbar"><i style="width:${v}%"></i></div><b>${v}%</b>`}</div>
    <span class="tag upd">${ago(p.updated)}</span></div>`;
}
function miniHTML(p, i) {
  const col = colorOf(p), v = prog(p), nx = nextStep(p);
  return `<div class="card bcard ${openId === p.id ? 'sel' : ''}" data-id="${p.id}" draggable="true" style="--col:${col};animation-delay:${Math.min(i, 12) * 25}ms">
    <div class="row"><div class="emo">${esc(p.emoji)}</div><h3>${p.pinned ? '<span class="pin">★</span>' : ''}${esc(p.name)}</h3></div>
    ${data.settings.showNext && nx ? `<div class="next"><b>Next</b>${esc(nx.text)}</div>` : ''}
    ${v == null ? '' : `<div class="lprog"><div class="pbar"><i style="width:${v}%"></i></div><b>${v}%</b></div>`}</div>`;
}

function renderGrid() {
  const list = visibleProjects(), G = $('#grid');
  const view = data.settings.adv ? opt('view') : 'grid';
  G.classList.toggle('view-list', view === 'list'); G.classList.toggle('view-board', view === 'board');
  if (!list.length && view !== 'board') {
    G.innerHTML = `<div class="empty"><h2>${data.projects.length ? 'Nothing matches' : 'No projects yet'}</h2><p>${data.projects.length ? (filtersOn() ? 'Some filters are on. Turn them off with the “Filters ✕” button, or in Settings → Advanced → Sort & view.' : 'Try a different filter or search.') : 'Add the things you\'ve built or are building.'}</p></div>`;
    return;
  }
  if (view === 'board') {
    const cols = data.statuses.filter(s => filter === 'all' || filter === 'pinned' || s.id === filter);
    G.innerHTML = cols.map(s => { const items = list.filter(p => p.status === s.id);
      return `<div class="bcol" data-status="${esc(s.id)}" style="--col:${s.color}"><div class="bhead"><i class="dot" style="background:${s.color}"></i><span>${esc(s.name)}</span><em>${items.length}</em></div>
        <div class="bitems">${items.map(miniHTML).join('') || '<div class="bempty">Drop projects here</div>'}</div></div>`; }).join('');
    return;
  }
  const drag = sortKey() === 'manual' && !(data.settings.adv && opt('sortRev')), one = view === 'list' ? rowHTML : cardHTML;
  let i = 0;
  G.innerHTML = groupsOf(list).map(g => (g.name != null ? `<h6 class="ghead">${g.color ? `<i class="dot" style="background:${g.color}"></i>` : ''}${esc(g.name)}<em>${g.items.length}</em></h6>` : '') +
    g.items.map(p => one(p, i++, drag)).join('')).join('');
}

// ---------- project drawer (everything editable, autosaves) ----------
function openProject(id) { openId = id; renderDrawer(); $('#drawerWrap').classList.add('open'); renderGrid(); }
function closeDrawer() { openId = null; $('#drawerWrap').classList.remove('open'); if (saveTimer) saveNow(); render(); }
const SWATCH = ['#8b7bff', '#4de1c1', '#ff7eb6', '#ffc46b', '#6fa8ff', '#7be38a', '#ff6b6b', '#c084fc', '#f97316', '#22d3ee'];

function renderDrawer() {
  const p = cur(); if (!p) return;
  const col = colorOf(p), v = prog(p), sc = $('#drawer').scrollTop;
  $('#drawer').style.setProperty('--col', col);
  $('#drawer').innerHTML = `
  <div class="d-head">
    <input class="emoji-in" data-b="emoji" value="${esc(p.emoji)}" title="Icon: type or paste any emoji (Win + .)">
    <input class="name-in" data-b="name" value="${esc(p.name)}" placeholder="Project name">
    <button class="icon ${p.pinned ? 'on' : ''}" data-act="pin" title="Pin to top">★</button>
    <button class="icon" data-act="close" title="Close (Esc)">✕</button>
  </div>
  <div class="d-meta">
    <div class="lbl">Status ${dropdown('status', data.statuses.map(s => ({ v: s.id, l: s.name, c: s.color })), p.status, v => { const q = cur(); if (!q) return; q.status = v; touch(q); renderDrawer(); render(); })}</div>
    <div class="lbl">Colour <div class="swatches"><button class="sw auto ${!p.color ? 'on' : ''}" data-act="color" data-v="" title="Use status colour">A</button>${SWATCH.map(c => `<button class="sw ${p.color === c ? 'on' : ''}" data-act="color" data-v="${c}" style="background:${c}"></button>`).join('')}<input type="color" class="sw-pick" data-act-change="color" value="${p.color || col}" title="Custom colour"></div></div>
  </div>

  <div class="card-block prog-block">
    <div id="dring">${ring(v, col, 92, 9)}</div>
    <div class="prog-right">
      <div class="seg">${[['auto', 'From checklist'], ['manual', 'Set manually'], ['none', 'Don\'t track']].map(([k, l]) => `<button data-act="mode" data-v="${k}" class="${p.progressMode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${p.progressMode === 'manual' ? `<input type="range" min="0" max="100" data-b="progress" value="${p.progress}">` :
        p.progressMode === 'auto' ? `<small class="mu">${tracked(p).filter(i => i.done).length} of ${tracked(p).length} tracked steps done. Untick “counts” on a section to leave it out.</small>` : `<small class="mu">Progress is hidden for this project.</small>`}
    </div>
  </div>

  <h4>Description</h4>
  <textarea class="auto" data-b="desc" rows="2" placeholder="What is it?">${esc(p.desc)}</textarea>

  <h4>Tags</h4>
  <input data-tags value="${esc(p.tags.join(', '))}" placeholder="Comma separated, e.g. Android, Windows">

  <h4>Details <button class="mini" data-act="add-field">+ Add detail</button></h4>
  <div class="fields">${p.fields.map((f, i) => `<div class="field"><input data-fk="${i}" value="${esc(f.k)}" placeholder="Label"><input data-fv="${i}" value="${esc(f.v)}" placeholder="Value"><button class="x" data-act="del-field" data-i="${i}">✕</button></div>`).join('') || '<small class="mu">Platform, links, folders, versions… anything you want to remember.</small>'}</div>

  <h4>Checklists & roadmap <button class="mini" data-act="add-section">+ Add section</button></h4>
  ${p.sections.map((s, si) => {
    const dn = s.items.filter(i => i.done).length;
    return `<div class="section ${s.track ? '' : 'untracked'}">
      <div class="s-head"><input class="s-title" data-st="${si}" value="${esc(s.title)}"><span class="cnt">${dn}/${s.items.length}</span>
        <label class="toggle sm" title="Counts toward progress"><input type="checkbox" data-act-change="track" data-s="${si}" ${s.track ? 'checked' : ''}><i></i>counts</label>
        <button class="x" data-act="sec-up" data-s="${si}" title="Move up">↑</button><button class="x" data-act="del-section" data-s="${si}" title="Delete section">✕</button></div>
      <div class="items">${s.items.map((t, ii) => [t, ii]).sort((x, y) => opt('doneLast') ? x[0].done - y[0].done : 0).map(([t, ii]) => `<div class="item ${t.done ? 'done' : ''}">
        <label class="chk"><input type="checkbox" data-act-change="check" data-s="${si}" data-i="${ii}" ${t.done ? 'checked' : ''}><i></i></label>
        <textarea class="it-text auto" rows="1" data-it="${si}.${ii}">${esc(t.text)}</textarea>
        <button class="x" data-act="item-up" data-s="${si}" data-i="${ii}" title="Move up">↑</button><button class="x" data-act="del-item" data-s="${si}" data-i="${ii}">✕</button></div>`).join('')}</div>
      <input class="add-item" data-add="${si}" placeholder="+ Add a step, press Enter">
    </div>`;
  }).join('') || '<small class="mu">No checklists yet. Add a section like “Done”, “Next up” or “Ideas”.</small>'}

  <h4>Progress log</h4>
  <div class="log-add"><input type="date" id="logDate" value="${today()}"><input id="logText" placeholder="What did you do? Press Enter"><button class="mini" data-act="add-log">Add</button></div>
  <div class="timeline">${[...p.log].sort((a, b) => b.date.localeCompare(a.date)).map(l => `<div class="ev"><i></i><div><small>${esc(fmtDate(l.date))}</small><p>${esc(l.text)}</p></div><button class="x" data-act="del-log" data-id="${l.id}">✕</button></div>`).join('') || '<small class="mu">Log milestones and updates here.</small>'}</div>

  <div class="d-foot"><small class="mu">Created ${fmtDate(new Date(p.created).toISOString())} · autosaved</small><button class="ghost danger" data-act="delete">Delete project</button></div>`;
  $('#drawer').scrollTop = sc;
  $('#drawer').querySelectorAll('textarea.auto').forEach(autosize);
}
function autosize(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }
function refreshRing() { const p = cur(); if (p) $('#dring').innerHTML = ring(prog(p), colorOf(p), 92, 9); }

const D = $('#drawer');
document.querySelector('#drawerWrap .scrim').addEventListener('click', () => closeDrawer());
D.addEventListener('input', e => {
  const t = e.target, d = t.dataset, p = cur(); if (!p) return;
  if (t.tagName === 'TEXTAREA') autosize(t);
  if (d.b) p[d.b] = d.b === 'progress' ? +t.value : t.value;
  else if (d.tags !== undefined) p.tags = t.value.split(',').map(s => s.trim()).filter(Boolean);
  else if (d.fk !== undefined) p.fields[d.fk].k = t.value;
  else if (d.fv !== undefined) p.fields[d.fv].v = t.value;
  else if (d.st !== undefined) p.sections[d.st].title = t.value;
  else if (d.it !== undefined) { const [s, i] = d.it.split('.'); p.sections[s].items[i].text = t.value; }
  else return;
  touch(p); refreshRing(); renderGrid();
});
D.addEventListener('change', e => {
  const t = e.target, a = t.dataset.actChange, p = cur(); if (!p || !a) return;
  if (a === 'status') p.status = t.value;
  if (a === 'color') p.color = t.value;
  if (a === 'track') p.sections[t.dataset.s].track = t.checked;
  if (a === 'check') {
    const before = prog(p), it = p.sections[t.dataset.s].items[t.dataset.i]; it.done = t.checked;
    const after = prog(p);
    if (after === 100 && before !== 100) {
      if (opt('celebrate')) confetti();
      if (opt('autoStatus') && data.statuses.some(x => x.id === opt('autoStatus'))) p.status = opt('autoStatus');
      toast(`🎉 ${p.name || 'Project'} is at 100%!`);
    } else if (t.checked && opt('stepToast')) toast('Nice! Step done ✓');
  }
  touch(p); renderDrawer(); render();
});
D.addEventListener('keydown', e => {
  const t = e.target, p = cur(); if (!p || e.key !== 'Enter') return;
  if (t.dataset.add !== undefined && t.value.trim()) {
    p.sections[t.dataset.add].items.push(item(t.value.trim())); touch(p); renderDrawer(); render();
    const n = $(`[data-add="${t.dataset.add}"]`, D); n && n.focus();
  }
  if (t.id === 'logText') addLog();
  if (t.classList.contains('it-text') || t.dataset.fv !== undefined) { e.preventDefault(); t.blur(); }
});
function addLog() {
  const p = cur(), txt = $('#logText').value.trim(); if (!txt) return $('#logText').focus();
  p.log.push({ id: uid(), date: $('#logDate').value || today(), text: txt }); touch(p); renderDrawer(); render(); $('#logText').focus();
}
const move = (arr, i) => { if (i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; };
D.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, p = cur(), s = +b.dataset.s, i = +b.dataset.i; if (!p && a !== 'close') return;
  switch (a) {
    case 'close': return closeDrawer();
    case 'pin': p.pinned = !p.pinned; break;
    case 'color': p.color = b.dataset.v || null; break;
    case 'mode': p.progressMode = b.dataset.v; if (b.dataset.v === 'manual' && !p.progress) p.progress = prog({ ...p, progressMode: 'auto' }) || 0; break;
    case 'add-field': p.fields.push({ k: '', v: '' }); touch(p); renderDrawer(); return $(`[data-fk="${p.fields.length - 1}"]`, D).focus();
    case 'del-field': return undoable(p, 'Detail removed', () => p.fields.splice(i, 1));
    case 'add-section': p.sections.push(sec('New section', [])); touch(p); renderDrawer(); { const el = $(`[data-st="${p.sections.length - 1}"]`, D); el.focus(); el.select(); } return;
    case 'del-section': return undoable(p, `Section “${p.sections[s].title}” deleted`, () => p.sections.splice(s, 1));
    case 'sec-up': move(p.sections, s); break;
    case 'item-up': move(p.sections[s].items, i); break;
    case 'del-item': return undoable(p, 'Step deleted', () => p.sections[s].items.splice(i, 1));
    case 'add-log': return addLog();
    case 'del-log': return undoable(p, 'Log entry deleted', () => { p.log = p.log.filter(l => l.id !== b.dataset.id); });
    case 'delete':
    {
      const idx = data.projects.indexOf(p);
      data.projects.splice(idx, 1); saveNow(); closeDrawer();
      return toast(`“${p.name || 'Untitled'}” deleted`, () => { data.projects.splice(Math.min(idx, data.projects.length), 0, p); saveNow(); render(); });
    }
  }
  touch(p); renderDrawer(); render();
});

// ---------- settings ----------
function openSettings() {
  const s = data.settings, P = data.profile, keep = $('#sheet').scrollTop;
  $('#sheet').innerHTML = `<div class="sheet-head"><h2>Settings</h2><button class="icon" data-set="close">✕</button></div>
  <h4>Profile</h4>
  <div class="profile-row">
    <button class="avatar big" data-set="avatar" title="Change picture">${avatarHTML()}<em>Change</em></button>
    <div class="grow"><input data-p="name" value="${esc(P.name)}" placeholder="Your name"><input data-p="tagline" value="${esc(P.tagline)}" placeholder="Tagline"> ${P.avatar ? '<button class="mini" data-set="rm-avatar">Remove picture</button>' : ''}</div>
  </div>
  <h4>Theme</h4>
  <div class="themes">${THEMES.map(t => `<button class="theme ${s.themeA === t.a && s.themeB === t.b ? 'on' : ''}" data-set="theme" data-a="${t.a}" data-b="${t.b}"><i style="background:linear-gradient(135deg,${t.a},${t.b})"></i>${t.name}</button>`).join('')}
    <label class="theme custom">Custom <input type="color" data-sc="themeA" value="${s.themeA}"><input type="color" data-sc="themeB" value="${s.themeB}"></label></div>
  <div class="toggles">
    <label class="toggle"><input type="checkbox" data-sb="anim" ${s.anim ? 'checked' : ''}><i></i>Animated background</label>
    <label class="toggle"><input type="checkbox" data-sb="compact" ${s.compact ? 'checked' : ''}><i></i>Compact cards</label>
    <label class="toggle"><input type="checkbox" data-sb="showNext" ${s.showNext ? 'checked' : ''}><i></i>Show “Next step” on cards</label>
  </div>
  <div class="adv-head"><div><b>Advanced mode <kbd class="kbd-mini">Ctrl + D</kbd></b><p>Dozens of extra options: themes, backgrounds, card styles, layout, project defaults and window settings. Turn it off any time to go back to the standard look. Your advanced settings are kept.</p></div>
    <label class="toggle"><input type="checkbox" data-sb="adv" ${s.adv ? 'checked' : ''}><i></i></label></div>
  ${s.adv ? advancedHTML() : ''}
  <h4>Statuses <button class="mini" data-set="add-status">+ Add status</button></h4>
  <div class="statuses">${data.statuses.map((st, i) => { const n = data.projects.filter(p => p.status === st.id).length;
    return `<div class="status-row"><input type="color" data-stc="${i}" value="${st.color}"><input data-stn="${i}" value="${esc(st.name)}"><small class="mu">${n} project${n === 1 ? '' : 's'}</small><button class="x" data-set="status-up" data-i="${i}" title="Move up">↑</button>${n ? '<button class="x" style="visibility:hidden">✕</button>' : `<button class="x" data-set="del-status" data-i="${i}" title="Delete status">✕</button>`}</div>`; }).join('')}</div>
  <h4>Updates</h4>
  <div class="upd-box" id="updBox"><small class="mu">Checking…</small></div>
  <h4>Backup</h4>
  <div class="row-btns"><button class="ghost" data-set="export">⬇ Export backup</button><button class="ghost" data-set="import">⬆ Import backup</button></div>`;
  $('#modal').classList.remove('hidden');
  $('#sheet').scrollTop = keep;
  filterAdv();
  fillUpdBox();
}
let advTab = 'theme', advQuery = '';
function advRow(o) {
  const A = data.adv, B = BASES.find(b => b.id === A.base) || BASES[0];
  const t = `data-tab="${o.tab}"`, note = o.note ? `<small class="opt-note mu">${o.note}</small>` : '';
  const changed = o.k && JSON.stringify(A[o.k]) !== JSON.stringify(o.def) ? ' changed' : '';
  switch (o.type) {
    case 'head': return `<h5 class="opt-head" ${t}>${o.label}</h5>`;
    case 'bases': return `<div class="opt bases-row" ${t} data-label="base theme ${BASES.map(b => b.name).join(' ')}"><div class="bases">${BASES.map(b => `<button class="base ${A.base === b.id ? 'on' : ''}" data-set="base" data-id="${b.id}"><i style="background:linear-gradient(135deg,${b.bg} 0 45%,${b.surface} 45% 75%,${data.settings.themeA} 75%)"></i>${b.name}</button>`).join('')}</div></div>`;
    case 'toggle': return `<label class="opt toggle${changed}" ${t}><input type="checkbox" data-advb="${o.k}" ${A[o.k] ? 'checked' : ''}><i></i>${o.label}</label>`;
    case 'slider': return `<label class="opt ctl${changed}" ${t}><span>${o.label}</span><input type="range" data-adv="${o.k}" data-unit="${o.unit}" min="${o.min}" max="${o.max}" step="${o.step}" value="${A[o.k]}"><output data-out="${o.k}">${A[o.k]}${o.unit}</output></label>${note ? `<div class="opt" ${t}>${note}</div>` : ''}`;
    case 'choice': return `<div class="opt ctl${changed}" ${t}><span>${o.label}</span><div class="chips">${o.choices.map(([v, l]) => `<button class="${A[o.k] === v ? 'on' : ''}" data-set="adv-choice" data-k="${o.k}" data-v="${v}" data-num="${typeof v === 'number' ? 1 : ''}">${l}</button>`).join('')}</div><span></span></div>`;
    case 'color': return `<div class="opt ctl${changed}" ${t}><span>${o.label}</span><div class="colors"><input type="color" data-adv="${o.k}" value="${A[o.k] || B[o.from]}"><small>${A[o.k] ? 'Custom' : 'From theme'}</small>${A[o.k] ? `<button class="mini" data-set="adv-reset" data-k="${o.k}">Reset</button>` : ''}</div><span></span></div>`;
    case 'text': return `<label class="opt ctl${changed}" ${t}><span>${o.label}</span><input data-adv="${o.k}" value="${esc(A[o.k])}" placeholder="${esc(o.placeholder || '')}"><span></span></label>${note ? `<div class="opt" ${t}>${note}</div>` : ''}`;
    case 'font': return `<div class="opt ctl${changed}" ${t}><span>${o.label}</span>${dropdown('font', FONTS.map(f => ({ v: f.v, l: f.l })), A.font, v => { data.adv.font = v; saveNow(); render(); openSettings(); })}<span></span></div>`;
    case 'status': return `<div class="opt ctl${changed}" ${t}><span>${o.label}</span>${dropdown('st-' + o.k, [{ v: '', l: o.none }, ...data.statuses.map(st => ({ v: st.id, l: st.name, c: st.color }))], A[o.k], v => { data.adv[o.k] = v; saveNow(); render(); openSettings(); })}<span></span></div>`;
    case 'image': return `<div class="opt ctl${changed}" ${t}><span>${o.label}</span><div class="row-btns">${A.bgImage ? `<span class="img-thumb" style="background-image:url('${A.bgImage}')"></span>` : ''}<button class="mini" data-set="bg-pick">${A.bgImage ? 'Change picture' : 'Choose picture…'}</button>${A.bgImage ? '<button class="mini" data-set="bg-remove">Remove</button>' : ''}</div><span></span></div>
      <div class="opt" ${t}><small class="opt-note mu">Choosing a picture switches the background style to “Picture”.</small></div>`;
    case 'tags': { const tags = allTags(), on = A[o.k] || [];
      return `<div class="opt ctl${changed}" ${t} data-label="tags ${esc(tags.join(' '))}"><span>${o.label}</span><div class="chips wrap">${tags.length ? tags.map(g => `<button class="${on.includes(g) ? 'on' : ''}" data-set="adv-tag" data-k="${o.k}" data-v="${esc(g)}">${esc(g)}</button>`).join('') : '<small class="mu">Add tags to your projects first.</small>'}</div>${on.length ? `<button class="mini" data-set="adv-reset" data-k="${o.k}">All</button>` : '<span></span>'}</div>`; }
    case 'keys': return `<div class="opt keys" ${t} data-label="keyboard shortcuts ctrl"><kbd>Ctrl + D</kbd><span>Advanced mode on/off</span><kbd>Ctrl + B</kbd><span>Hide/show the sidebar (Advanced mode)</span><kbd>Ctrl + ,</kbd><span>Open settings</span><kbd>Ctrl + N</kbd><span>New project</span><kbd>Ctrl + F</kbd><span>Search</span><kbd>Esc</kbd><span>Close a panel or menu</span><kbd>Enter</kbd><span>Add a step or log entry</span><kbd>Win + .</kbd><span>Emoji picker (project icons)</span></div>`;
    case 'actions': return `<div class="opt" ${t} data-label="data folder export import theme markdown reset"><div class="row-btns">
      ${bridge && bridge.openData ? '<button class="ghost" data-set="open-data">📂 Open data folder</button>' : ''}
      <button class="ghost" data-set="theme-export">🎨 Export my theme</button><button class="ghost" data-set="theme-import">🎨 Import a theme</button>
      <button class="ghost" data-set="md-export">📝 Export projects as Markdown</button>
      <button class="ghost danger" data-set="adv-reset-all">Reset all advanced settings</button></div></div>`;
  }
  return '';
}
function advancedHTML() {
  const counts = Object.fromEntries(ADV_TABS.map(t => [t.id, ADV_OPTIONS.filter(o => o.tab === t.id && o.k && JSON.stringify(data.adv[o.k]) !== JSON.stringify(o.def)).length]));
  return `<div class="adv-zone ${advQuery ? 'searching' : ''}" data-active="${advTab}">
    <div class="adv-bar"><input class="adv-search" data-advq value="${esc(advQuery)}" placeholder="🔍 Search ${ADV_OPTIONS.filter(o => o.k).length} advanced options…"></div>
    <div class="adv-tabs">${ADV_TABS.map(t => `<button data-set="adv-tab" data-tab="${t.id}" class="${advTab === t.id ? 'on' : ''}">${t.label}${counts[t.id] ? `<em>${counts[t.id]}</em>` : ''}</button>`).join('')}</div>
    <div class="adv-body">${ADV_OPTIONS.map(advRow).join('')}<p class="adv-empty mu">No options match your search.</p></div>
  </div>`;
}
function filterAdv() {
  const z = $('.adv-zone', S); if (!z) return;
  const q = advQuery.trim().toLowerCase();
  z.classList.toggle('searching', !!q);
  let any = false;
  z.querySelectorAll('.opt').forEach(el => {
    const hit = !q || (el.textContent + ' ' + (el.dataset.label || '')).toLowerCase().includes(q);
    el.classList.toggle('miss', !hit); if (hit) any = true;
  });
  z.classList.toggle('none', !!q && !any);
}
function confetti() {
  if (opt('motion') === 'off') return;
  const c = document.createElement('canvas'), x = c.getContext('2d'), W = c.width = innerWidth, H = c.height = innerHeight;
  c.className = 'confetti'; document.body.appendChild(c);
  const cols = [data.settings.themeA, data.settings.themeB, '#ff7eb6', '#ffc46b', '#7be38a', '#ffffff'];
  const ps = Array.from({ length: 160 }, () => ({ x: W / 2 + (Math.random() - .5) * 200, y: H * .55, vx: (Math.random() - .5) * 16, vy: -Math.random() * 18 - 6, s: Math.random() * 6 + 4, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[Math.random() * cols.length | 0] }));
  const t0 = performance.now();
  (function frame(t) {
    x.clearRect(0, 0, W, H);
    ps.forEach(p => { p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); });
    if (t - t0 < 2600) requestAnimationFrame(frame); else c.remove();
  })(t0);
}
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
}
function projectsMarkdown() {
  const out = [`# ${data.profile.name || 'Eric'}'s projects`, '', `_Exported ${fmtDate(today())}_`, ''];
  data.projects.forEach(p => {
    const v = prog(p);
    out.push(`## ${p.emoji} ${p.name}`, '', `**Status:** ${statusOf(p.status).name}${v != null ? ` · **Progress:** ${v}%` : ''}${p.tags.length ? ` · **Tags:** ${p.tags.join(', ')}` : ''}`, '');
    if (p.desc) out.push(p.desc, '');
    p.fields.filter(f => f.k || f.v).forEach(f => out.push(`- **${f.k}:** ${f.v}`));
    if (p.fields.length) out.push('');
    p.sections.forEach(sct => { out.push(`### ${sct.title}`, ''); sct.items.forEach(i => out.push(`- [${i.done ? 'x' : ' '}] ${i.text}`)); out.push(''); });
    if (p.log.length) { out.push('### Log', ''); [...p.log].sort((a, b) => b.date.localeCompare(a.date)).forEach(l => out.push(`- ${fmtDate(l.date)}: ${l.text}`)); out.push(''); }
  });
  return out.join('\n');
}
let upd = { state: 'idle' };
function updText(u) {
  switch (u.state) {
    case 'checking': return 'Checking for updates…';
    case 'latest': return 'You have the latest version ✓';
    case 'downloading': return `Downloading v${esc(u.version)}… ${u.percent || 0}%`;
    case 'ready': return `Version <b>v${esc(u.version)}</b> is ready to install.`;
    case 'error': return 'Couldn\'t check for updates (are you offline?). It will try again later.';
    case 'dev': return 'Updates work in the installed app.';
    default: return 'Updates are checked automatically.';
  }
}
function fillUpdBox() {
  const box = $('#updBox'); if (!box) return;
  box.innerHTML = `<div class="upd-line"><span>Installed version <b>v${bridge ? bridge.version() : '–'}</b></span><span class="mu">${updText(upd)}</span></div>
    ${upd.state === 'downloading' ? `<div class="bar"><i style="width:${upd.percent || 0}%"></i></div>` : ''}
    <small class="mu">Updates download by themselves in the background. When one is ready you'll see a banner. Click restart and you're done. Your projects are kept.</small>
    <div class="row-btns">${upd.state === 'ready' ? '<button class="primary" data-set="update-install">Restart & update</button>' : ''}<button class="ghost" data-set="update-check" ${upd.state === 'checking' || upd.state === 'downloading' ? 'disabled' : ''}>Check for updates</button></div>`;
}
function showUpdBanner() {
  if (upd.state !== 'ready' || $('#updBanner')) return;
  const b = document.createElement('div'); b.id = 'updBanner'; b.className = 'upd-banner';
  b.innerHTML = `<span>✨ Update <b>v${esc(upd.version)}</b> is ready</span><button class="primary" id="updGo">Restart now</button><button class="x" id="updX" title="Later (installs when you close the app)">Later</button>`;
  document.body.appendChild(b); requestAnimationFrame(() => b.classList.add('show'));
  $('#updX').onclick = () => b.remove();
  $('#updGo').onclick = () => { saveNow(); bridge.installUpdate(); };
}
if (bridge && bridge.onUpdate) {
  bridge.onUpdate(u => { upd = u; fillUpdBox(); showUpdBanner(); });
  bridge.updateState().then(u => { upd = u; showUpdBanner(); });
}
const S = $('#sheet');
S.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (d.p) data.profile[d.p] = t.value;
  else if (d.sc) { data.settings[d.sc] = t.value; }
  else if (d.stn !== undefined) data.statuses[d.stn].name = t.value;
  else if (d.stc !== undefined) data.statuses[d.stc].color = t.value;
  else if (d.advq !== undefined) { advQuery = t.value; return filterAdv(); }
  else if (d.adv) {
    data.adv[d.adv] = t.type === 'range' ? +t.value : t.value;
    const o = $(`[data-out="${d.adv}"]`, S); if (o) o.textContent = t.value + (d.unit || '');
  }
  else return;
  save(); render();
});
S.addEventListener('change', e => {
  const d = e.target.dataset;
  if (d.sb) { data.settings[d.sb] = e.target.checked; save(); render(); if (d.sb === 'adv') { openSettings(); toast(e.target.checked ? 'Advanced mode on' : 'Back to the standard look'); } }
  if (d.advb) { data.adv[d.advb] = e.target.checked; save(); render(); openSettings(); }
  if (d.adv && e.target.type === 'range') openSettings();
  if (d.sc || (d.adv && e.target.type === 'color')) openSettings();
});
S.addEventListener('click', async e => {
  const b = e.target.closest('[data-set]'); if (!b) return; const a = b.dataset.set, i = +b.dataset.i;
  switch (a) {
    case 'close': return closeModal();
    case 'avatar': return $('#avatarFile').click();
    case 'rm-avatar': data.profile.avatar = null; break;
    case 'theme': data.settings.themeA = b.dataset.a; data.settings.themeB = b.dataset.b; break;
    case 'add-status': data.statuses.push({ id: uid(), name: 'New status', color: SWATCH[data.statuses.length % SWATCH.length] }); break;
    case 'del-status': if (filter === data.statuses[i].id) filter = 'all'; data.statuses.splice(i, 1); break;
    case 'status-up': move(data.statuses, i); break;
    case 'base': data.adv.base = b.dataset.id; data.adv.bg = data.adv.surface = data.adv.tx = data.adv.glowC = ''; break;
    case 'adv-tab': advTab = b.dataset.tab; advQuery = ''; openSettings(); $('#sheet .adv-zone').scrollIntoView({ block: 'start' }); return;
    case 'adv-choice': { const v = b.dataset.v; data.adv[b.dataset.k] = b.dataset.num ? +v : v === 'true' ? true : v === 'false' ? false : v; break; }
    case 'adv-tag': { const k = b.dataset.k, v = b.dataset.v, a = (data.adv[k] || []).slice(); data.adv[k] = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; break; }
    case 'bg-pick': return $('#bgFile').click();
    case 'bg-remove': data.adv.bgImage = ''; if (data.adv.bgStyle === 'image') data.adv.bgStyle = 'blobs'; break;
    case 'theme-export': {
      const { bgImage, ...rest } = data.adv;
      download('eric-tracker-theme.json', JSON.stringify({ type: 'eric-tracker-theme', version: 1, themeA: data.settings.themeA, themeB: data.settings.themeB, adv: rest }, null, 2), 'application/json');
      return toast('Theme exported');
    }
    case 'theme-import': return $('#themeFile').click();
    case 'md-export': download(`projects-${today()}.md`, projectsMarkdown(), 'text/markdown'); return toast('Projects exported as Markdown');
    case 'adv-reset': data.adv[b.dataset.k] = ADV_DEFAULTS[b.dataset.k]; break;
    case 'adv-reset-all': { const before = JSON.stringify(data.adv); data.adv = { ...ADV_DEFAULTS }; saveNow(); render(); openSettings();
      return toast('Advanced settings reset', () => { data.adv = JSON.parse(before); saveNow(); render(); openSettings(); }); }
    case 'open-data': return bridge.openData();
    case 'export': return exportData();
    case 'import': return $('#importFile').click();
    case 'update-check': if (bridge) { upd = { state: 'checking' }; fillUpdBox(); upd = await bridge.checkUpdate(); fillUpdBox(); showUpdBanner(); } return;
    case 'update-install': saveNow(); return bridge.installUpdate();
  }
  saveNow(); render(); openSettings();
});
const closeModal = () => $('#modal').classList.add('hidden');
$('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(); });

// ---------- background picture & theme import (Advanced mode) ----------
$('#bgFile').onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const img = new Image(), url = URL.createObjectURL(f);
  img.onload = () => {
    const k = Math.min(1, 1920 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    data.adv.bgImage = c.toDataURL('image/jpeg', 0.85); data.adv.bgStyle = 'image'; saveNow(); render(); refreshSettings(); toast('Background picture set');
  };
  img.onerror = () => toast('Could not read that image');
  img.src = url;
};
$('#themeFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const t = JSON.parse(await f.text()); if (t.type !== 'eric-tracker-theme' || !t.adv) throw 0;
    const before = JSON.stringify({ adv: data.adv, a: data.settings.themeA, b: data.settings.themeB });
    for (const k in t.adv) if (k in ADV_DEFAULTS && k !== 'bgImage') data.adv[k] = t.adv[k];
    if (t.themeA) data.settings.themeA = t.themeA; if (t.themeB) data.settings.themeB = t.themeB;
    data.settings.adv = true; saveNow(); render(); refreshSettings();
    toast('Theme imported', () => { const o = JSON.parse(before); data.adv = o.adv; data.settings.themeA = o.a; data.settings.themeB = o.b; saveNow(); render(); refreshSettings(); });
  } catch { toast('That file is not a theme'); }
};

// ---------- profile picture ----------
$('#avatarBtn').onclick = () => $('#avatarFile').click();
$('#avatarFile').onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const img = new Image(), url = URL.createObjectURL(f);
  img.onload = () => {
    const c = document.createElement('canvas'), N = 320, m = Math.min(img.width, img.height); c.width = c.height = N;
    c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, N, N);
    data.profile.avatar = c.toDataURL('image/jpeg', 0.9); URL.revokeObjectURL(url); saveNow(); render();
    if (!$('#modal').classList.contains('hidden')) openSettings(); toast('Profile picture updated');
  };
  img.onerror = () => toast('Could not read that image');
  img.src = url;
};

// ---------- backup ----------
function exportData() {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = `eric-projects-backup-${today()}.json`; a.click(); toast('Backup saved');
}
$('#importFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const d = JSON.parse(await f.text()); if (!Array.isArray(d.projects)) throw 0;
    const before = JSON.stringify(data);
    data = loadData(JSON.stringify(d)); saveNow(); render(); openSettings();
    toast('Backup restored', () => { data = loadData(before); saveNow(); render(); if (!$('#modal').classList.contains('hidden')) openSettings(); });
  } catch { toast('That file is not a valid backup'); }
};

// ---------- main view events ----------
$('#nav').addEventListener('click', e => { const b = e.target.closest('[data-filter]'); if (b) { filter = b.dataset.filter; data.settings.lastFilter = filter; save(); render(); } });
$('#grid').addEventListener('click', e => { const c = e.target.closest('.card'); if (c && opt('openOn') !== 'double') openProject(c.dataset.id); });
$('#grid').addEventListener('dblclick', e => { const c = e.target.closest('.card'); if (c && opt('openOn') === 'double') openProject(c.dataset.id); });
$('#q').addEventListener('input', e => { query = e.target.value.toLowerCase(); renderGrid(); });
$('#openSettings').onclick = openSettings;
function newProject() {
  const def = data.statuses.some(s => s.id === opt('defaultStatus')) ? opt('defaultStatus') : (data.statuses[0] || {}).id;
  const st = data.statuses.some(s => s.id === filter) ? filter : def;
  const secs = String(opt('defSections')).split(',').map(x => x.trim()).filter(Boolean).map(t => sec(t, []));
  const p = normProject({ name: '', emoji: String(opt('defEmoji')).trim() || '✨', status: st, progressMode: opt('defProgMode'), sections: secs, log: [{ id: uid(), date: today(), text: 'Project started' }] });
  data.projects.unshift(p); saveNow(); render(); openProject(p.id); setTimeout(() => $('.name-in', D).focus(), 250);
}
$('#add').onclick = newProject;

// drag to reorder (in "My order")
$('#advTools').addEventListener('click', e => {
  const b = e.target.closest('[data-tool]'); if (!b) return;
  if (b.dataset.tool === 'rev') data.adv.sortRev = !data.adv.sortRev;
  if (b.dataset.tool === 'view') data.adv.view = b.dataset.v;
  if (b.dataset.tool === 'clear') FILTER_KEYS.forEach(k => { data.adv[k] = JSON.parse(JSON.stringify(ADV_DEFAULTS[k])); });
  saveNow(); render();
});
let dragId = null;
$('#grid').addEventListener('dragstart', e => { const c = e.target.closest('.card'); if (!c) return; dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
$('#grid').addEventListener('dragend', e => { const c = e.target.closest('.card'); c && c.classList.remove('dragging'); document.querySelectorAll('.over').forEach(x => x.classList.remove('over')); });
$('#grid').addEventListener('dragover', e => {
  const col = e.target.closest('.bcol');
  if (col && dragId) { e.preventDefault(); document.querySelectorAll('.over').forEach(x => x.classList.remove('over')); col.classList.add('over'); return; }
  const c = e.target.closest('.card'); if (!c || !dragId) return; e.preventDefault(); document.querySelectorAll('.over').forEach(x => x.classList.remove('over')); if (c.dataset.id !== dragId) c.classList.add('over'); });
$('#grid').addEventListener('drop', e => {
  const col = e.target.closest('.bcol');
  if (col && dragId) {
    e.preventDefault(); const p = data.projects.find(x => x.id === dragId); dragId = null;
    if (p && p.status !== col.dataset.status) { p.status = col.dataset.status; touch(p); toast(`Moved to ${statusOf(p.status).name}`); }
    return render();
  }
  const c = e.target.closest('.card'); if (!c || !dragId || c.dataset.id === dragId) return; e.preventDefault();
  const ps = data.projects, from = ps.findIndex(p => p.id === dragId), [m] = ps.splice(from, 1);
  ps.splice(ps.findIndex(p => p.id === c.dataset.id) + (from <= ps.findIndex(p => p.id === c.dataset.id) ? 1 : 0), 0, m);
  dragId = null; saveNow(); renderGrid();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.querySelector('.dd-menu')) return closeDD();
  if (e.key === 'Escape') { if (!$('#modal').classList.contains('hidden')) closeModal(); else if (openId) closeDrawer(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'n') { e.preventDefault(); newProject(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); if (!opt('showSearch')) toast('The search box is hidden (Advanced → Layout)'); else $('#q').focus(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'd') { e.preventDefault(); toggleAdvanced(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'b' && data.settings.adv) { e.preventDefault(); data.adv.sideHidden = !data.adv.sideHidden; saveNow(); render(); refreshSettings(); }
  if (e.ctrlKey && e.key === ',') { e.preventDefault(); openSettings(); }
});
function refreshSettings() { if (!$('#modal').classList.contains('hidden')) openSettings(); }
function toggleAdvanced() {
  data.settings.adv = !data.settings.adv; saveNow(); render(); refreshSettings();
  toast(data.settings.adv ? '⚡ Advanced mode on (Ctrl + D)' : 'Standard look (Ctrl + D)');
}
setInterval(() => { if (!openId) renderGrid(); }, 60000);
filter = opt('startView') === 'pinned' ? 'pinned' : opt('startView') === 'last' && data.settings.lastFilter ? data.settings.lastFilter : 'all';
if (filter !== 'all' && filter !== 'pinned' && !data.statuses.some(x => x.id === filter)) filter = 'all';

// ---------- resizable sidebar (Advanced mode) ----------
(() => {
  const h = document.createElement('div'); h.className = 'side-handle'; h.title = 'Drag to resize · double-click to reset';
  document.querySelector('aside').appendChild(h);
  h.addEventListener('mousedown', e => {
    if (!data.settings.adv) return; e.preventDefault(); document.body.classList.add('resizing');
    const r = document.querySelector('aside').getBoundingClientRect(), right = opt('sidePos') === 'right';
    const move = ev => { data.adv.sideW = Math.max(200, Math.min(440, Math.round(right ? r.right - ev.clientX : ev.clientX - r.left))); applyTheme(); };
    const up = () => { document.body.classList.remove('resizing'); removeEventListener('mousemove', move); removeEventListener('mouseup', up); saveNow(); if (!$('#modal').classList.contains('hidden')) openSettings(); };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
  });
  h.addEventListener('dblclick', () => { data.adv.sideW = ADV_DEFAULTS.sideW; applyTheme(); saveNow(); });
})();
render();
