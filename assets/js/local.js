(function () {
  'use strict';
  const key = 'jimu.local.profile';
  const dialog = document.getElementById('localSettings');
  const form = dialog.querySelector('form');
  const avatar = document.getElementById('accountAvatar');
  const fields = form.elements;
  let profile = {};
  try { profile = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  function applyProfile() {
    frameInterval = [60, 120, 144, 165, 240].includes(profile.fps) ? 1000 / profile.fps : 0;
    const config = document.documentElement.dataset;
    config.displayName = encodeURIComponent(profile.nickname || '');
    config.avatarAccent = profile.accent || 'ink';
    config.accountLayout = profile.layout || '';
  }
  let frameInterval = 0;
  applyProfile();
  // Each interaction keeps only the latest pointer position until the next paint.
  window.frameTask = function (paint) {
    let pending = 0, next = 0, latest;
    function tick(time) {
      if (time + 0.35 < next) {
        pending = requestAnimationFrame(tick);
        return;
      }
      next = (time - next >= frameInterval ? time : next) + frameInterval;
      pending = 0;
      paint(latest);
    }
    function queue(value) {
      latest = value;
      if (!pending) pending = requestAnimationFrame(tick);
    }
    queue.cancel = () => {
      cancelAnimationFrame(pending);
      pending = next = 0;
      latest = undefined;
    };
    queue.flush = () => {
      const value = latest;
      const active = pending;
      queue.cancel();
      if (active) paint(value);
    };
    return queue;
  };
  function open() {
    document.querySelector('.file-menu').open = false;
    fields.nickname.value = profile.nickname || '';
    fields.accent.value = profile.accent || 'ink';
    fields.layout.value = profile.layout || '';
    fields.fps.value = String(profile.fps || 0);
    dialog.showModal();
  }
  avatar.onclick = open;
  document.getElementById('localPreferences').onclick = open;
  document.getElementById('closeSettings').onclick = () => dialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    const next = {nickname:fields.nickname.value.trim(),accent:fields.accent.value,layout:fields.layout.value,fps:Number(fields.fps.value)};
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch { form.querySelector('output').textContent = '保存失败，请检查本机可用空间'; return; }
    profile = next;
    applyProfile();
    avatar.textContent = Array.from(profile.nickname)[0] || '我';
    avatar.title = (profile.nickname || '我') + ' · 本机设置';
    avatar.dataset.accent = profile.accent;
    if (profile.layout) Workspace.setMode(profile.layout);
    dialog.close();
  };
  document.addEventListener('click', event => {
    const link = event.composedPath().find(node => node.matches?.('a[href^="resources.html"]'));
    if (!link) return;
    event.preventDefault();
    if (!Store.dirty || Store.flush()) location.assign(link.href);
  }, true);
})();
