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

// Base themes (Advanced mode). "midnight" is the standard look.
const BASES = [
  { id: 'midnight', name: 'Midnight', bg: '#0b0d17', surface: '#12152a', title: '#0d0f1d', side: 'rgba(10,12,24,.55)', tx: '#eef0ff', mu: '#9aa0c3', w: '255,255,255', c: '#ff7eb6' },
  { id: 'space', name: 'Deep space', bg: '#050609', surface: '#0d0f17', title: '#07080d', side: 'rgba(6,7,12,.6)', tx: '#e9ebf7', mu: '#8a8fab', w: '255,255,255', c: '#5b6cff' },
  { id: 'graphite', name: 'Graphite', bg: '#141517', surface: '#1d1f22', title: '#18191c', side: 'rgba(22,23,26,.7)', tx: '#ececee', mu: '#9b9da4', w: '255,255,255', c: '#8a8f98' },
  { id: 'plum', name: 'Plum', bg: '#120a18', surface: '#1d1127', title: '#160c1d', side: 'rgba(20,10,28,.6)', tx: '#f6ecff', mu: '#b19cc4', w: '255,255,255', c: '#ff5fa2' },
  { id: 'forest', name: 'Forest night', bg: '#07110d', surface: '#0f1c17', title: '#0a1511', side: 'rgba(8,18,14,.6)', tx: '#e8f6ef', mu: '#93ae9f', w: '255,255,255', c: '#3fd18b' },
  { id: 'ocean', name: 'Deep ocean', bg: '#06101a', surface: '#0d1a29', title: '#08131f', side: 'rgba(6,16,26,.6)', tx: '#e6f2ff', mu: '#8ea7c0', w: '255,255,255', c: '#2bb5ff' },
  { id: 'daylight', name: 'Daylight', bg: '#eef0f7', surface: '#ffffff', title: '#e3e6f0', side: 'rgba(255,255,255,.65)', tx: '#1b1e33', mu: '#5d6386', w: '0,0,0', c: '#ff7eb6', light: true },
  { id: 'paper', name: 'Paper', bg: '#f3ede3', surface: '#fffaf1', title: '#e8e0d2', side: 'rgba(255,250,241,.7)', tx: '#2b2520', mu: '#7a6f63', w: '0,0,0', c: '#e0915a', light: true },
];
const FONTS = [
  { v: 'segoe', l: 'Segoe UI (default)', css: "'Segoe UI Variable','Segoe UI',system-ui,sans-serif" },
  { v: 'bahn', l: 'Bahnschrift', css: "Bahnschrift,'Segoe UI',sans-serif" },
  { v: 'verdana', l: 'Verdana', css: "Verdana,'Segoe UI',sans-serif" },
  { v: 'trebuchet', l: 'Trebuchet MS', css: "'Trebuchet MS','Segoe UI',sans-serif" },
  { v: 'georgia', l: 'Georgia (serif)', css: "Georgia,'Times New Roman',serif" },
  { v: 'cascadia', l: 'Cascadia Code (mono)', css: "'Cascadia Code',Consolas,monospace" },
];
const ADV_DEFAULTS = {
  base: 'midnight', bg: '', surface: '', tx: '', glowC: '',
  glow: 100, blur: 100, radius: 100, zoom: 100, cardMin: 310, sideW: 256, font: 'segoe',
  showStats: true, showTags: true, showUpdated: true, greeting: '', defaultStatus: '',
};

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
  d.settings.adv = !!d.settings.adv;
  d.adv = Object.assign({}, ADV_DEFAULTS, d.adv);
  d.statuses = d.statuses || DEFAULT_STATUSES.map(s => ({ ...s }));
  d.projects = (d.projects || []).map(normProject);
  // make sure every project has a known status
  d.projects.forEach(p => { if (!d.statuses.some(s => s.id === p.status)) d.statuses.push({ id: p.status, name: p.status, color: '#9aa0c3' }); });
  return d;
}
