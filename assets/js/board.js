/* ============================================================
   积木 UI · 图板（Design Board）
   同一张设计稿上：
     · 每个积木以真实形态渲染，并叠加可操作的块框
     · 自由放置模块，按需切换为容器排版
     · 双击块 = 打开底层功能副界面
     · 另一页签「元素图样」展示模块图样与可试用的动效
   实现要点：Shadow DOM 隔离预览样式 + 容器查询保证画纸宽度可切换。
   ============================================================ */
(function (root) {
  'use strict';

  const UI = root.UI;

  let host, shadow, scrollEl, paperEl, scaleEl, zoomLabel, tabsEl, deviceEl;
  let visible = false;
  const minZoom = .08, maxZoom = 2.5;
  let zoom = 1;               // 相对适配缩放的倍数
  let view = 'design';          // design | spec
  let device = 1440;
  let scale = 1;
  let contentH = 600;
  let timer = null;
  let sampleSize;
  let drag = null;
  const recentTypes = ['motionFrame','emojiNote','disclosure','timeline','meterCard','profileCard','loadingDots','skeleton'];
  const variants = {
    motionFrame: { field: 'effect', label: '效果', options: UI.get('motionFrame').fields.find(f => f.k === 'effect').options },
    emojiNote: { field: 'emoji', label: '表情', options: [['💡','💡 提示'],['✨','✨ 灵感'],['✅','✅ 完成'],['🎉','🎉 庆祝']] }
  };
  const choices = {};
  let specFilter = 'all';
  let specPage = 0;
  const specPageSize = 24;

  function sheetWidth() {
    return view === 'spec' ? Math.min(device, Math.max(220, scrollEl.clientWidth - 48)) : device;
  }

  /* ---------------------------------------------- 公共 */
  function toast(msg) {
    if (root.App && root.App.toast) root.App.toast(msg);
  }

  function rootCss() {
    return root.Render.baseCss
      .replace('body{', '.pv-root{')
      .replace('@media (max-width:760px){', '@container (max-width:760px){');
  }

  const OVERLAY_CSS = [
    '.pv-root{position:relative}',
    '#__layers{position:absolute;inset:0;z-index:999;pointer-events:none}',
    '.blk{position:absolute;border:1px solid rgba(100,80,223,0);border-radius:7px;',
    'pointer-events:auto;cursor:grab;box-sizing:border-box;transition:background .12s,border-color .12s}',
    '.blk:hover{border-color:rgba(100,80,223,.55);background:rgba(100,80,223,.035)}',
    '.blk.sel{border:1.5px solid #6450df;background:rgba(100,80,223,.05)}',
    '.blk.dragging{opacity:.35}',
    '.blk .tag{position:absolute;left:-1px;top:-18px;transform-origin:left bottom;transform:scale(var(--control-size,1));height:17px;line-height:17px;padding:0 6px;',
    'border-radius:4px 4px 0 0;background:#6450df;color:#fff;font:600 9.5px/17px "Inter","PingFang SC","Microsoft YaHei",sans-serif;',
    'letter-spacing:.3px;white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .12s}',
    '.blk:hover .tag,.blk.sel .tag{opacity:1}',
    '.drop-line{position:absolute;height:2px;background:#6450df;border-radius:2px;pointer-events:none;z-index:1000}',
    '.drop-line::after{content:"";position:absolute;left:-3px;top:-3px;width:8px;height:8px;',
    'border-radius:50%;background:#6450df}'
  ].join('');

  const SPEC_CSS = `
    .spec-root { padding:clamp(12px,2vw,26px); width:100%; background:#f7f8fa; color:#222430; container-type:inline-size; }
    .spec-head,.spec-top,.spec-foot { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }
    .spec-head { margin-bottom:20px; }
    .spec-head h1 { margin:0; font-size:23px; font-weight:700; }
    .spec-head p,.spec-credit { margin:0; font-size:13px; color:#616778; }
    .spec-root :is(.spec-sec,.spec-section) { margin:0 0 24px; }
    .spec-root h2 { font-size:16px; color:#282a37; margin:0 0 12px; }
    .studio-links,.spec-options { display:flex; gap:7px; flex-wrap:wrap; font-size:13px; align-items:center; }
    .spec-root :is(.studio-links button,.spec-add,.spec-options button,.spec-options select) {
      display:inline-flex; align-items:center; gap:5px; min-height:32px; max-width:100%; padding:4px 10px;
      font:inherit; font-size:13px; cursor:pointer; background:white; border:1px solid #dfe1e8; border-radius:7px; color:#3c3e4c;
    }
    .spec-root .studio-links .ui-icon { color:#6350d6; }
    .spec-root .studio-links button:hover,.spec-options button:hover { background:#f1efff; border-color:#c6bfff; color:#513bc8; }
    .spec-root .spec-add { color:#513bc8; background:#efedff; font-weight:550; border:none; }
    .spec-root .spec-add:hover { background:#624cdb; color:white; }
    .spec-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,265px),1fr)); gap:14px; }
    .spec-item { background:white; border:1px solid #e2e3eb; border-radius:12px; padding:14px; min-width:0; display:flex; flex-direction:column; gap:10px; }
    .spec-top { align-items:baseline; }
    .spec-top b { font-size:14px; font-weight:650; overflow-wrap:anywhere; }
    .spec-top span { font-size:12px; color:#666b7e; }
    .spec-canvas { border:1px solid #eff0f5; border-radius:9px; padding:12px; background:#f7f8fb; max-height:236px; overflow:auto; position:relative; }
    .spec-slot,.spec-empty { display:block; padding:16px 6px; text-align:center; color:#696e80; font-size:12px; }
    .spec-slot { border:1px dashed #ccc7ed; border-radius:8px; }
    .spec-foot { margin-top:auto; font-size:12px; }
    .spec-foot a,.spec-credit a { color:#5c48c6; text-underline-offset:3px; }
    .spec-root .jm-tile { font-family:inherit; font-size:12px; line-height:1.4; color:#3c3e4c; background:white; border-color:#e4e5eb; border-radius:9px; }
    .spec-root .jm-tile:hover { border-color:#9a8cee; }
    .spec-root .jm-tile i { background:linear-gradient(145deg,#9e91ff,#513acf); }
    @container(max-width:400px) {
      .spec-root h2 { font-size:14px; }
      .spec-head h1 { font-size:19px; }
      .spec-item { padding:10px; }
      .spec-canvas { padding:7px; }
    }
    @media(prefers-reduced-motion:no-preference) { .spec-test-lift .jx-lift { animation:spec-lift var(--jx-time) ease-in-out; } }
    @keyframes spec-lift { 50% { transform:translateY(-4px); } }
  `;

  /* ---------------------------------------------- 渲染 */
  function render() {
    if (!visible || !shadow || !scrollEl.clientWidth) return;
    clearTimeout(timer);
    endAim();
    const keepTop = scrollEl.scrollTop;
    const keepLeft = scrollEl.scrollLeft;

    let css = '';
    let html = '';
    if (view === 'design') {
      const doc = root.Render.boardDoc(root.Store.state);
      css = doc.css;
      html = doc.html;
    } else {
      const spec = buildSpec();
      css = rootCss() + spec.css;
      html = spec.html;
    }

    if (sampleSize) sampleSize.disconnect();
    shadow.innerHTML = '';
    const style = document.createElement('style');
    style.textContent = css + OVERLAY_CSS + '.studio-grip{display:none;position:absolute;transform:scale(var(--control-size,1));transform-origin:right bottom;bottom:0;right:0;width:15px;height:15px;border:2px solid white;border-radius:3px;background:#6450df;cursor:nwse-resize;touch-action:none;padding:0}.blk.sel>.studio-grip,.blk:hover>.studio-grip{display:block}';
    shadow.appendChild(style);

    const holder = document.createElement('div');
    holder.innerHTML = html;
    const pvRoot = holder.firstElementChild;
    if (!pvRoot) return;
    shadow.appendChild(pvRoot);
    pvRoot.style.width = sheetWidth() + 'px';

    // 高度跟随内容，双栏和高屏无需为填满整窗生成大段空画纸。
    if (view === 'design') {
      const availableHeight = Math.ceil((scrollEl.clientHeight - 60) / fitScale());
      pvRoot.style.minHeight = Math.min(1080, Math.max(800, availableHeight)) + 'px';
    }
    // 先量真实高度，再决定缩放
    contentH = Math.max(320, pvRoot.scrollHeight);
    scaleEl.style.width = sheetWidth() + 'px';
    scaleEl.style.height = contentH + 'px';
    scaleEl.style.transformOrigin = 'top left';
    applyTransform();

    // 右键：块 / 空白
    pvRoot.addEventListener('contextmenu', e => {
      if (!root.ContextMenu) return;
      e.preventDefault();
      const blk = e.target && e.target.closest ? e.target.closest('.blk') : null;
      if (blk) {
        const id = blk.dataset.bid;
        if (!root.Store.isSelected(id)) root.Store.select([id]);
        root.ContextMenu.forNode(id, e.clientX, e.clientY);
        return;
      }
      root.ContextMenu.open(e.clientX, e.clientY, [
        { header: '图板', sub: view === 'design' ? '我的设计' : '元素图样' },
        { label: '适配画纸', icon: 'fit', run: fitPaper },
        { label: '导出图样', icon: 'image', run: () => exportPng() },
        { sep: true },
        view === 'design'
          ? { label: '看元素图样', icon: 'board', run: () => setView('spec') }
          : { label: '回到我的设计', icon: 'board', run: () => setView('design') }
      ]);
    });

    if (view === 'design') buildBlocks(pvRoot);
    else {
      bindSpec(pvRoot);
      sampleSize = new ResizeObserver(() => {
        if (!pvRoot.isConnected || !scrollEl.clientWidth) return;
        contentH = Math.max(320, pvRoot.scrollHeight);
        scaleEl.style.height = contentH + 'px';
        applyTransform();
      });
      sampleSize.observe(pvRoot);
    }

    scrollEl.scrollTop = keepTop;
    scrollEl.scrollLeft = keepLeft;
  }

  /* 适配分栏宽度的基准缩放；Ctrl+滚轮在此基础上放大缩小 */
  function fitScale() {
    return Math.min(1, Math.max(minZoom, (scrollEl.clientWidth - 48) / sheetWidth()));
  }

  function fitPaper() {
    zoom = 1;
    transformAt();
  }

  // 画纸有内边距，也可能在视口里居中。以缩放前后的真实位置计算滚动补偿。
  function transformAt(pointer) {
    if (!scrollEl.clientWidth || !scale) return;
    const area = scrollEl.getBoundingClientRect();
    const before = paperEl.getBoundingClientRect();
    const x = pointer?.x ?? area.left + scrollEl.clientWidth / 2;
    const y = pointer?.y ?? area.top + scrollEl.clientHeight / 2;
    const px = (x - before.left) / scale;
    const py = (y - before.top) / scale;
    applyTransform();
    const after = paperEl.getBoundingClientRect();
    scrollEl.scrollLeft += after.left + px * scale - x;
    scrollEl.scrollTop += after.top + py * scale - y;
  }

  function magnify(factor) {
    const next = factor ? scale * factor : 1;
    zoom = Math.max(minZoom, Math.min(maxZoom, next)) / fitScale();
    transformAt();
  }

  function applyTransform() {
    const s = Math.min(maxZoom, Math.max(minZoom, fitScale() * zoom));
    scale = s;
    scaleEl.style.setProperty('--control-size', String(Math.max(1, Math.min(3, 1/s))));
    scaleEl.style.transform = 'scale(' + s + ')';
    paperEl.style.width = Math.round(sheetWidth() * s) + 'px';
    paperEl.style.height = Math.round(contentH * s) + 'px';
    if (zoomLabel) zoomLabel.textContent = Math.round(s * 100) + '%';
    document.getElementById('boardOut').disabled = s <= minZoom + .00001;
    document.getElementById('boardIn').disabled = s >= maxZoom - .00001;
  }

  function depth(el) {
    let d = 0;
    let p = el.parentElement;
    while (p) {
      if (p.hasAttribute && p.hasAttribute('data-bid')) d++;
      p = p.parentElement;
    }
    return d;
  }

  function buildBlocks(pvRoot) {
    const layer = document.createElement('div');
    layer.id = '__layers';
    pvRoot.appendChild(layer);

    const origin = pvRoot.getBoundingClientRect();
    const list = Array.prototype.slice.call(pvRoot.querySelectorAll('[data-bid]'));
    list.sort((a, b) => depth(a) - depth(b));   // 父先子后，子块盖在上面

    list.forEach(w => {
      const inner = w.firstElementChild;
      if (!inner || inner === layer) return;
      const r = inner.getBoundingClientRect();
      if (r.width < 4 && r.height < 4) return;
      const node = root.Store.node(w.dataset.bid);
      if (!node) return;
      const def = UI.get(node.type);

      const box = document.createElement('div');
      box.className = 'blk';
      box.dataset.bid = node.id;
      box.dataset.depth = String(depth(w));
      box.style.left = ((r.left - origin.left) / scale) + 'px';
      box.style.top = ((r.top - origin.top) / scale) + 'px';
      box.style.width = (r.width / scale) + 'px';
      box.style.height = (r.height / scale) + 'px';
      box.innerHTML = '<span class="tag">' + UI.esc(def ? def.label : '模块') + '</span>';
      layer.appendChild(box);
      if (w.closest('.studio-placed') || inner.classList.contains('studio-placed')) box.style.zIndex = '2';
      bindBlock(box, node.id, inner);
      root.StudioLayout.grip(box,node.id,() => scale,inner);
    });

    paintSelection();
  }

  function paintSelection() {
    if (!shadow) return;
    const layer = shadow.querySelector('#__layers');
    if (!layer) return;
    Array.prototype.forEach.call(layer.querySelectorAll('.blk'), b => {
      b.classList.toggle('sel', root.Store.isSelected(b.dataset.bid));
    });
  }

  function placement(id) {
    const box = shadow?.querySelector('.blk[data-bid="' + CSS.escape(id) + '"]');
    if (!box) return null;
    return {
      basis:device, x:Math.round(parseFloat(box.style.left)), y:Math.round(parseFloat(box.style.top)),
      width:Math.max(16,Math.round(parseFloat(box.style.width)))
    };
  }

  let guides, centers, snapping, lineX, lineY, pointMarker;
  let targets = null;
  let lastAim = null;
  let bypass = false;

  function hideAim() {
    lineX.hidden = lineY.hidden = pointMarker.hidden = true;
  }

  function endAim() {
    targets = lastAim = null;
    guides.classList.remove('paused','aiming');
    hideAim();
  }

  function initGuides() {
    guides = document.getElementById('boardGuides');
    centers = document.getElementById('centerGuides');
    snapping = document.getElementById('snapGuides');
    [lineX, lineY, pointMarker] = guides.children;
    for (const field of [centers, snapping]) {
      const key = 'jimu.' + field.id;
      field.checked = localStorage.getItem(key) !== 'false';
      field.onchange = () => {
        guides.classList.toggle('centers', centers.checked);
        localStorage.setItem(key, String(field.checked));
      };
    }
    guides.classList.toggle('centers', centers.checked);
    function control(event) {
      if (event.key !== 'Control') return;
      bypass = event.type === 'keydown';
      if (lastAim) lastAim.paint(lastAim.event);
    }
    window.addEventListener('keydown', control);
    window.addEventListener('keyup', control);
    window.addEventListener('blur', () => { bypass = false; endAim(); });
    document.addEventListener('dragend', endAim);
  }

  function beginAim(id) {
    guides.classList.add('aiming');
    const xs = [device / 2, 0, device];
    const ys = [contentH / 2, 0, contentH];
    for (const other of shadow.querySelectorAll('.blk')) {
      const otherId = other.dataset.bid;
      if (otherId === id || root.Store.node(otherId)?.type === 'page') continue;
      if (id && root.Store.isAncestor(id, otherId)) continue;
      const x = parseFloat(other.style.left), y = parseFloat(other.style.top);
      const w = parseFloat(other.style.width), h = parseFloat(other.style.height);
      xs.push(x, x + w / 2, x + w);
      ys.push(y, y + h / 2, y + h);
    }
    targets = {xs, ys};
  }

  // Compare in paper coordinates, keeping a six-screen-pixel capture radius at every zoom.
  function nearest(start, size, values, min, max) {
    const offsets = size ? [size / 2, 0, size] : [0];
    let distance = 6 / scale, match = null;
    for (const target of values) {
      for (const offset of offsets) {
        const value = target - offset;
        const delta = Math.abs(value - start);
        if (value < min || value > max || delta >= distance) continue;
        distance = delta;
        match = {value, target};
      }
    }
    return match;
  }

  function aim(x, y, w, h, ctrl, minX = 0, minY = 0, maxX = device - 16) {
    hideAim();
    guides.classList.toggle('paused', Boolean(ctrl && targets));
    if (!targets || !snapping.checked || ctrl) return {x, y};
    const horizontal = nearest(x, w, targets.xs, minX, maxX);
    const vertical = nearest(y, h, targets.ys, minY, Infinity);
    if (horizontal) {
      lineX.hidden = false;
      lineX.style.left = horizontal.target / device * 100 + '%';
    }
    if (vertical) {
      lineY.hidden = false;
      lineY.style.top = vertical.target / contentH * 100 + '%';
    }
    if (horizontal && vertical) {
      pointMarker.hidden = false;
      pointMarker.style.left = lineX.style.left;
      pointMarker.style.top = lineY.style.top;
    }
    return {x:Math.round(horizontal?.value ?? x), y:Math.round(vertical?.value ?? y)};
  }

  function trackAim(paint) {
    const queue = root.frameTask(event => paint(event, bypass));
    const track = event => {
      bypass = event.ctrlKey;
      lastAim = {event, paint:queue};
      queue(event);
    };
    track.cancel = queue.cancel;
    return track;
  }

  function bindBlock(box, id, inner) {
    const node = root.Store.node(id);
    const layout = node.params.studioLayout || {};
    const free = node.type !== 'page' && layout.free !== false;
    if (free) {
      box.style.touchAction = 'none';
      box.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('.studio-grip')) return;
        e.preventDefault();
        e.stopPropagation();
        root.Store.select([id]);
        const start = placement(id);
        const gestureScale = scale;
        box.setPointerCapture(e.pointerId);
        beginAim(id);
        const height = parseFloat(box.style.height);
        const position = (ev, ctrl) => aim(
          Math.max(0, Math.min(device - 16, start.x + Math.round((ev.clientX - e.clientX) / gestureScale))),
          Math.max(0, start.y + Math.round((ev.clientY - e.clientY) / gestureScale)),
          start.width, height, ctrl
        );
        const original = inner.style.translate;
        const move = trackAim((ev, ctrl) => {
          const p = position(ev, ctrl);
          box.style.translate = inner.style.translate = (p.x - start.x) + 'px ' + (p.y - start.y) + 'px';
          box.style.zIndex = '10';
        });
        const oldIndex = box.style.zIndex;
        function stop() {
          move.cancel();
          endAim();
          box.onpointermove = box.onpointercancel = box.onpointerup = null;
          box.style.translate = '';
          box.style.zIndex = oldIndex;
          inner.style.translate = original;
        }
        box.onpointermove = move;
        box.onpointercancel = stop;
        box.onpointerup = ev => {
          const final = position(ev, ev.ctrlKey);
          stop();
          if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 2) return;
          root.StudioLayout.patch(node, {...start, ...final, free:true, placed:true,
            adaptive:layout.adaptive ?? false});
          render();
        };
      });
    }
    box.addEventListener('mousedown', e => {
      if (free) return;
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      root.Store.select([id]);
      drag = { id: id, el: box, sx: e.clientX, sy: e.clientY, started: false, target: null, index: 0 };
    });
    box.addEventListener('dblclick', e => {
      e.stopPropagation();
      if (root.Panels) root.Panels.openSubface(id);
    });
  }

  /* ---------------------------------------------- 拖拽 */
  function onMove(e) {
    if (!drag) return;
    if (!drag.started) {
      if (Math.abs(e.clientX - drag.sx) < 5 && Math.abs(e.clientY - drag.sy) < 5) return;
      drag.started = true;
      drag.el.classList.add('dragging');
    }
    updateDrop(e);
  }

  function isContainer(id) {
    const n = root.Store.node(id);
    const def = n && UI.get(n.type);
    return !!(def && def.ports.out.some(p => p.kind === 'mount'));
  }

  function updateDrop(e) {
    const layer = shadow.querySelector('#__layers');
    if (!layer) return;
    const origin = layer.getBoundingClientRect();
    const boxes = Array.prototype.slice.call(layer.querySelectorAll('.blk'));

    let best = null;
    let bestDepth = -1;
    boxes.forEach(b => {
      const id = b.dataset.bid;
      if (id === drag.id) return;
      if (root.Store.isAncestor(drag.id, id)) return;   // 不能拖进自己的子孙
      if (!isContainer(id)) return;
      const r = b.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      const d = Number(b.dataset.depth) || 0;
      if (!best || d > bestDepth) { best = b; bestDepth = d; }
    });

    if (!best) {
      const page = root.Store.state.nodes.filter(n => n.type === 'page')[0];
      if (page && page.id !== drag.id) {
        best = layer.querySelector('.blk[data-bid="' + page.id + '"]');
      }
    }
    if (!best) {
      drag.target = null;
      hideLine();
      return;
    }

    const targetId = best.dataset.bid;
    const kids = root.Store.childrenOf(targetId).filter(n => n.id !== drag.id)
      .sort((a, b) => a.y - b.y || a.x - b.x);

    let index = kids.length;
    let lineY = null;
    let lastBottom = null;
    for (let i = 0; i < kids.length; i++) {
      const kb = layer.querySelector('.blk[data-bid="' + kids[i].id + '"]');
      if (!kb) continue;
      const kr = kb.getBoundingClientRect();
      lastBottom = kr.bottom;
      if (lineY === null && e.clientY < kr.top + kr.height / 2) {
        index = i;
        lineY = kr.top;
      }
    }
    if (index >= kids.length) lineY = lastBottom !== null ? lastBottom : (best.getBoundingClientRect().top + 8);

    drag.target = targetId;
    drag.index = index;
    showLine(origin, best, lineY);
  }

  function showLine(origin, boxEl, screenY) {
    let line = shadow.querySelector('.drop-line');
    if (!line) {
      line = document.createElement('div');
      line.className = 'drop-line';
      shadow.querySelector('#__layers').appendChild(line);
    }
    const r = boxEl.getBoundingClientRect();
    line.style.left = ((r.left - origin.left) / scale + 8) + 'px';
    line.style.top = ((screenY - origin.top) / scale) + 'px';
    line.style.width = Math.max(40, (r.width / scale) - 16) + 'px';
  }

  function hideLine() {
    const line = shadow && shadow.querySelector('.drop-line');
    if (line) line.remove();
  }

  function onUp() {
    if (!drag) return;
    const d = drag;
    drag = null;
    d.el.classList.remove('dragging');
    hideLine();
    if (!d.started || !d.target) return;
    const ok = root.Store.moveNode(d.id, d.target, d.index);
    if (!ok) toast('不能移动到自己的子级里');
    else toast('已重新排布'); 
  }

  /* ---------------------------------------------- 元素图样 */
  function catName(id) {
    const c = UI.CATS.filter(x => x.id === id)[0];
    return c ? c.name : '';
  }

  function specParams(def) {
    return Object.assign({}, def.defaults, choices[def.type]);
  }

  function sampleHtml(def, base) {
    const params = specParams(def);
    const slot = def.type !== 'motionFrame' && def.ports.out.some(p => p.kind === 'mount')
      ? '<div class="spec-slot">子模块</div>' : '';
    return def.render(params, base, slot) || '<div class="spec-empty">样式令牌 · 连接到模块后生效</div>';
  }

  function resourceGroup(def) {
    if (def.type === 'emojiNote') return 'Emoji';
    if (def.cat === 'motion') return '动效';
    if (def.cat === 'style' || def.type === 'heading') return '字体与配色';
    if (def.type === 'meterCard' || def.type === 'stat') return '数据可视化';
    return '界面组件';
  }

  function buildSpec() {
    const { base } = root.Render.build(root.Store.state);
    const recent = recentTypes.map(type => UI.get(type));
    let modules = recent.concat(UI.LIST.filter(def => !recentTypes.includes(def.type)));
    if (specFilter === 'open') modules = modules.filter(def => def.openSource);
    if (specFilter === 'recent') modules = modules.filter(def => !def.catalog && (def.openSource || recentTypes.includes(def.type)));
    if (specFilter === 'imported') modules = modules.filter(def => def.catalog);
    if (specFilter === 'motion') modules = modules.filter(def => def.cat === 'motion');
    if (specFilter === 'emoji') modules = modules.filter(def => def.type === 'emojiNote' || def.openSource?.group === 'Emoji');

    if (specFilter.startsWith('group:')) modules = modules.filter(def => def.openSource?.group === specFilter.slice(6));
    const total = modules.length;
    const pages = Math.max(1, Math.ceil(total/specPageSize));
    specPage = Math.min(pages-1,Math.max(0,specPage));
    document.getElementById('specPager').hidden = pages <= 1;
    document.getElementById('specPrev').disabled = !specPage;
    document.getElementById('specNext').disabled = specPage+1 >= pages;
    document.getElementById('specPage').textContent = (specPage+1)+' / '+pages;
    modules = modules.slice(specPage*specPageSize,(specPage+1)*specPageSize);

    function card(def) {
      const variant = def.sampleVariant || variants[def.type];
      const group = def.openSource?.group || resourceGroup(def);
      const credit = def.openSource ? '<details class="spec-credit"><summary>' +
        UI.esc(def.openSource.name) + ' · MIT</summary><a target="_blank" rel="noopener" href="' +
        def.openSource.url + '">项目主页</a> · <a target="_blank" rel="noopener" href="' +
        def.openSource.license + '">许可原文</a></details>' : '';
      let controls = '';
      if (variant) {
        const selected = specParams(def)[variant.field];
        controls = '<label>' + variant.label + ' <select data-variant>' +
          variant.options.map(([v,label]) => '<option value="' + UI.esc(v) + '"' + (v === selected ? ' selected' : '') +
            '>' + UI.esc(label) + '</option>').join('') + '</select></label>';
      }
      if (def.cat === 'motion') controls += '<button type="button" data-replay>重播动效</button>';
      return '<article class="spec-item" data-sample="' + def.type + '"><div class="spec-top"><b>' + UI.esc(def.label) +
        '</b><span>' + catName(def.cat) + '</span></div><div class="spec-canvas">' + sampleHtml(def,base) + '</div>' + credit +
        (controls ? '<div class="spec-options">' + controls + '</div>' : '') +
        '<div class="spec-foot"><button class="spec-add" data-add="' + def.type + '">' + (def.openSource ? '放入画布' : '加入构图') + '</button>' +
        (def.openSource ? '' : '<a href="resources.html?group=' + encodeURIComponent(group) +
          '" target="_blank" rel="noopener">' + group + '资源</a>') + '</div></article>';
    }

    function section(title, items) {
      if (!items.length) return '';
      return '<section class="spec-section"><h2>' + title + '</h2><div class="spec-grid">' +
        items.map(card).join('') + '</div></section>';
    }
    const sections = section('开源组件精选', modules.filter(def => def.openSource)) +
      section('工作台模块', modules.filter(def => !def.openSource));

    const motion = ['all','motion','open','recent'].includes(specFilter) && !specPage;
    const links = [['asset','装饰与微素材'],['motion','开源动效'],['emoji','Unicode Emoji'],['type','艺术字与字体'],['model','三维几何体']]
      .map(([key,label]) => '<button data-studio-spec="' + key + '">' + root.JimuIcon(key,16) + label + '</button>').join('');
    return { css: SPEC_CSS + (motion?StudioMotion.sampleCSS:''), html: '<div class="pv-root spec-root" style="' + root.Render.cssVars(base) + '">' +
      '<header class="spec-head"><h1>元素图样</h1><p>' + total + ' 个模块图样</p></header>' +
      '<section class="spec-sec"><h2>画布素材库</h2><div class="studio-links">' + links + '</div></section>'+(motion?StudioMotion.spec(specFilter==='motion'):'')+sections + '</div>' };
  }

  function bindSpec(pvRoot) {
    pvRoot.querySelectorAll('[data-motion]').forEach(b=>b.onclick=()=>StudioMotion.show(b.dataset.motion));
    pvRoot.querySelectorAll('[data-studio-spec]').forEach(b=>b.onclick=()=>root.StudioTools.open(b.dataset.studioSpec));
    const { base } = root.Render.build(root.Store.state);
    const refresh = card => {
      const preview = card.querySelector('.spec-canvas');
      preview.classList.add('spec-test-lift');
      preview.innerHTML = sampleHtml(UI.get(card.dataset.sample), base);
    };
    pvRoot.addEventListener('change', e => {
      if (!e.target.matches('[data-variant]')) return;
      const card = e.target.closest('[data-sample]');
      const type = card.dataset.sample;
      const variant = UI.get(type).sampleVariant || variants[type];
      choices[type] = { [variant.field]: e.target.value };
      refresh(card);
    });
    pvRoot.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.hasAttribute('data-add')) addFromSpec(btn.dataset.add);
      if (btn.hasAttribute('data-replay')) refresh(btn.closest('[data-sample]'));
    });
    pvRoot.addEventListener('submit', e => e.preventDefault());
  }

  function insertModule(type, params = {}, drop) {
    const def = UI.get(type);
    if (!def) return;
    const st = root.Store;
    const page = st.state.nodes.find(n => n.type === 'page');
    if (def.styleSource || type === 'page') {
      if (page && type === 'page') {
        st.select([page.id]);
        toast('已选中页面，可在属性中调整');
        return page;
      }
      root.Workspace.setMode('graph');
      return st.addNode(type, 60, st.state.nodes.length * 120, params);
    }
    if (document.querySelector('.app').dataset.mode === 'graph') root.Workspace.setMode('board');
    if (matchMedia('(max-width: 900px)').matches) root.Workspace.panel('library', false);
    root.Panels.Preview.toggle(false);
    setView('design');
    applyTransform();
    const origin = scaleEl.getBoundingClientRect();
    const viewport = scrollEl.getBoundingClientRect();
    const small = ['studioShape','studioEmoji','studioAsset','button','badge'].includes(type);
    const width = Math.min(device - 32, small ? 120 : def.cat === 'layout' ? 540 : 320);
    const nudge = st.state.nodes.filter(n => n.params.studioLayout?.placed).length % 6 * 22;
    const centerX = (viewport.left + viewport.width / 2 - origin.left) / scale - width / 2 + nudge;
    const centerY = (viewport.top + viewport.height / 3 - origin.top) / scale + nudge;
    const x = drop ? (drop.clientX - origin.left) / scale : Math.min(device - width, centerX);
    const y = drop ? (drop.clientY - origin.top) / scale : centerY;
    const landing = drop ? aim(x, y, 0, 0, drop.ctrlKey) : {x,y};
    const left = Math.max(0, Math.min(device - 16, Math.round(landing.x)));
    const studioLayout = {
      placed:true, free:true, adaptive:document.getElementById('adaptiveInsert').checked,
      basis:device, x:left, y:Math.max(0, Math.round(landing.y)), width:Math.min(width, device - left)
    };
    const lastY = st.state.nodes.reduce((max, n) => Math.max(max, n.y), 0);
    const node = st.addNode(type, (page?.x || 0) + 256, lastY + 148, {...params, studioLayout});
    render();
    if(params.studioMotion) root.Board.replayMotion([node.id]);
    toast('已放入图板：' + def.label);
    return node;
  }

  function placeOpenComponent(type, variant, point) {
    const def = UI.get(type);
    if (!def?.openSource) return;
    const value = def.sampleVariant?.options.find(option => option[0] === variant)?.[0] || def.defaults.variant;
    const params = value ? {variant:value} : {};
    if (point) return root.Store.addNode(type, point.x, point.y, params);
    return insertModule(type, params);
  }

  function addFromSpec(type) {
    insertModule(type, choices[type]);
  }

  /* ---------------------------------------------- 导出图样 PNG */
  function exportPng() {
    let doc;
    let label;
    if (view === 'design') {
      doc = root.Render.pageHtml(root.Store.state);
      label = '设计图样';
    } else {
      const live = shadow.querySelector('.spec-root');
      const copy = live.cloneNode(true);
      const controls = copy.querySelectorAll('select');
      live.querySelectorAll('select').forEach((select, i) => {
        Array.from(controls[i].options).forEach((option, j) => option.toggleAttribute('selected', j === select.selectedIndex));
      });
      doc = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><style>' +
        rootCss() + SPEC_CSS + StudioMotion.sampleCSS + '.jx-motion,.jx-wait i,.jx-skeleton i{animation:none!important}</style></head><body style="margin:0;background:#F5F9FE">' +
        copy.outerHTML + '</body></html>';
      label = '元素图样';
    }

    const h = Math.max(320, contentH);
    const width = sheetWidth();
    root.Export.rasterFromHtml(doc, width, h, 1, null)
      .then(cv => root.Export.saveCanvas(cv, label + '-' + width + '.png', 'image/png'))
      .then(() => toast('图样已导出'))
      .catch(() => toast('图样导出失败，请改用「导出」面板'));
  }


  /* ---------------------------------------------- 对外 */
  function setView(v) {
    if (view === v) return;
    view = v;
    guides.hidden = v !== 'design';
    document.getElementById('specTools').hidden = v !== 'spec';
    document.querySelector('.board-hint').hidden = v === 'spec';
    scrollEl.scrollTop = 0;
    zoom = 1;
    if (tabsEl) Array.prototype.forEach.call(tabsEl.children, b => {
      b.classList.toggle('on', b.dataset.board === v);
      b.setAttribute('aria-pressed', String(b.dataset.board === v));
    });
    render();
  }

  function setDevice(d) {
    device = d;
    scrollEl.scrollTop = scrollEl.scrollLeft = 0;
    zoom = 1;
    if (deviceEl) Array.prototype.forEach.call(deviceEl.children, b => {
      b.classList.toggle('on', Number(b.dataset.bdevice) === d);
      b.setAttribute('aria-pressed', String(Number(b.dataset.bdevice) === d));
    });
    render();
  }

  function init() {
    host = document.getElementById('boardHost');
    scrollEl = document.getElementById('boardScroll');
    paperEl = document.getElementById('boardPaper');
    scaleEl = document.getElementById('boardScale');
    zoomLabel = document.getElementById('boardZoom');
    tabsEl = document.getElementById('boardTabs');
    deviceEl = document.getElementById('boardDevice');
    if (!host || host.shadowRoot) return;
    shadow = host.attachShadow({ mode: 'open' });
    initGuides();

    if (tabsEl) Array.prototype.forEach.call(tabsEl.querySelectorAll('[data-board]'), b => {
      b.addEventListener('click', () => setView(b.dataset.board));
    });
    if (deviceEl) Array.prototype.forEach.call(deviceEl.querySelectorAll('[data-bdevice]'), b => {
      b.addEventListener('click', () => setDevice(Number(b.dataset.bdevice)));
    });
    const adaptive = document.getElementById('adaptiveInsert');
    adaptive.checked = localStorage.getItem('jimu.adaptiveInsert') === 'true';
    adaptive.onchange = () => localStorage.setItem('jimu.adaptiveInsert', String(adaptive.checked));
    const specSelect = document.getElementById('specFilter');
    for (const group of new Set(UI.LIST.filter(def=>def.openSource).map(def=>def.openSource.group))) {
      specSelect.add(new Option(group,'group:'+group));
    }
    function flip(step) {
      specPage += step;
      scrollEl.scrollTop = 0;
      render();
    }
    document.getElementById('specPrev').onclick = () => flip(-1);
    document.getElementById('specNext').onclick = () => flip(1);
    root.WheelPages.bind(scrollEl, document.getElementById('specPager'), {enabled:()=>view === 'spec'});
    specSelect.addEventListener('change', e => {
      specPage = 0;
      specFilter = e.target.value;
      scrollEl.scrollTop = 0;
      render();
    });
    document.getElementById('boardIn').onclick = () => magnify(1.2);
    document.getElementById('boardOut').onclick = () => magnify(1/1.2);
    zoomLabel.onclick = () => magnify(0);
    const fit = document.getElementById('boardFit');
    if (fit) fit.addEventListener('click', fitPaper);
    const exp = document.getElementById('boardExport');
    if (exp) exp.addEventListener('click', exportPng);

    const queueMove = root.frameTask(onMove);
    const queueScale = root.frameTask(transformAt);
    // 改变分栏比例时只调整画纸变换，松开后再测量内容并更新选择框。
    const previewSize = root.frameTask(() => {
      if (scrollEl.clientWidth && shadow.firstElementChild) applyTransform();
    });
    new ResizeObserver(previewSize).observe(scrollEl);
    window.addEventListener('mousemove', event => { if (drag) queueMove(event); });
    window.addEventListener('mouseup', () => {
      queueMove.flush();
      onUp();
    });
    window.addEventListener('resize', () => {
      if (!visible) return;
      clearTimeout(timer);
      timer = setTimeout(render, 200);
    });

    function showLanding(event) {
      const origin = scaleEl.getBoundingClientRect();
      aim((event.clientX - origin.left) / scale, (event.clientY - origin.top) / scale, 0, 0, bypass);
    }
    scrollEl.addEventListener('dragleave', event => {
      if (!scrollEl.contains(event.relatedTarget)) endAim();
    });
    // 模块库拖入图板
    scrollEl.addEventListener('dragover', e => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (view !== 'design' || !e.dataTransfer.types.some(t => t === 'text/modui' || t === 'text/jimu-studio')) return;
      if (!targets) beginAim();
      bypass = e.ctrlKey;
      lastAim = {paint:showLanding,event:e};
      showLanding(e);
    });
    scrollEl.addEventListener('drop', e => {
      e.preventDefault();
      const item = root.StudioTools.draggedItem();
      if (item && e.dataTransfer.getData('text/jimu-studio') === item.type) {
        insertModule(item.type, item.params, e);
        return;
      }
      const type = e.dataTransfer.getData('text/modui');
      if (!type || !UI.get(type)) return;
      const variant = e.dataTransfer.getData('text/modui-variant');
      const valid = UI.get(type).sampleVariant?.options.some(option => option[0] === variant);
      insertModule(type, valid ? {variant} : {}, e);
    });

    // Ctrl/⌘ + 滚轮缩放图板（只改 transform，不重建）
    scrollEl.addEventListener('wheel', e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const fitted = fitScale();
      zoom = Math.min(maxZoom / fitted, Math.max(minZoom / fitted, zoom * (e.deltaY > 0 ? 1 / 1.14 : 1.14)));
      queueScale({x:e.clientX, y:e.clientY});
    }, { passive: false });

    visible = true;
    // 窄屏首次进入时按可用设备宽度预览，用户仍可随时切换。
    if (matchMedia('(max-width:600px)').matches) setDevice(390);
    else if (matchMedia('(max-width:900px)').matches) setDevice(768);
    else render();
  }

  function show() {
    visible = true;
    render();
  }

  function resize() {
    if (!visible) return;
    render();
  }

  function scheduleResize() {
    if (!visible) return;
    clearTimeout(timer);
    timer = setTimeout(render, 120);
  }

  function schedule() {
    if (!visible) return;
    clearTimeout(timer);
    timer = setTimeout(render, 180);
  }

  root.Board = {
    replayMotion(ids) {
      for(const id of ids) {
        const target=shadow?.querySelector('.pv-block[data-bid="'+CSS.escape(id)+'"] > [data-jm]');
        if(!target) continue;
        target.classList.remove('jm-replay');
        void target.offsetWidth;
        target.classList.add('jm-replay');
      }
    },
    init,
    show,
    render,
    resize,
    scheduleResize,
    schedule,
    isVisible: () => visible,
    placeOpenComponent,
    insertModule,
    placement,
    paperWidth: () => device,
    reveal(id) {
      render();
      const box = shadow.querySelector('.blk[data-bid="' + CSS.escape(id) + '"]');
      if (box) scrollEl.scrollTop += box.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top - 28;
    },
    beginAim, aim, trackAim,
    blockSize(id) {
      const box=shadow?.querySelector('.blk[data-bid="'+CSS.escape(id)+'"]');
      return box?{width:parseFloat(box.style.width),height:parseFloat(box.style.height)}:null;
    },
    setView
  };

  root.Store.on('select', () => { if (visible) paintSelection(); });
  root.Store.on('change', () => { if (visible) schedule(); });
})(typeof window !== 'undefined' ? window : globalThis);


