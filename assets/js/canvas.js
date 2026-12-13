/* ============================================================
   积木 UI · 画布
   ComfyUI 式交互：节点拖拽 / 端口连线 / 滚轮缩放 / 空白平移
   所有连线为三次贝塞尔，端口分三类：
     ◇ 菱形 = 功能连接（事件 → 动作，独立于结构）
     ○ 圆点 = 结构连接（父 → 子）
     ▢ 方点 = 样式令牌连接（令牌 → 任一模块）
   ============================================================ */
(function (root) {
  'use strict';

  const UI = root.UI;
  const SHORT = { layout: '布局', basic: '元素', form: '表单', group: '组合', motion: '动效', style: '样式' };
  const MIN_K = 0.12;
  const MAX_K = 1.8;

  let wrap, canvas, world, layer, svgLayer, hudZoom;
  let drag = null;
  let liveD = null;
  let selEdge = null;
  let pendingFit = false;

  /* ---------------------------------------------- 几何 */
  function clientToWorld(cx, cy) {
    const r = canvas.getBoundingClientRect();
    const v = root.Store.state.view;
    return { x: (cx - r.left - v.x) / v.k, y: (cy - r.top - v.y) / v.k };
  }

  function portEl(nodeId, dir, portId) {
    return layer.querySelector(
      '.port[data-node="' + nodeId + '"][data-dir="' + dir + '"][data-port="' + portId + '"]'
    );
  }

  function portPos(el) {
    const nodeEl = el.closest('.node');
    if (!nodeEl) return { x: 0, y: 0 };
    const node = root.Store.node(nodeEl.dataset.id);
    const r = el.getBoundingClientRect();
    const nr = nodeEl.getBoundingClientRect();
    const k = root.Store.state.view.k;
    if (!node) return { x: 0, y: 0 };
    return {
      x: node.x + (r.left + r.width / 2 - nr.left) / k,
      y: node.y + (r.top + r.height / 2 - nr.top) / k
    };
  }

  function curve(a, b) {
    const dx = Math.max(46, Math.abs(b.x - a.x) * 0.45);
    return 'M ' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) +
      ' C ' + (a.x + dx).toFixed(1) + ' ' + a.y.toFixed(1) +
      ', ' + (b.x - dx).toFixed(1) + ' ' + b.y.toFixed(1) +
      ', ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1);
  }

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  /* ---------------------------------------------- 绘制 */
  function portHtml(id, p, dir, i) {
    return '<span class="port ' + dir + (p.kind === 'style' ? ' style' : '') + '"' +
      ' data-node="' + id + '" data-port="' + p.id + '" data-dir="' + dir + '"' +
      ' data-kind="' + p.kind + '"' +
      ' title="' + p.label + ' · ' + (p.kind==='action'?'功能连接':p.kind==='style'?'样式令牌':'结构连接') + '"' +
      ' style="top:' + (12 + i * 22) + 'px"></span>';
  }

  function nodeHtml(n) {
    const def = UI.get(n.type);
    if (!def) return '';
    const cat = UI.catOf(n.type);
    const chips = (def.chips(n.params || {}) || []).filter(Boolean).slice(0, 3);
    // 缩略图只显示实际内容摘要，图形端口的几何位置始终一致。
    const p = n.params || {};
    const summary = p.title || p.text || p.brand || p.label || chips[0] || SHORT[def.cat] || '';
    const ins = def.ports.in;
    const outs = def.ports.out;
    const rows = Math.max(ins.length, outs.length);
    const topPad = Math.max(8, rows * 22 - 2);

    return '<div class="node cat-' + def.cat + (root.Store.isSelected(n.id) ? ' selected' : '') + '"' +
      ' data-id="' + n.id + '" style="left:' + n.x + 'px;top:' + n.y + 'px;--node-accent:' + cat.color + '">' +
      '<div class="node-summary" title="' + UI.esc(def.label + ' · ' + summary) + '">' +
        '<div>' + UI.icon(def.icon, 32) + '<strong>' + UI.esc(def.label) + '</strong></div>' +
        '<span>' + UI.esc(summary) + '</span></div>' +
      '<div class="node-head">' +
      '<span class="n-ico">' + UI.icon(def.icon, 15) + '</span>' +
      '<span class="node-title">' + UI.esc(def.label) + '</span>' +
      '<span class="node-kind">' + (SHORT[def.cat] || '') + '</span>' +
      '</div>' +
      '<div class="node-ports">' +
      ins.map((p, i) => portHtml(n.id, p, 'in', i)).join('') +
      outs.map((p, i) => portHtml(n.id, p, 'out', i)).join('') +
      (def.styleSource ? '' : ['in','out'].map(dir=>portHtml(n.id,{
        id:'behavior',kind:'action',label:dir==='out'?'拖到目标模块以配置动作':'功能执行目标'
      },dir,2)).join('')) +
      '</div>' +
      '<div class="node-body" style="padding-top:' + topPad + 'px">' +
      '<div class="node-desc">' + UI.esc(def.desc) + '</div>' +
      (chips.length ? '<div class="node-meta">' + chips.map(c => '<span class="chip">' + UI.esc(c) + '</span>').join('') + '</div>' : '') +
      '<div class="node-foot" data-open="' + n.id + '">底层功能<span>›</span></div>' +
      '</div></div>';
  }

  function drawEdges() {
    const st = root.Store.state;
    const valid = new Set(st.edges.map(e => e.id));
    if (selEdge && !valid.has(selEdge)) selEdge = null;

    let out = '';
    st.edges.forEach(e => {
      const a = portEl(e.from.node, 'out', e.from.port);
      const b = portEl(e.to.node, 'in', e.to.port);
      if (!a || !b) return;
      const d = curve(portPos(a), portPos(b));
      const kind = root.Store.kindOf(e);
      out += '<g class="edge' + (selEdge === e.id ? ' sel' : '') + '" data-edge="' + e.id + '">' +
        '<path class="edge-hit" d="' + d + '"></path>' +
        '<path class="edge-line' + (kind === 'style' ? ' is-style' : '') + '" d="' + d + '"></path>' +
        '</g>';
    });
    if (root.JimuTerminal?.visible) {
      const seen=new Set();
      const active=root.JimuTerminal.current;
      // 多个事件可以指向同一目标。共用一条路径，优先显示当前选中的规则。
      const rules=st.bindings.filter(b=>b.target && !b.disabled && b.source!==b.target);
      const focus=rules.findIndex(b=>b.id===active);
      if (focus>0) rules.unshift(...rules.splice(focus,1));
      for (const b of rules) {
        const pair=b.source+'>'+b.target;
        if (seen.has(pair)) continue;
        seen.add(pair);
        const from=portEl(b.source,'out','behavior'), to=portEl(b.target,'in','behavior');
        if (!from || !to) continue;
        const a=portPos(from), z=portPos(to);
        const y=Math.max(a.y,z.y)+60;
        const d=z.x>a.x ? curve(a,z) :
          'M '+a.x+' '+a.y+' C '+(a.x+92)+' '+a.y+' '+(a.x+74)+' '+y+' '+a.x+' '+y+
          ' L '+z.x+' '+y+' C '+(z.x-74)+' '+y+' '+(z.x-92)+' '+z.y+' '+z.x+' '+z.y;
        out+='<g class="logic-edge'+(b.id===active?' active':'')+'" data-binding="'+UI.esc(b.id)+'">'+
          '<title>'+UI.esc(root.JimuLogic.describe(b,st))+'</title><path class="edge-hit" d="'+d+'"></path>'+
          '<path class="logic-path" d="'+d+'"></path></g>';
      }
    }
    if (liveD) out += '<path class="edge-live'+(drag?.src?.kind==='action'?' logic-live':'')+'" d="' + liveD + '"></path>';
    svgLayer.innerHTML = out;
  }

  function applyView() {
    const v = root.Store.state.view;
    const ratio = window.devicePixelRatio || 1;
    const x = Math.round(v.x * ratio) / ratio;
    const y = Math.round(v.y * ratio) / ratio;
    world.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + v.k + ')';
    // 只有跨过缩放阈值才改变节点的显示密度，不重建 DOM。
    world.style.setProperty('--wire-scale',String(Math.min(4,1/v.k)));
    const level = v.k < .30 ? 'map' : v.k < .48 ? 'small' : v.k < .76 ? 'medium' : 'full';
    if (world.dataset.detail !== level) world.dataset.detail = level;
    const label = Math.round(v.k * 100) + '%';
    if (hudZoom && hudZoom.textContent !== label) hudZoom.textContent = label;
  }

  function render() {
    const st = root.Store.state;
    layer.innerHTML = st.nodes.map(nodeHtml).join('');
    if (root.JimuTerminal?.visible) root.JimuTerminal.markNodes();
    applyView();
    drawEdges();
    const empty = document.getElementById('emptyHint');
    if (empty) empty.hidden = st.nodes.length > 0;
    if (pendingFit && canvas.clientWidth) fitView();
  }

  /* ---------------------------------------------- 交互：按下 */
  function onDown(e) {
    if (e.target.closest('.port')) {
      if (e.pointerType === "mouse") e.preventDefault();
      startLink(e, e.target.closest('.port'));
      return;
    }
    if (e.target.closest('.logic-edge')) return;
    const foot = e.target.closest('.node-foot');
    if (foot) {
      if (e.pointerType === "mouse") e.preventDefault();
      if (root.Panels) root.Panels.openSubface(foot.dataset.open);
      return;
    }
    const nodeEl = e.target.closest('.node');
    if (nodeEl && e.button === 0) {
      if (e.pointerType === "mouse") e.preventDefault();
      startNodeDrag(e, nodeEl);
      return;
    }
    if (e.button === 0 || e.button === 1) {
      if (e.button === 1) e.preventDefault();
      selEdge = null;
      if (!e.shiftKey) root.Store.select([]);
      drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, vx: root.Store.state.view.x, vy: root.Store.state.view.y };
      canvas.classList.add('is-panning');
    }
  }

  function startNodeDrag(e, el) {
    const node = root.Store.node(el.dataset.id);
    if (!node) return;
    if (e.shiftKey) root.Store.toggleSelect(node.id);
    else if (!root.Store.isSelected(node.id)) root.Store.select([node.id]);
    if (!root.Store.isSelected(node.id)) return;

    drag = {
      mode: 'node',
      sx: e.clientX, sy: e.clientY,
      moved: false,
      items: root.Store.selectedNodes().map(n => ({ id: n.id, x: n.x, y: n.y }))
    };
  }

  function startLink(e, el) {
    const dir = el.dataset.dir;
    drag = {
      mode: 'link',
      src: { node: el.dataset.node, port: el.dataset.port, dir: dir, kind: el.dataset.kind },
      startEl: el,
      hot: null
    };
    el.classList.add('drag-source');
    selEdge = null;
  }

  /* ---------------------------------------------- 交互：移动 */
  function onMove(e) {
    if (!drag) return;

    if (drag.mode === 'pan') {
      const v = root.Store.state.view;
      v.fitted = false;
      v.x = drag.vx + (e.clientX - drag.sx);
      v.y = drag.vy + (e.clientY - drag.sy);
      applyView();
      return;
    }

    if (drag.mode === 'node') {
      const k = root.Store.state.view.k;
      const dx = (e.clientX - drag.sx) / k;
      const dy = (e.clientY - drag.sy) / k;
      if (!drag.moved && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
        drag.moved = true;
        root.Store.mark();
      }
      if (!drag.moved) return;
      drag.items.forEach(it => {
        const n = root.Store.node(it.id);
        if (!n) return;
        n.x = Math.round((it.x + dx) / 4) * 4;
        n.y = Math.round((it.y + dy) / 4) * 4;
        const el = layer.querySelector('.node[data-id="' + it.id + '"]');
        if (el) { el.style.left = n.x + 'px'; el.style.top = n.y + 'px'; }
      });
      drawEdges();
      return;
    }

    if (drag.mode === 'link') {
      const p = clientToWorld(e.clientX, e.clientY);
      const a = portPos(drag.startEl);
      liveD = drag.src.dir === 'out' ? curve(a, p) : curve(p, a);

      const over = document.elementFromPoint(e.clientX, e.clientY);
      let hot = over?.closest('.port');
      if (drag.src.kind==='action') {
        const target=over?.closest('.node');
        const end=drag.src.dir==='out'?'in':'out';
        if (target && target.dataset.id!==drag.src.node) hot=target.querySelector('.port.'+end+'[data-kind=action]');
      }
      layer.querySelectorAll('.port.hot').forEach(x => x.classList.remove('hot'));
      if (hot && hot !== drag.startEl &&
        hot.dataset.kind === drag.src.kind &&
        hot.dataset.dir !== drag.src.dir) {
        hot.classList.add('hot');
        drag.hot = hot;
      } else {
        drag.hot = null;
      }
      drawEdges();
    }
  }

  /* ---------------------------------------------- 交互：抬起 */
  function onUp(e) {
    if (!drag) return;
    const mode = drag.mode;

    if (mode === 'pan') {
      canvas.classList.remove('is-panning');
      root.Store.save();
    }

    if (mode === 'node' && drag.moved) {
      root.Store.save();
      root.Store.emit('change', { rebuild: true, reason: 'move' });
    }

    if (mode === 'link') {
      if (drag.startEl) drag.startEl.classList.remove('drag-source');
      layer.querySelectorAll('.port.hot').forEach(x => x.classList.remove('hot'));
      liveD = null;
      const hot = drag.hot;
      const src = drag.src;
      if (hot) {
        const from = src.dir === 'out' ? { node: src.node, port: src.port } : { node: hot.dataset.node, port: hot.dataset.port };
        const to = src.dir === 'out' ? { node: hot.dataset.node, port: hot.dataset.port } : { node: src.node, port: src.port };
        if (src.kind==='action') {
          root.JimuTerminal.link(from.node,to.node);
        } else if (src.kind === 'mount' && wouldCycle(from.node, to.node)) {
          toast('这条线会形成环，已取消');
        } else {
          root.Store.connect(from, to, src.kind);
        }
      }
      drawEdges();
    }

    drag = null;
  }

  /* 把 to 挂到 from 下面后，是否形成环 */
  function wouldCycle(fromId, toId) {
    let cur = root.Store.node(fromId);
    let guard = 0;
    while (cur && guard++ < 200) {
      if (cur.id === toId) return true;
      const pe = root.Store.state.edges.filter(ed =>
        ed.to.node === cur.id && root.Store.kindOf(ed) === 'mount')[0];
      cur = pe ? root.Store.node(pe.from.node) : null;
    }
    return false;
  }

  function toast(msg) {
    if (root.App && root.App.toast) root.App.toast(msg);
  }

  /* ---------------------------------------------- 缩放与视图 */
  function onWheel(e) {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const v = root.Store.state.view;
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const k2 = clamp(v.k * Math.exp(-e.deltaY * 0.0016), MIN_K, MAX_K);
    const wx = (mx - v.x) / v.k;
    const wy = (my - v.y) / v.k;
    v.fitted = false;
    v.k = k2;
    v.x = mx - wx * k2;
    v.y = my - wy * k2;
    // Nodes and SVG edges share the world's transform.
    queueView();
    root.Store.save();
  }

  function zoomBy(factor) {
    const r = canvas.getBoundingClientRect();
    const v = root.Store.state.view;
    const mx = r.width / 2;
    const my = r.height / 2;
    const k2 = clamp(v.k * factor, MIN_K, MAX_K);
    const wx = (mx - v.x) / v.k;
    const wy = (my - v.y) / v.k;
    v.fitted = false;
    v.k = k2;
    v.x = mx - wx * k2;
    v.y = my - wy * k2;
    applyView();
    root.Store.save();
  }

  function fitView(resizing = false) {
    const st = root.Store.state;
    const r = canvas.getBoundingClientRect();
    pendingFit = !r.width;
    if (pendingFit) return;
    if (!st.nodes.length) {
      st.view = { x: 60, y: 60, k: 1 };
      applyView();
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const elements = new Map(Array.from(layer.children, el => [el.dataset.id, el]));
    st.nodes.forEach(n => {
      const el = elements.get(n.id);
      const w = el ? el.offsetWidth : 212;
      const h = el ? el.offsetHeight : 110;
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + w);
      maxY = Math.max(maxY, n.y + h);
    });
    const pad = clamp(r.width * .055, 14, 46);
    const w = Math.max(1, maxX - minX);
    const h = Math.max(1, maxY - minY);
    const freeHeight = Math.max(1, r.height - 64);
    const k = clamp(Math.min((r.width - pad * 2) / w, (freeHeight - pad * 2) / h), MIN_K, 1.05);
    st.view.fitted = true;
    st.view.k = k;
    st.view.x = (r.width - w * k) / 2 - minX * k;
    st.view.y = (freeHeight - h * k) / 2 - minY * k + 12;
    const previousDetail = world.dataset.detail;
    applyView();
    // 连线和节点共用坐标系，连续拖动分隔线时不用逐帧创建 SVG 路径。
    if (!resizing || previousDetail !== world.dataset.detail) drawEdges();
    if (!resizing) root.Store.save();
  }

  function centerOn(nodeId) {
    const n = root.Store.node(nodeId);
    if (!n) return;
    root.Workspace.revealGraph();
    const r = canvas.getBoundingClientRect();
    const v = root.Store.state.view;
    v.fitted = false;
    v.k = Math.max(v.k, 0.9);
    v.x = r.width / 2 - (n.x + 106) * v.k;
    v.y = r.height / 2 - (n.y + 60) * v.k;
    applyView();
    drawEdges();
    root.Store.save();
  }

  /* ---------------------------------------------- 删除 */
  function deleteSelection() {
    if (selEdge) {
      root.Store.disconnect(selEdge);
      selEdge = null;
      return true;
    }
    if (root.Store.selection.length) {
      root.Store.removeNodes(root.Store.selection.slice());
      return true;
    }
    return false;
  }

  /* ---------------------------------------------- 初始化 */
  let queueView;
  function bind() {
    queueView = root.frameTask(applyView);
    const queueMove = root.frameTask(onMove);
    canvas.addEventListener('pointerdown', e => {
      if (e.isPrimary && !drag && e.button !== 2) onDown(e);
    });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', e => {
      const nodeEl = e.target.closest('.node');
      if (nodeEl && root.Panels) root.Panels.openSubface(nodeEl.dataset.id);
    });

    // 右键：节点 / 连线 / 空白
    canvas.addEventListener('contextmenu', e => {
      e.preventDefault();
      const link=e.target.closest('.logic-edge');
      if (link) {
        const id=link.dataset.binding;
        root.ContextMenu.open(e.clientX,e.clientY,[
          {header:'功能连接'},
          {label:'编辑动作',icon:'edit',run:()=>root.JimuTerminal.open(null,id)},
          {label:'删除连接',icon:'cut',danger:true,run:()=>root.JimuTerminal.remove(id)}
        ]);
        return;
      }
      const edgeG = e.target.closest ? e.target.closest('.edge') : null;
      if (edgeG) {
        const id = edgeG.dataset.edge;
        root.ContextMenu.open(e.clientX, e.clientY, [
          { header: '连线', sub: '结构连接' },
          {
            label: '删除连线', icon: 'cut', hint: 'Del', danger: true,
            run: () => root.Store.disconnect(id)
          }
        ]);
        return;
      }
      const nodeEl = e.target.closest('.node');
      if (nodeEl) {
        const id = nodeEl.dataset.id;
        if (!root.Store.isSelected(id)) root.Store.select([id]);
        selEdge = null;
        drawEdges();
        root.ContextMenu.forNode(id, e.clientX, e.clientY);
        return;
      }
      root.Store.select([]);
      root.ContextMenu.open(e.clientX, e.clientY, [
        { header: '画布', sub: '页面构图' },
        { label:'打开构图终端',icon:'terminal',run:()=>root.JimuTerminal.open() },
        { label: '适配视图', icon: 'fit', run: () => fitView() },
        { label: '载入示例', icon: 'sparkle', run: () => root.App.act('sample') },
        { sep: true },
        { label: '新建空白页', icon: 'plus', run: () => root.App.act('new') }
      ]);
    });

    window.addEventListener('pointermove', e => { if (e.isPrimary && drag) queueMove(e); });
    window.addEventListener('pointerup', e => {
      if (!e.isPrimary || !drag) return;
      queueMove.flush();
      onUp(e);
    });
    window.addEventListener('pointercancel', e => {
      if (!e.isPrimary || !drag) return;
      queueMove.cancel();
      drag.hot = null;
      onUp(e);
    });

    svgLayer.addEventListener('click', e => {
      const binding=e.target.closest('.logic-edge');
      if (binding) {
        root.JimuTerminal.open(null,binding.dataset.binding);
        return;
      }
      const g = e.target.closest ? e.target.closest('.edge') : null;
      if (!g) return;
      selEdge = selEdge === g.dataset.edge ? null : g.dataset.edge;
      drawEdges();
    });

    // 从模块库拖入
    wrap.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    wrap.addEventListener('drop', e => {
      e.preventDefault();
      const type = e.dataTransfer.getData('text/modui');
      if (!type) return;
      const def = UI.get(type);
      if (!def) return;
      const p = clientToWorld(e.clientX, e.clientY);
      if (def.openSource) {
        root.Board.placeOpenComponent(type, e.dataTransfer.getData('text/modui-variant'), { x:p.x-106, y:p.y-30 });
        return;
      }
      root.Store.addNode(type, p.x - 106, p.y - 30);
      if (root.App) root.App.toast('已加入「' + def.label + '」');
    });

    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && drag) {
        queueMove.cancel();
        if (drag.startEl) drag.startEl.classList.remove('drag-source');
        drag = null; liveD = null; drawEdges();
      }
    });
  }

  const Canvas = {
    init() {
      wrap = document.getElementById('canvasWrap');
      canvas = document.getElementById('canvas');
      world = document.getElementById('world');
      layer = document.getElementById('nodes');
      svgLayer = document.getElementById('edges');
      hudZoom = document.getElementById('hudZoom');
      bind();
      render();

      // 切换视图、调整分隔线和开合侧栏时，只有适配模式重新取景。
      new ResizeObserver(() => {
        if (canvas.clientWidth && root.Store.state.view.fitted && !drag) fitView(true);
      }).observe(canvas);

      // 选中状态只改类名，避免整块重绘导致连续点选时闪烁
      root.Store.on('select', function () {
        layer.querySelectorAll('.node').forEach(el => {
          el.classList.toggle('selected', root.Store.isSelected(el.dataset.id));
        });
      });
    },
    render,
    layout() {
      if (!canvas.clientWidth) return;
      if (pendingFit) fitView();
      else { applyView(); drawEdges(); }
    },
    drawEdges,
    fitView,
    zoomBy,
    centerOn,
    deleteSelection,
    clearEdgeSelection() { selEdge = null; drawEdges(); }
  };

  root.Canvas = Canvas;
})(typeof window !== 'undefined' ? window : globalThis);
