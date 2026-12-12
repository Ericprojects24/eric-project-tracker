// Show startup errors on screen instead of a silent blank window.
window.addEventListener('error', e => {
  if (document.querySelector('.card') || document.getElementById('fatal')) return;
  const d = document.createElement('div'); d.id = 'fatal';
  d.style.cssText = 'position:fixed;inset:auto 24px 24px 24px;z-index:99;background:#2a1020;border:1px solid #ff5a7a;color:#ffd0da;padding:16px 20px;border-radius:14px;font:13px Consolas,monospace;white-space:pre-wrap';
  d.textContent = "Something went wrong while starting. Send this to Claude:\n" + (e.message || e) + '\n' + (e.filename || '').split('/').pop() + ':' + (e.lineno || '');
  document.body.appendChild(d);
});
