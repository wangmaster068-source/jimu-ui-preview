/* 工作视图与页面图层 */
(function (root) {
  'use strict';
  const byId = id => document.getElementById(id);
  const compact = matchMedia('(max-width: 900px)');
  const narrowAI = matchMedia('(max-width: 1280px)');
  const narrowSplit = matchMedia('(max-width: 1220px)');
  let sidePanel = '', splitPanel = null;
  function assistantCompact(mode) {
    return byId('assistant')?.hidden === false && (narrowAI.matches || mode === 'split');
  }
  const prefsKey = 'modui.workspace.v1.' + (document.documentElement.dataset.workspace || 'local');
  let prefs = {};
  let drawer = '';
  let source = 'library';

  function remember() {
    try { localStorage.setItem(prefsKey, JSON.stringify(prefs)); } catch { /* 本次会话仍然可用 */ }
  }

  function layout() {
    const app = document.querySelector('.app');
    let mode = prefs.mode || 'split';
    if (compact.matches) mode = prefs.smallMode === 'board' ? 'board' : 'graph';
    app.dataset.mode = mode;
    if (mode==='board') root.JimuTerminal?.close();
    document.querySelectorAll('button[data-mode]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    });
    // 小窗口的双栏只展示最近打开的一侧。更换视图后恢复普通面板偏好。
    const single = compact.matches ? drawer : assistantCompact(mode) ? sidePanel :
      narrowSplit.matches && mode === 'split'
        ? splitPanel ?? (prefs.library !== false ? 'library' : prefs.inspector ? 'inspector' : '')
        : null;
    for (const [id, toggle, defaultOpen] of [
      ['library', 'toggleLibrary', true], ['inspector', 'toggleInspector', window.innerWidth >= 1500]
    ]) {
      const open = single === null ? (prefs[id] ?? defaultOpen) : single === id;
      byId(id).hidden = !open;
      byId(toggle).setAttribute('aria-expanded', String(open));
    }
    document.querySelector('.panel-shade').hidden = !compact.matches || !drawer;
    root.Board.scheduleResize();
    // 面板只改变可用空间，已有节点可复用，避免滚动和选区闪烁。
    root.Canvas.layout();
  }

  function setMode(mode) {
    if (compact.matches && mode === 'split') mode='graph';
    if (compact.matches) prefs.smallMode = mode;
    else prefs.mode = mode;
    drawer = '';
    root.Panels.Preview.toggle(false);
    remember();
    layout();
  }

  function panel(id, open) {
    if (compact.matches) drawer = open ? id : '';
    else if (assistantCompact(prefs.mode || 'split')) sidePanel = open ? id : '';
    else if (narrowSplit.matches && (prefs.mode || 'split') === 'split') splitPanel = open ? id : '';
    else { prefs[id] = open; remember(); }
    layout();
  }

  function syncSelection() {
    for (const row of byId('layerList').querySelectorAll('[data-node]')) {
      row.setAttribute('aria-pressed', String(root.Store.isSelected(row.dataset.node)));
    }
  }

  function renderLayers() {
    if (source !== 'layers') return;
    const host = byId('layerList');
    const activeId = document.activeElement?.dataset.node;
    const query = byId('layerSearch').value.trim().toLowerCase();
    const { nodes, edges } = root.Store.state;
    const byNode = new Map(nodes.map(n => [n.id, n]));
    const children = new Map();
    const attached = new Set();
    for (const edge of edges) {
      if (edge.to.port !== 'in' || !byNode.has(edge.to.node)) continue;
      if (!children.has(edge.from.node)) children.set(edge.from.node, []);
      children.get(edge.from.node).push(byNode.get(edge.to.node));
      attached.add(edge.to.node);
    }
    for (const list of children.values()) list.sort((a, b) => a.y - b.y || a.x - b.x);
    const seen = new Set();
    const fragment = document.createDocumentFragment();
    const stack = [...nodes.filter(n => !attached.has(n.id)), ...nodes].reverse().map(node => [node, 0]);
    let count = 0;
    while (stack.length) {
      const [n, depth] = stack.pop();
      if (seen.has(n.id)) continue;
      seen.add(n.id);
      const def = root.UI.get(n.type);
      const label = def?.label || n.type;
      const detail = n.params.title || n.params.text || n.params.brand || n.params.label || '';
      if ((label + ' ' + detail + ' ' + n.type).toLowerCase().includes(query)) {
        const row = document.createElement('button');
        row.className = 'layer-row';
        row.dataset.node = n.id;
        row.style.setProperty('--depth', query ? 0 : Math.min(depth, 6));
        row.setAttribute('aria-pressed', String(root.Store.isSelected(n.id)));
        const icon = document.createElement('span');
        icon.className = 'layer-icon';
        if (def) icon.innerHTML = root.UI.icon(def.icon, 16);
        const name = document.createElement('span');
        name.textContent = detail || label;
        row.title = detail ? label + ' · ' + detail : label;
        row.append(icon, name);
        fragment.append(row);
        count++;
      }
      const descendants = children.get(n.id) || [];
      for (let i = descendants.length - 1; i >= 0; i--) stack.push([descendants[i], depth + 1]);
    }
    if (!count) {
      const msg = document.createElement('p');
      msg.className = 'list-empty';
      msg.textContent = query ? '没有匹配的图层' : '添加模块后，页面结构会显示在这里。';
      fragment.append(msg);
    }
    host.replaceChildren(fragment);
    byId('libCount').textContent = count + ' 层';
    if (activeId) Array.from(host.children).find(row => row.dataset.node === activeId)?.focus({preventScroll:true});
  }

  function setSource(next) {
    if (source !== next) {
      prefs.source = next;
      remember();
    }
    source = next;
    const layers = next === 'layers';
    const open = next === 'open';
    const bg=next==='background';byId('bgPanel').hidden=!bg;
    byId('openPanel').hidden = !open;
    byId('libSearch').closest('.lib-search').hidden = open || bg;
    byId('libSearch').hidden = layers;
    byId('layerSearch').hidden = !layers;
    byId('libraryScroll').hidden = layers || open || bg;
    byId('layerList').hidden = !layers;
    document.querySelectorAll('[data-source]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.source === next)));
    byId('libCount').hidden = open || bg;
    if (layers) renderLayers();
    else byId('libCount').textContent = root.UI.LIST.filter(def=>!def.catalog).length + ' 个积木';
  }

  function init() {
    try { prefs = JSON.parse(localStorage.getItem(prefsKey) || localStorage.getItem('modui.workspace.v1')) || {}; } catch { prefs = {}; }
    const config=document.documentElement.dataset;
    // 为全新工作区打开图板。已保存的视图、启动偏好和旧工程保持原样。
    if (root.Store.firstRun && !prefs.mode && !prefs.smallMode && !config.accountLayout) {
      prefs.mode = prefs.smallMode = 'board';
      remember();
    }
    const avatar=byId('accountAvatar');
    if(avatar){
      const name=decodeURIComponent(config.displayName||'');
      avatar.dataset.accent=config.avatarAccent||'ink';
      if(name){avatar.textContent=Array.from(name)[0];avatar.title=name+' · 个人中心';}
    }
    if(['board','split','graph'].includes(config.accountLayout)){
      prefs.mode=config.accountLayout;
      prefs.smallMode=config.accountLayout==='split'?'graph':config.accountLayout;
    }
    document.querySelectorAll('button[data-mode]').forEach(button => {
      const activate = () => {
        if (button.getAttribute('aria-pressed') !== 'true' || drawer || !byId('preview').hidden) setMode(button.dataset.mode);
      };
      button.addEventListener('click', activate);
      button.addEventListener('pointerup', e => {
        if (e.pointerType === 'touch' && button.contains(document.elementFromPoint(e.clientX, e.clientY))) activate();
      });
    });
    document.querySelectorAll('[data-source]').forEach(b => b.onclick = () => setSource(b.dataset.source));
    for (const [id, toggle] of [['library','toggleLibrary'], ['inspector','toggleInspector']]) {
      byId(toggle).onclick = () => panel(id, byId(id).hidden);
    }
    document.querySelector('.panel-shade').onclick = () => { drawer = ''; layout(); };
    document.addEventListener('keydown', e => {
      if (drawer && e.key === 'Escape' && byId('exportModal').hidden) {
        e.preventDefault();
        const toggle = drawer === 'library' ? 'toggleLibrary' : 'toggleInspector';
        drawer = '';
        layout();
        byId(toggle).focus();
        e.stopImmediatePropagation();
      }
    });
    byId('layerSearch').oninput = renderLayers;
    byId('layerList').onclick = e => {
      const row = e.target.closest('[data-node]');
      if (!row) return;
      root.Store.select([row.dataset.node]);
      root.Canvas.centerOn(row.dataset.node);
    };
    compact.addEventListener('change', () => { drawer = ''; layout(); });
    narrowAI.addEventListener('change', () => { sidePanel = ''; layout(); });
    narrowSplit.addEventListener('change', () => { splitPanel = null; layout(); });
    root.OpenShelf.mount(byId('openShelf'), root.Board.placeOpenComponent);
    setSource(['open','library','layers','background'].includes(prefs.source) ? prefs.source : 'open');
    root.Store.on('change', renderLayers);
    root.Store.on('select', syncSelection);
    layout();
  }

  function revealGraph() {
    if (document.querySelector('.app').dataset.mode === 'board') setMode('graph');
    if (drawer) { drawer = ''; layout(); }
    root.Panels.Preview.toggle(false);
  }

  root.Workspace = { init, setMode, panel, revealGraph, refreshPanels() { sidePanel = ''; layout(); } };
})(window);

