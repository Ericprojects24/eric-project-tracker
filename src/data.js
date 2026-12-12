// Defaults and data migration. Project data itself is stored only on the user's PC, never in this code.
const uid = () => Math.random().toString(36).slice(2, 10);
const today = () => new Date().toISOString().slice(0, 10);

const DEFAULT_STATUSES = [
  { id: 'active', name: 'Active', color: '#4de1c1' },
  { id: 'published', name: 'Published', color: '#ff7eb6' },
  { id: 'win', name: 'Major win', color: '#ffc46b' },
  { id: 'created', name: 'Created', color: '#a08bff' },
  { id: 'planned', name: 'Planned', color: '#6fa8ff' },
  { id: 'paused', name: 'On hold', color: '#9aa0c3' },
  { id: 'done', name: 'Completed', color: '#7be38a' },
];

const THEMES = [
  { name: 'Aurora', a: '#8b7bff', b: '#4de1c1' },
  { name: 'Sunset', a: '#ff7e5f', b: '#feb47b' },
  { name: 'Ocean', a: '#4f8cff', b: '#00e0ff' },
  { name: 'Forest', a: '#2fbf71', b: '#b6f36b' },
  { name: 'Rose', a: '#f857a6', b: '#ff9a8b' },
  { name: 'Gold', a: '#f5a623', b: '#ffe066' },
];

const item = (text, done = false) => ({ id: uid(), text, done });
const sec = (title, items, track = true) => ({ id: uid(), title, track, items });

function normProject(p) {
  const now = Date.now();
  return {
    id: p.id || uid(), name: p.name || 'Untitled', emoji: p.emoji || '📁', color: p.color || null,
    desc: p.desc || '', status: p.status || 'active', pinned: !!p.pinned,
    progressMode: p.progressMode || 'auto', progress: +p.progress || 0,
    tags: p.tags || [], fields: p.fields || [], sections: p.sections || [], log: p.log || [],
    created: p.created || now, updated: p.updated || now,
  };
}

function loadData(raw) {
  let d = {};
  try { d = JSON.parse(raw || '{}') || {}; } catch { d = {}; }
  // v1 -> v2 migration (v1 had a flat "tasks" list)
  (d.projects || []).forEach(p => {
    if (p.tasks) { if (p.tasks.length) p.sections = [sec('Checklist', p.tasks.map(t => item(t.text, t.done)))]; else p.progressMode = 'manual'; delete p.tasks; }
  });
  d.v = 2;
  d.profile = Object.assign({ name: 'Eric', tagline: "Eric's workshop", avatar: null }, d.profile);
  d.settings = Object.assign({ themeA: THEMES[0].a, themeB: THEMES[0].b, anim: true, compact: false, sort: 'manual', showNext: true }, d.settings);
  d.statuses = d.statuses || DEFAULT_STATUSES.map(s => ({ ...s }));
  d.projects = (d.projects || []).map(normProject);
  // make sure every project has a known status
  d.projects.forEach(p => { if (!d.statuses.some(s => s.id === p.status)) d.statuses.push({ id: p.status, name: p.status, color: '#9aa0c3' }); });
  return d;
}
