(() => {
  'use strict';
  window.OpenShelf.mount(document.getElementById('standaloneShelf'), (type,variant) => {
    const params = new URLSearchParams({insert:type,variant});
    location.assign('index.html?' + params);
  });
  const search = document.getElementById('search');
  const buttons = document.querySelectorAll('[data-filter]');
  const sections = document.querySelectorAll('[data-group]');
  const clear = document.getElementById('clear');
  const requested = new URLSearchParams(location.search).get('group');
  let group = [...buttons].some(b => b.dataset.filter === requested) ? requested : '';

  function update() {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let total = 0;
    for (const section of sections) {
      let count = 0;
      for (const card of section.querySelectorAll('article')) {
        const text = (section.dataset.group + ' ' + card.textContent).toLowerCase();
        card.hidden = (group && group !== section.dataset.group) || !words.every(word => text.includes(word));
        if (!card.hidden) count++;
      }
      section.hidden = !count;
      section.querySelector('small').textContent = count;
      total += count;
    }
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.filter === group));
    document.getElementById('matches').textContent = total ? total + ' 个资源' : '没有找到匹配的资源';
    clear.hidden = total > 0;
  }

  for (const button of buttons) button.addEventListener('click', () => {
    group = button.dataset.filter;
    update();
  });
  clear.addEventListener('click', () => {
    group = '';
    search.value = '';
    update();
    search.focus();
  });
  search.addEventListener('input', update);
  document.querySelector('.filters').hidden = false;
  update();
  // 从图样卡片查看许可时，直接定位到已筛选的许可区。
  if (group) requestAnimationFrame(() => document.getElementById('licenses').scrollIntoView());
})();
