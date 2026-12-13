/* ============================================================
   积木 UI · 右键菜单
   画布节点 / 连线 / 空白，图板块 / 空白，共用一套菜单。
   菜单只负责显示与派发，动作统一走 Store / Panels。
   ============================================================ */
(function (root) {
  'use strict';

  const UI = root.UI;
  let el = null;

  const ICON = {
    terminal: '<rect x="2" y="3" width="16" height="14" rx="2.5"/><path d="m5 7 3 3-3 3M10 13h5"/>',
    edit: '<path d="M4 16l.6-3 8.2-8.2a1.7 1.7 0 0 1 2.4 0l.1.1a1.7 1.7 0 0 1 0 2.4L7 15.5 4 16z"/><path d="M11.4 5.9l2.6 2.6"/>',
    panels: '<rect x="3.5" y="4" width="13" height="12" rx="2"/><path d="M8 4v12M8 9.5h8.5"/>',
    copy: '<rect x="6.5" y="6.5" width="9.5" height="9.5" rx="1.6"/><path d="M4 13.2V5.6A1.6 1.6 0 0 1 5.6 4h7.6"/>',
    cut: '<circle cx="6" cy="14.5" r="2.1"/><circle cx="14" cy="14.5" r="2.1"/><path d="M7.5 12.9L15 4M12.5 12.9L5 4"/>',
    trash: '<path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6"/>',
    fit: '<path d="M3.5 7V4.5H6M14 4.5h2.5V7M16.5 13v2.5H14M6 15.5H3.5V13"/>',
    sparkle: '<path d="M10 3l1.6 4.5L16 9l-4.4 1.5L10 15l-1.6-4.5L4 9l4.4-1.5z"/>',
    plus: '<path d="M10 4.5v11M4.5 10h11"/>',
    image: '<rect x="3" y="4.5" width="14" height="11" rx="2"/><circle cx="7.4" cy="8.4" r="1.1"/><path d="M4 14l3.6-3.4 2.6 2.4 2.3-2.2L16 14"/>',
    board: '<rect x="3.5" y="3.5" width="13" height="13" rx="2"/><path d="M3.5 8h13M8 8v8.5"/>'
  };

  function svg(name) {
    return '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" ' +
      'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + (ICON[name] || '') + '</svg>';
  }

  function close() {
    if (el && el.parentNode) el.parentNode.removeChild(el);
    el = null;
    document.removeEventListener('mousedown', onDocDown, true);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', close);
    window.removeEventListener('scroll', close, true);
  }

  function onDocDown(e) {
    if (el && !el.contains(e.target)) close();
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  }

  function open(x, y, items) {
    close();
    el = document.createElement('div');
    el.className = 'menu ctx-menu';
    el.setAttribute('role', 'menu');

    el.innerHTML = items.map((it, i) => {
      if (it.sep) return '<div class="menu-sep"></div>';
      if (it.header) {
        return '<div class="menu-head"><b>' + UI.esc(it.header) + '</b>' +
          (it.sub ? '<span>' + UI.esc(it.sub) + '</span>' : '') + '</div>';
      }
      return '<button class="menu-item' + (it.danger ? ' danger' : '') +
        (it.disabled ? ' is-disabled' : '') + '" data-i="' + i + '"' +
        (it.disabled ? ' disabled' : '') + '>' +
        '<span class="mi-ico">' + svg(it.icon) + '</span>' +
        '<span class="mi-label">' + UI.esc(it.label) + '</span>' +
        (it.hint ? '<span class="mi-hint">' + UI.esc(it.hint) + '</span>' : '') +
        '</button>';
    }).join('');

    document.body.appendChild(el);

    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const px = Math.max(8, Math.min(x, window.innerWidth - w - 8));
    const py = Math.max(8, Math.min(y, window.innerHeight - h - 8));
    el.style.left = px + 'px';
    el.style.top = py + 'px';

    el.querySelectorAll('.menu-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = items[Number(btn.dataset.i)];
        if (!it || it.disabled) return;
        close();
        it.run();
      });
    });

    setTimeout(() => {
      document.addEventListener('mousedown', onDocDown, true);
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('resize', close);
      window.addEventListener('scroll', close, true);
    }, 0);
  }

  function catName(type) {
    const c = UI.catOf(type);
    return c ? c.name : '';
  }

  /* 节点 / 图板块共用 */
  function forNode(id, x, y) {
    const st = root.Store;
    const node = st.node(id);
    if (!node) return;
    if (!st.isSelected(id)) st.select([id]);

    const def = UI.get(node.type) || { label: node.type };
    const multi = st.selection.length > 1;
    const count = multi ? st.selection.length : 1;
    const hasEdges = st.edgesOf(id).length > 0;

    open(x, y, [
      { header: def.label, sub: catName(node.type) },
      ...(!def.styleSource ? [
        {label:'功能连接与终端',icon:'terminal',run:()=>root.JimuTerminal.open(id)},
        ...(node.type === 'page' ? [] : [{
          label:node.params.studioLayout?.free === false ? '切换为自由摆放' : '加入容器排版',
          icon:'fit',run:()=>root.StudioLayout.patch(node,{free:node.params.studioLayout?.free === false})
        }]),
        {label:'尺寸与排版',icon:'fit',run:()=>root.StudioTools.open('layout',id)},
        {label:node.params.studioLayout?.adaptive===false?'开启元素自适应':'关闭元素自适应',icon:'panels',run:()=>root.StudioLayout.toggle(node)}
      ] : []),
      {
        label: '编辑属性', icon: 'edit',
        run: () => { st.select([id]); root.Panels.focusInspector(); }
      },
      {
        label: def.styleSource ? '查看样式输出' : '打开底层功能', icon: 'panels', hint: '双击',
        run: () => root.Panels.openSubface(id)
      },
      { sep: true },
      {
        label: '复制' + (multi ? ' ' + count + ' 个' : ''), icon: 'copy', hint: 'Ctrl+D',
        run: () => st.duplicateSelection()
      },
      {
        label: '断开结构与样式', icon: 'cut', disabled: !hasEdges,
        run: () => st.detach(id)
      },
      { sep: true },
      {
        label: count > 1 ? '删除这 ' + count + ' 个模块' : '删除模块', icon: 'trash', hint: 'Del', danger: true,
        run: () => st.removeNodes(st.selection.slice())
      }
    ]);
  }

  root.ContextMenu = { open, forNode, close };

  // 点击别处 / 切到别的事件时兜底关闭
  root.Store.on('change', () => close());
})(typeof window !== 'undefined' ? window : globalThis);
