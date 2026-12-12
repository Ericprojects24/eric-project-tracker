const KEY = 'eric-projects-v1';
const bridge = window.api || null;
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let data = loadData((bridge && bridge.load()) || localStorage.getItem(KEY));
let filter = 'all', query = '', openId = null, saveTimer = null;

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
  t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), undo ? 7000 : 2200);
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
function ring(v, col, size = 62, sw = 6) {
  const r = size / 2 - sw / 2 - 1, C = 2 * Math.PI * r, c = size / 2;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}"><circle cx="${c}" cy="${c}" r="${r}" fill="none" style="stroke:rgba(var(--w),.1)" stroke-width="${sw}"/>${v == null ? '' : `<circle class="arc" cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - v / 100)}"/>`}</svg><span>${v == null ? '–' : v + '%'}</span></div>`;
}
function avatarHTML() { const a = data.profile.avatar; return a ? `<img src="${a}" alt="">` : `<span>${esc((data.profile.name || 'E')[0].toUpperCase())}</span>`; }

// ---------- theme ----------
// Advanced settings only take effect while Advanced mode is on; off = the standard look.
let lastTitlebar = '';
function applyTheme() {
  const s = data.settings, A = data.adv, on = !!s.adv, r = document.documentElement.style, cl = document.body.classList;
  const B = (on && BASES.find(b => b.id === A.base)) || BASES[0];
  const bg = (on && A.bg) || B.bg;
  const vars = {
    '--a': s.themeA, '--b': s.themeB, '--bg': bg, '--surface': (on && A.surface) || B.surface,
    '--title': on && A.bg ? bg : B.title, '--side': B.side, '--tx': (on && A.tx) || B.tx, '--mu': B.mu, '--w': B.w,
    '--c': (on && A.glowC) || B.c, '--glow': on ? A.glow / 100 : 1, '--bs': on ? A.blur / 100 : 1, '--rs': on ? A.radius / 100 : 1,
    '--font': ((on && FONTS.find(f => f.v === A.font)) || FONTS[0]).css,
    '--cardmin': (on ? A.cardMin : 310) + 'px', '--sidew': (on ? A.sideW : 256) + 'px',
  };
  for (const k in vars) r.setProperty(k, vars[k]);
  cl.toggle('noanim', !s.anim); cl.toggle('compact', !!s.compact); cl.toggle('adv', on); cl.toggle('light', !!B.light);
  cl.toggle('no-stats', on && !A.showStats); cl.toggle('no-tags', on && !A.showTags); cl.toggle('no-upd', on && !A.showUpdated);
  if (bridge && bridge.setZoom) bridge.setZoom(on ? A.zoom / 100 : 1);
  const tb = vars['--title'] + '|' + (B.light ? '#3a3f5c' : '#c9cdea');
  if (bridge && bridge.titlebar && tb !== lastTitlebar) { lastTitlebar = tb; bridge.titlebar(...tb.split('|')); }
}

// ---------- main view ----------
function render() {
  applyTheme();
  const P = data.profile, ps = data.projects;
  $('#avatarBtn').innerHTML = avatarHTML();
  $('#pname').textContent = P.name || 'Eric'; $('#ptag').textContent = P.tagline || '';
  $('#ver').textContent = bridge ? 'v' + bridge.version() : '';
  const h = new Date().getHours();
  const custom = data.settings.adv && data.adv.greeting.trim();
  $('#greet').textContent = custom ? custom.replace(/\{name\}/gi, P.name || 'Eric') : `${h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}, ${P.name || 'Eric'} 👋`;
  $('#sub').textContent = ps.length ? `You're tracking ${ps.length} project${ps.length > 1 ? 's' : ''}. Keep building.` : 'Your workshop is ready. Add your first project.';
  $('#sortDD').innerHTML = dropdown('sort', [{ v: 'manual', l: 'My order (drag)' }, { v: 'updated', l: 'Recently updated' }, { v: 'progress', l: 'Progress' }, { v: 'name', l: 'Name' }],
    data.settings.sort, v => { data.settings.sort = v; save(); render(); });

  const all = ps.flatMap(tracked), withP = ps.map(prog).filter(v => v != null);
  const last = ps.reduce((a, p) => Math.max(a, p.updated), 0);
  const st = [[ps.length, 'Projects'], [`${all.filter(i => i.done).length}<small>/${all.length}</small>`, 'Steps done'],
    [(withP.length ? Math.round(withP.reduce((a, b) => a + b, 0) / withP.length) : 0) + '%', 'Average progress'], [last ? ago(last) : '–', 'Last update']];
  $('#stats').innerHTML = st.map(([v, l], i) => `<div class="stat" style="animation-delay:${i * 60}ms"><b>${v}</b><span>${l}</span></div>`).join('');

  const tabs = [['all', 'All projects', ps.length, null], ['pinned', '★ Pinned', ps.filter(p => p.pinned).length, null],
    ...data.statuses.map(s => [s.id, s.name, ps.filter(p => p.status === s.id).length, s.color])];
  $('#nav').innerHTML = tabs.map(([k, l, n, c]) => `<button data-filter="${esc(k)}" class="${filter === k ? 'on' : ''}">${c ? `<i class="dot" style="background:${c}"></i>` : ''}<span>${esc(l)}</span><em>${n}</em></button>`).join('');
  renderGrid();
}

function renderGrid() {
  let list = data.projects.filter(p => (filter === 'all' || (filter === 'pinned' ? p.pinned : p.status === filter)) &&
    [p.name, p.desc, p.tags.join(' '), ...p.fields.map(f => f.v), ...p.sections.flatMap(s => s.items.map(i => i.text))].join(' ').toLowerCase().includes(query));
  const s = data.settings.sort;
  if (s === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
  if (s === 'progress') list.sort((a, b) => (prog(b) ?? -1) - (prog(a) ?? -1));
  if (s === 'updated') list.sort((a, b) => b.updated - a.updated);
  list.sort((a, b) => b.pinned - a.pinned);
  const drag = s === 'manual';
  $('#grid').innerHTML = list.length ? list.map((p, i) => {
    const st = statusOf(p.status), col = colorOf(p), v = prog(p), it = tracked(p), nx = nextStep(p);
    return `<div class="card ${openId === p.id ? 'sel' : ''}" data-id="${p.id}" ${drag ? 'draggable="true"' : ''} style="--col:${col};animation-delay:${Math.min(i, 12) * 40}ms">
      <div class="row top"><div class="ttl"><div class="emo">${esc(p.emoji)}</div><div><span class="badge" style="background:${st.color}">${esc(st.name)}</span>${p.pinned ? '<span class="pin">★</span>' : ''}<h3>${esc(p.name)}</h3></div></div>${ring(v, col)}</div>
      <p class="desc">${esc(p.desc) || '<i>No description yet.</i>'}</p>
      ${data.settings.showNext && nx ? `<div class="next"><b>Next</b>${esc(nx.text)}</div>` : ''}
      <div class="tags">${p.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}${it.length ? `<span class="tag">✓ ${it.filter(x => x.done).length}/${it.length}</span>` : ''}<span class="tag upd">${ago(p.updated)}</span></div></div>`;
  }).join('') : `<div class="empty"><h2>${data.projects.length ? 'Nothing matches' : 'No projects yet'}</h2><p>${data.projects.length ? 'Try a different filter or search.' : 'Add the things you\'ve built or are building.'}</p></div>`;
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
      <div class="items">${s.items.map((t, ii) => `<div class="item ${t.done ? 'done' : ''}">
        <label class="chk"><input type="checkbox" data-act-change="check" data-s="${si}" data-i="${ii}" ${t.done ? 'checked' : ''}><i></i></label>
        <textarea class="it-text auto" rows="1" data-it="${si}.${ii}">${esc(t.text)}</textarea>
        <button class="x" data-act="item-up" data-s="${si}" data-i="${ii}" title="Move up">↑</button><button class="x" data-act="del-item" data-s="${si}" data-i="${ii}">✕</button></div>`).join('')}</div>
      <input class="add-item" data-add="${si}" placeholder="+ Add a step, press Enter">
    </div>`;
  }).join('') || '<small class="mu">No checklists yet. Add a section like “Done”, “Next up” or “Ideas”.</small>'}

  <h4>Progress log</h4>
  <div class="log-add"><input type="date" id="logDate" value="${today()}"><input id="logText" placeholder="What did you do? Press Enter"><button class="mini" data-act="add-log">Add</button></div>
  <div class="timeline">${[...p.log].sort((a, b) => b.date.localeCompare(a.date)).map(l => `<div class="ev"><i></i><div><small>${esc(new Date(l.date + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }))}</small><p>${esc(l.text)}</p></div><button class="x" data-act="del-log" data-id="${l.id}">✕</button></div>`).join('') || '<small class="mu">Log milestones and updates here.</small>'}</div>

  <div class="d-foot"><small class="mu">Created ${new Date(p.created).toLocaleDateString()} · autosaved</small><button class="ghost danger" data-act="delete">Delete project</button></div>`;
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
  if (a === 'check') { const it = p.sections[t.dataset.s].items[t.dataset.i]; it.done = t.checked; if (t.checked) toast('Nice! Step done ✓'); }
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
  <div class="adv-head"><div><b>Advanced mode</b><p>More themes, colours, fonts, sizes, a resizable sidebar and extra options. Turn it off any time to go back to the standard look. Your advanced settings are kept.</p></div>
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
  fillUpdBox();
}
const PILL = '<span class="adv-pill">Advanced</span>';
function advancedHTML() {
  const A = data.adv;
  const slider = (k, label, min, max, unit, step = 1) => `<label class="ctl"><span>${label}</span><input type="range" data-adv="${k}" min="${min}" max="${max}" step="${step}" value="${A[k]}"><output data-out="${k}">${A[k]}${unit}</output></label>`;
  const color = (k, label, fallback) => `<div class="ctl"><span>${label}</span><div class="colors"><input type="color" data-adv="${k}" value="${A[k] || fallback}"><small>${A[k] ? 'Custom' : 'From theme'}</small>${A[k] ? `<button class="mini" data-set="adv-reset" data-k="${k}">Reset</button>` : ''}</div><span></span></div>`;
  const B = BASES.find(b => b.id === A.base) || BASES[0];
  const tog = (k, label) => `<label class="toggle"><input type="checkbox" data-advb="${k}" ${A[k] ? 'checked' : ''}><i></i>${label}</label>`;
  return `<div class="adv-zone">
  <h4>Base theme ${PILL}</h4>
  <div class="bases">${BASES.map(b => `<button class="base ${A.base === b.id ? 'on' : ''}" data-set="base" data-id="${b.id}"><i style="background:linear-gradient(135deg,${b.bg} 0 45%,${b.surface} 45% 75%,${data.settings.themeA} 75%)"></i>${b.name}</button>`).join('')}</div>
  <h4>Custom colours ${PILL}</h4>
  ${color('bg', 'Background', B.bg)}${color('surface', 'Panels & menus', B.surface)}${color('tx', 'Text', B.tx)}${color('glowC', 'Glow colour', B.c)}
  <h4>Look & feel ${PILL}</h4>
  <div class="ctl"><span>Font</span>${dropdown('font', FONTS.map(f => ({ v: f.v, l: f.l })), A.font, v => { data.adv.font = v; saveNow(); render(); openSettings(); })}<span></span></div>
  ${slider('zoom', 'Interface size', 80, 130, '%', 5)}${slider('glow', 'Background glow', 0, 200, '%', 5)}${slider('blur', 'Glass blur', 0, 200, '%', 5)}${slider('radius', 'Corner roundness', 0, 200, '%', 5)}
  <h4>Layout ${PILL}</h4>
  ${slider('sideW', 'Sidebar width', 200, 440, 'px', 4)}<small class="mu" style="margin:-2px 0 8px">Tip: you can also drag the sidebar's right edge. Double-click the edge to reset it.</small>
  ${slider('cardMin', 'Card size', 240, 440, 'px', 10)}
  <div class="toggles">${tog('showStats', 'Show the stats row')}${tog('showTags', 'Show tags on cards')}${tog('showUpdated', 'Show “updated” time on cards')}</div>
  <h4>Behaviour ${PILL}</h4>
  <label class="ctl"><span>Custom greeting</span><input data-adv="greeting" value="${esc(A.greeting)}" placeholder="Automatic (Good morning, …)"><span></span></label>
  <small class="mu" style="margin:-2px 0 8px">Use {name} for your name, e.g. “Let's build, {name} 🚀”.</small>
  <div class="ctl"><span>New projects start as</span>${dropdown('defstatus', [{ v: '', l: 'First status in the list' }, ...data.statuses.map(st => ({ v: st.id, l: st.name, c: st.color }))], A.defaultStatus, v => { data.adv.defaultStatus = v; saveNow(); openSettings(); })}<span></span></div>
  <h4>Keyboard shortcuts ${PILL}</h4>
  <div class="keys"><kbd>Ctrl + N</kbd><span>New project</span><kbd>Ctrl + F</kbd><span>Search</span><kbd>Esc</kbd><span>Close a panel or menu</span><kbd>Enter</kbd><span>Add a step or log entry</span><kbd>Win + .</kbd><span>Emoji picker (for project icons)</span></div>
  <h4>Data ${PILL}</h4>
  <div class="row-btns">${bridge && bridge.openData ? '<button class="ghost" data-set="open-data">📂 Open data folder</button>' : ''}<button class="ghost danger" data-set="adv-reset-all">Reset advanced settings</button></div>
  </div>`;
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
  else if (d.adv) {
    data.adv[d.adv] = t.type === 'range' ? +t.value : t.value;
    const o = $(`[data-out="${d.adv}"]`, S); if (o) o.textContent = t.value + (d.adv === 'sideW' || d.adv === 'cardMin' ? 'px' : '%');
  }
  else return;
  save(); render();
});
S.addEventListener('change', e => {
  const d = e.target.dataset;
  if (d.sb) { data.settings[d.sb] = e.target.checked; save(); render(); if (d.sb === 'adv') { openSettings(); toast(e.target.checked ? 'Advanced mode on' : 'Back to the standard look'); } }
  if (d.advb) { data.adv[d.advb] = e.target.checked; save(); render(); }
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
$('#nav').addEventListener('click', e => { const b = e.target.closest('[data-filter]'); if (b) { filter = b.dataset.filter; render(); } });
$('#grid').addEventListener('click', e => { const c = e.target.closest('.card'); if (c) openProject(c.dataset.id); });
$('#q').addEventListener('input', e => { query = e.target.value.toLowerCase(); renderGrid(); });
$('#openSettings').onclick = openSettings;
function newProject() {
  const def = data.settings.adv && data.statuses.some(s => s.id === data.adv.defaultStatus) ? data.adv.defaultStatus : (data.statuses[0] || {}).id;
  const st = data.statuses.some(s => s.id === filter) ? filter : def;
  const p = normProject({ name: '', emoji: '✨', status: st, sections: [sec('Checklist', [])], log: [{ id: uid(), date: today(), text: 'Project started' }] });
  data.projects.unshift(p); saveNow(); render(); openProject(p.id); setTimeout(() => $('.name-in', D).focus(), 250);
}
$('#add').onclick = newProject;

// drag to reorder (in "My order")
let dragId = null;
$('#grid').addEventListener('dragstart', e => { const c = e.target.closest('.card'); if (!c) return; dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
$('#grid').addEventListener('dragend', e => { const c = e.target.closest('.card'); c && c.classList.remove('dragging'); document.querySelectorAll('.over').forEach(x => x.classList.remove('over')); });
$('#grid').addEventListener('dragover', e => { const c = e.target.closest('.card'); if (!c || !dragId) return; e.preventDefault(); document.querySelectorAll('.over').forEach(x => x.classList.remove('over')); if (c.dataset.id !== dragId) c.classList.add('over'); });
$('#grid').addEventListener('drop', e => {
  const c = e.target.closest('.card'); if (!c || !dragId || c.dataset.id === dragId) return; e.preventDefault();
  const ps = data.projects, from = ps.findIndex(p => p.id === dragId), [m] = ps.splice(from, 1);
  ps.splice(ps.findIndex(p => p.id === c.dataset.id) + (from <= ps.findIndex(p => p.id === c.dataset.id) ? 1 : 0), 0, m);
  dragId = null; saveNow(); renderGrid();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.querySelector('.dd-menu')) return closeDD();
  if (e.key === 'Escape') { if (!$('#modal').classList.contains('hidden')) closeModal(); else if (openId) closeDrawer(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'n') { e.preventDefault(); newProject(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); $('#q').focus(); }
});
setInterval(() => { if (!openId) renderGrid(); }, 60000);

// ---------- resizable sidebar (Advanced mode) ----------
(() => {
  const h = document.createElement('div'); h.className = 'side-handle'; h.title = 'Drag to resize · double-click to reset';
  document.querySelector('aside').appendChild(h);
  h.addEventListener('mousedown', e => {
    if (!data.settings.adv) return; e.preventDefault(); document.body.classList.add('resizing');
    const left = document.querySelector('aside').getBoundingClientRect().left;
    const move = ev => { data.adv.sideW = Math.max(200, Math.min(440, Math.round(ev.clientX - left))); applyTheme(); };
    const up = () => { document.body.classList.remove('resizing'); removeEventListener('mousemove', move); removeEventListener('mouseup', up); saveNow(); if (!$('#modal').classList.contains('hidden')) openSettings(); };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
  });
  h.addEventListener('dblclick', () => { data.adv.sideW = ADV_DEFAULTS.sideW; applyTheme(); saveNow(); });
})();
render();
