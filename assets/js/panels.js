/* ============================================================
   积木 UI · 面板
   模块库 / 检查器 / 同级副界面（底层功能）/ 实时预览
   ============================================================ */
(function (root) {
  'use strict';

  const UI = root.UI;
  const esc = UI.esc;
  let sfNodeId = null;
  let previewTimer = null;
  let pendingScroll = 0;

  /* ============================================================
     通用字段控件
     ============================================================ */
  function control(node, f, prefix) {
    const v = node.params[f.k];
    const id = prefix + '_' + f.k;
    switch (f.type) {
      case 'textarea':
        return '<textarea class="inp" id="' + id + '" data-field="' + f.k + '" rows="3">' + esc(v) + '</textarea>';
      case 'select':
        return '<select class="inp" id="' + id + '" data-field="' + f.k + '">' +
          (f.options || []).map(o =>
            '<option value="' + esc(o[0]) + '"' + (String(v) === String(o[0]) ? ' selected' : '') + '>' +
            esc(o[1]) + '</option>').join('') + '</select>';
      case 'range':
        return '<div class="row"><input type="range" id="' + id + '" data-field="' + f.k + '"' +
          ' min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" value="' + Number(v) + '">' +
          '<span class="val">' + esc(v) + '</span></div>';
      case 'toggle':
        return '<div class="row"><span class="sw' + (v ? ' on' : '') + '" data-toggle="' + f.k + '"></span>' +
          '<span class="val">' + (v ? '开启' : '关闭') + '</span></div>';
      case 'color':
        return '<div class="row"><input type="color" id="' + id + '" data-field="' + f.k + '" value="' + esc(v) + '">' +
          '<span class="val" style="min-width:66px;text-align:left;font-family:var(--mono)">' + esc(v) + '</span></div>';
      default:
        return '<input class="inp" type="text" id="' + id + '" data-field="' + f.k + '" value="' + esc(v == null ? '' : v) + '"' +
          ' placeholder="' + esc(f.placeholder || '') + '">';
    }
  }

  function fieldHtml(node, f, prefix) {
    return '<div class="field"><label>' + esc(f.label) + '</label>' + control(node, f, prefix) + '</div>';
  }

  /* 字段事件：输入过程静默写入（不刷历史），聚焦时打一个历史点 */
  function bindFields(host, node) {
    host.querySelectorAll('[data-field]').forEach(el => {
      const k = el.dataset.field;
      let editing = false;
      el.addEventListener('input', () => {
        if (!editing) { root.Store.mark(); editing = true; }
      });
      el.addEventListener('blur', () => { editing = false; });
      el.addEventListener('change', () => { editing = false; });
      if (el.type === 'range') {
        el.addEventListener('input', () => {
          const vEl = el.parentElement.querySelector('.val');
          if (vEl) vEl.textContent = el.value;
          const patch = {}; patch[k] = Number(el.value);
          root.Store.setParams(node.id, patch, true);
          refreshSnippet();
        });
      } else {
        el.addEventListener('input', () => {
          const patch = {}; patch[k] = el.value;
          root.Store.setParams(node.id, patch, true);
          refreshSnippet();
        });
      }
    });

    host.querySelectorAll('[data-toggle]').forEach(sw => {
      sw.addEventListener('click', () => {
        const k = sw.dataset.toggle;
        const cur = !!node.params[k];
        const patch = {}; patch[k] = !cur;
        root.Store.setParams(node.id, patch); // commit：进历史并刷新面板
      });
    });
  }

  /* ============================================================
     模块库
     ============================================================ */
  function renderLibrary() {
    const host = document.getElementById('libraryScroll');
    if (!host) return;
    host.innerHTML = UI.CATS.map(cat => {
      const items = UI.byCat(cat.id).filter(def => !def.catalog);
      if (!items.length) return '';
      return '<div class="lib-group" data-cat="' + cat.id + '">' +
        '<div class="lib-group-head"><span class="dot" style="background:' + cat.color + '"></span>' +
        esc(cat.name) + '<span class="caret">' +
        '<svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8l4 4 4-4"/></svg>' +
        '</span></div>' +
        '<div class="lib-items">' + items.map(m =>
          '<button class="lib-item" draggable="true" data-type="' + m.type + '" title="' + esc(m.desc) + '">' +
          '<span class="ico">' + UI.icon(m.icon, 15) + '</span><span>' + esc(m.label) + '</span></button>'
        ).join('') + '</div></div>';
    }).join('');

    host.querySelectorAll('.lib-group-head').forEach(h => {
      h.addEventListener('click', () => h.parentElement.classList.toggle('collapsed'));
    });

    host.querySelectorAll('.lib-item').forEach(btn => {
      btn.addEventListener('dragstart', e => {
        e.dataTransfer.setData('text/modui', btn.dataset.type);
        e.dataTransfer.effectAllowed = 'copy';
      });
      btn.addEventListener('click', () => addAtCenter(btn.dataset.type));
    });

    const search = document.getElementById('libSearch');
    if (search) {
      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        host.querySelectorAll('.lib-item').forEach(btn => {
          const m = UI.get(btn.dataset.type);
          const hit = !q || (m.label + m.desc + m.type + UI.catOf(m.type).name).toLowerCase().includes(q);
          btn.style.display = hit ? '' : 'none';
        });
        host.querySelectorAll('.lib-group').forEach(g => {
          const any = Array.prototype.some.call(g.querySelectorAll('.lib-item'), b => b.style.display !== 'none');
          g.style.display = any ? '' : 'none';
        });
      });
    }
  }

  function addAtCenter(type) {
    const def = UI.get(type);
    if (!def) return;
    if (def.openSource) return root.Board.placeOpenComponent(type);
    const app = document.querySelector('.app');
    if (app.dataset.mode === 'board') return root.Board.insertModule(type);
    if (matchMedia('(max-width: 900px)').matches) root.Workspace.panel('library', false);
    const canvasEl = document.getElementById('canvas');
    const r = canvasEl.getBoundingClientRect();
    const v = root.Store.state.view;
    const jitter = (root.Store.state.nodes.length % 6) * 22;
    const x = (r.width / 2 - v.x) / v.k - 106 + jitter - 55;
    const y = (r.height / 2 - v.y) / v.k - 40 + jitter - 55;
    root.Store.addNode(type, x, y);
    if (root.App) root.App.toast('已加入「' + def.label + '」');
  }

  /* ============================================================
     检查器
     ============================================================ */
  function renderInspector() {
    const host = document.getElementById('inspector');
    if (!host) return;
    const sel = root.Store.selectedNodes();

    if (sel.length === 1) {
      host.innerHTML = nodeInspector(sel[0]);
      const node = sel[0];
      bindFields(host, node);
      host.querySelectorAll('[data-act-insp]').forEach(b => {
        b.addEventListener('click', () => {
          const act = b.dataset.actInsp;
          if (act === 'subface') openSubface(node.id);
          if (act === 'logic') root.JimuTerminal.open(node.id);
          if (act === 'delete') root.Store.removeNodes([node.id]);
          if (act === 'locate') root.Canvas.centerOn(node.id);
        });
      });
      return;
    }

    if (sel.length > 1) {
      host.innerHTML = '<div class="insp-head"><div class="insp-title">已选 ' + sel.length + ' 个模块</div>' +
        '<div class="insp-sub">' + sel.map(n => (UI.get(n.type) || {}).label).join(' · ') + '</div></div>' +
        '<div class="insp-actions"><button class="btn btn-outline" data-act-multi="dup">复制</button>' +
        '<button class="btn btn-outline" data-act-multi="del">删除</button></div>' +
        '<div class="insp-tip">多选时可整体拖动、复制、删除。按住 <b>Shift</b> 点选更多模块。</div>';
      host.querySelectorAll('[data-act-multi]').forEach(b => {
        b.addEventListener('click', () => {
          if (b.dataset.actMulti === 'dup') root.Store.duplicateSelection();
          else root.Store.removeNodes(root.Store.selection.slice());
        });
      });
      return;
    }

    host.innerHTML = themeInspector();
    bindTheme(host);
  }

  /* 右键「编辑属性」：把焦点落到检查器的第一个字段上 */
  function focusInspector() {
    const host = document.getElementById('inspector');
    if (!host) return;
    root.Workspace.panel('inspector', true);
    const first = host.querySelector('[data-field]');
    if (first) {
      first.focus();
      try { if (first.select) first.select(); } catch (e) { /* range/color 不支持 select */ }
    } else {
      host.scrollTop = 0;
    }
  }

  function nodeInspector(node) {
    const def = UI.get(node.type);
    if (!def) return '';
    const cat = UI.catOf(node.type);
    const isStyleSource = !!def.styleSource;
    return '<div class="insp-head">' +
      '<div class="insp-title"><span class="ico">' + UI.icon(def.icon, 16) + '</span>' + esc(def.label) +
      '<span class="node-kind" style="margin-left:auto">' + esc(cat.name) + '</span></div>' +
      '<div class="insp-sub">' + esc(def.desc) + '</div></div>' +
      '<div class="insp-body">' +
      (isStyleSource ? '' : '<button type="button" class="inspect-logic" data-act-insp="logic">'+root.JimuIcon('link',16)+
        '功能连接<span>'+root.Store.state.bindings.filter(b=>b.source===node.id).length+' 条 ›</span></button>') +
      (def.fields.length ? def.fields.map(f => fieldHtml(node, f, 'insp')).join('') : '') +
      '<div class="insp-actions">' +
      '<button class="btn btn-primary btn-sm" data-act-insp="subface">底层功能 ›</button>' +
      '<button class="btn btn-outline btn-sm" data-act-insp="locate">定位</button>' +
      '<button class="btn btn-icon btn-outline" data-act-insp="delete" title="删除">' +
      '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6"/></svg>' +
      '</button></div>' +
      (isStyleSource
        ? '<div class="insp-tip">这是<b>样式令牌</b>，不产生内容。把它的 ▢ 输出连到任意模块 / 页面的 ▢ 输入，该模块及其子级一起生效。</div>'
        : '<div class="insp-tip">把右侧 <b>○</b> 拖到另一模块左侧 <b>○</b> 完成拼装；<b>▢</b> 端口用于接样式令牌。双击节点可直接打开底层功能。</div>') +
      '</div>';
  }

  function themeInspector() {
    const theme = root.Store.state.theme;
    return '<div class="insp-head"><div class="insp-title">全局主题</div>' +
      '<div class="insp-sub">未选中模块时，这里编辑整页基调</div></div>' +
      '<div class="insp-body">' +
      '<div class="insp-sec">配色方案</div><div class="preset-grid">' +
      root.Render.THEMES.map(t =>
        '<button class="preset' + (theme.preset === t.id ? ' on' : '') + '" data-preset="' + t.id + '">' +
        '<span class="swatch" style="background:' + t.accent + '"></span>' + esc(t.name) + '</button>').join('') +
      '</div>' +
      '<div class="insp-sec">圆角基准</div>' +
      '<div class="field"><label>全局圆角</label><div class="row">' +
      '<input type="range" data-theme="radius" min="0" max="28" step="2" value="' + theme.radius + '">' +
      '<span class="val" id="themeRadiusVal">' + theme.radius + 'px</span></div></div>' +
      '<div class="insp-tip">想把某一枝改成别的颜色？把「配色令牌」拖进画布，连到目标模块的 <b>▢</b> 端口。' +
      '接了令牌的模块以令牌为准，不再跟随这里的主题。<br><br>' +
      '骨架：<b>页面</b> → <b>区块</b> → <b>栅格</b> → <b>卡片</b>。连线即层级。</div>' +
      '<div class="insp-sec">画布</div>' +
      '<div class="insp-actions"><button class="btn btn-outline btn-sm" data-theme-act="fit">适配视图</button>' +
      '<button class="btn btn-outline btn-sm" data-theme-act="sample">载入示例</button></div>' +
      '</div>';
  }

  function bindTheme(host) {
    host.querySelectorAll('[data-preset]').forEach(b => {
      b.addEventListener('click', () => {
        const id = b.dataset.preset;
        root.Store.commit(() => { root.Store.state.theme.preset = id; });
      });
    });
    const r = host.querySelector('[data-theme="radius"]');
    if (r) {
      let adjusting = false;
      r.addEventListener('change', () => { adjusting = false; });
      r.addEventListener('input', () => {
        if (!adjusting) { root.Store.mark(); adjusting = true; }
        const val = document.getElementById('themeRadiusVal');
        if (val) val.textContent = r.value + 'px';
        root.Store.state.theme.radius = Number(r.value);
        root.Store.quiet();
      });
    }
    host.querySelectorAll('[data-theme-act]').forEach(b => {
      b.addEventListener('click', () => {
        if (b.dataset.themeAct === 'fit') root.Canvas.fitView();
        else root.App.act('sample');
      });
    });
  }

  /* ============================================================
     同级副界面：参数 → 样式 → 输出
     ============================================================ */
  function bez(a, b) {    const dx = Math.max(24, Math.abs(b.x - a.x) * 0.55);
    return 'M ' + a.x + ' ' + a.y + ' C ' + (a.x + dx) + ' ' + a.y + ', ' + (b.x - dx) + ' ' + b.y + ', ' + b.x + ' ' + b.y;
  }

  function openSubface(nodeId) {
    const node = root.Store.node(nodeId);
    if (!node) return;
    root.JimuTerminal?.close();
    sfNodeId = nodeId;
    renderSubface();
    root.Store.select([nodeId]);
  }

  function closeSubface() {
    sfNodeId = null;
    const host = document.getElementById('subface');
    if (host) { host.hidden = true; host.innerHTML = ''; }
  }

  function currentSnippet(node) {
    const def = UI.get(node.type);
    if (!def) return '';
    if (def.styleSource) {
      return Object.keys(node.params).map(k => k + ': ' + node.params[k]).join('\n');
    }
    return root.Render.nodeSnippet(root.Store.state, node) || '（该模块不产生 HTML）';
  }

  function renderSubface() {
    const host = document.getElementById('subface');
    if (!host) return;
    const node = root.Store.node(sfNodeId);
    if (!node) { closeSubface(); return; }
    const def = UI.get(node.type);
    if (!def) { closeSubface(); return; }

    const st = root.Render.styleOf(root.Store.state, node);
    const srcs = root.Store.state.edges
      .filter(e => e.to.node === node.id && e.to.port === 'style')
      .map(e => root.Store.node(e.from.node))
      .filter(Boolean);

    host.hidden = false;
    host.innerHTML =
      '<div class="subface-head">' +
      '<span class="sf-badge">底层功能</span>' +
      '<span class="sf-title">' + esc(def.label) + '</span>' +
      '<span class="sf-crumb">主画布<span class="sep">/</span><b>' + esc(def.label) + '</b>' +
      '<span class="sep">/</span>参数 → 样式 → 输出</span>' +
      '<div class="sf-actions">' +
      (def.styleSource ? '' : '<button class="btn btn-sm btn-primary" data-sf="logic">功能连接</button>') +
      '<button class="btn btn-sm btn-outline" data-sf="locate">定位</button>' +
      '<button class="btn btn-sm btn-icon btn-outline" data-sf="close" title="关闭">' +
      '<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg>' +
      '</button></div></div>' +
      '<div class="sf-body" id="sfBody"><div class="sf-inner" style="width:880px;height:100%">' +
      '<div class="fn" id="fnParams" style="left:16px;top:12px;width:236px;height:calc(50% - 18px)">' +
      '<div class="fn-head"><span class="fn-dot"></span>参数<span class="fn-type">PARAMS</span></div>' +
      '<div class="fn-body">' + (def.fields.length
        ? def.fields.map(f => fieldHtml(node, f, 'sf')).join('')
        : '<div class="fn-ro">该模块没有可调参数。</div>') + '</div></div>' +

      '<div class="fn" id="fnStyle" style="left:16px;top:calc(50% + 6px);width:236px;height:calc(50% - 18px)">' +
      '<div class="fn-head"><span class="fn-dot" style="background:var(--cat-style)"></span>样式解析' +
      '<span class="fn-type">STYLE</span></div>' +
      '<div class="fn-body">' +
      '<div class="fn-ro">' + (srcs.length
        ? '接入令牌：' + srcs.map(s => '<b>' + esc((UI.get(s.type) || {}).label) + '</b>').join(' + ')
        : '未接样式令牌，继承全局主题') + '</div>' +
      '<div class="fn-ro">强调色 <b style="display:inline-block;width:10px;height:10px;border-radius:3px;background:' + st.accent + ';vertical-align:-1px"></b> ' + esc(st.accent) + '</div>' +
      '<div class="fn-ro">圆角 <b>' + st.radius + 'px</b></div>' +
      '<div class="fn-ro">间距 <b>' + st.gap + 'px</b></div>' +
      '<div class="fn-ro">表面 <b style="display:inline-block;width:10px;height:10px;border-radius:3px;background:' + st.surface + ';vertical-align:-1px"></b> ' + esc(st.surface) + '</div>' +
      '</div></div>' +

      '<div class="fn" id="fnOut" style="left:300px;top:12px;width:540px;height:calc(100% - 24px)">' +
      '<div class="fn-head"><span class="fn-dot" style="background:#4FBF8B"></span>输出' +
      '<span class="fn-type">' + (def.styleSource ? 'TOKENS' : 'HTML') + '</span></div>' +
      '<div class="fn-body"><div class="fn-ro" style="color:var(--ink-400)">' +
      (def.styleSource ? '样式令牌以键值对形式作用于下游模块。' : '该片段插入父模块的对应插槽。') + '</div>' +
      '<div class="fn-out" id="sfOutput">' + esc(currentSnippet(node)) + '</div>' +
      '</div></div>' +
      '<svg class="sf-links" id="sfLinks"></svg>' +
      '</div></div>';

    bindFields(host.querySelector('#fnParams'), node);
    host.querySelectorAll('[data-sf]').forEach(b => {
      b.addEventListener('click', () => {
        if (b.dataset.sf === 'close') closeSubface();
        else if (b.dataset.sf === 'logic') root.JimuTerminal.open(node.id);
        else root.Canvas.centerOn(node.id);
      });
    });
    requestAnimationFrame(drawSubfaceLinks);
  }

  function drawSubfaceLinks() {
    const svg = document.getElementById('sfLinks');
    if (!svg) return;
    const a = document.getElementById('fnParams');
    const b = document.getElementById('fnStyle');
    const c = document.getElementById('fnOut');
    if (!a || !b || !c) return;
    const box = svg.getBoundingClientRect();
    const pt = (el, side) => {
      const r = el.getBoundingClientRect();
      return {
        x: (side === 'r' ? r.right : r.left) - box.left,
        y: r.top - box.top + 34
      };
    };
    const pa = pt(a, 'r');
    const pb = pt(b, 'r');
    const pcTop = pt(c, 'l');
    const pcBot = { x: pcTop.x, y: pt(c, 'l').y + 120 };
    svg.innerHTML =
      '<path d="' + bez(pa, pcTop) + '"/>' +
      '<path class="dash" d="' + bez(pb, pcBot) + '"/>' +
      '<circle cx="' + pa.x + '" cy="' + pa.y + '" r="3" fill="#9CC3F4"/>' +
      '<circle cx="' + pb.x + '" cy="' + pb.y + '" r="3" fill="#7FC3BB"/>' +
      '<circle cx="' + pcTop.x + '" cy="' + pcTop.y + '" r="3" fill="#9CC3F4"/>' +
      '<circle cx="' + pcBot.x + '" cy="' + pcBot.y + '" r="3" fill="#7FC3BB"/>';
  }

  function refreshSnippet() {
    if (!sfNodeId) return;
    const box = document.getElementById('sfOutput');
    if (!box) return;
    const node = root.Store.node(sfNodeId);
    if (!node) return;
    box.textContent = currentSnippet(node);
  }

  /* ============================================================
     实时预览
     ============================================================ */
  const Preview = {
    open: false,
    device: 'desk',

    init() {
      window.addEventListener('message',e=>{
        const frame=document.getElementById('previewFrame');
        if (this.open && e.source===frame?.contentWindow && e.data?.kind==='jimu:scroll' &&
            Number.isFinite(e.data.y)) pendingScroll=Math.max(0,e.data.y);
      });
      document.querySelectorAll('[data-device]').forEach(b => {
        b.addEventListener('click', () => {
          this.device = b.dataset.device;
          document.querySelectorAll('[data-device]').forEach(x => x.classList.toggle('on', x === b));
          this.applyWidth();
        });
      });
      this.applyWidth();
    },

    applyWidth() {
      const frame = document.getElementById('previewStage');
      if (!frame) return;
      const map = { desk: '100%', tablet: '768px', phone: '390px' };
      frame.style.width = map[this.device] || '100%';
    },

    toggle(force) {
      this.open = typeof force === 'boolean' ? force : !this.open;
      const host = document.getElementById('preview');
      if (host) host.hidden = !this.open;
      const btn = document.querySelector('[data-act="preview"]');
      if (btn) btn.setAttribute('aria-pressed', String(this.open));
      if (this.open) this.now();
      else {
        clearTimeout(previewTimer);
        previewTimer=0;
        pendingScroll=0;
        const frame=document.getElementById('previewFrame');
        if (frame?.hasAttribute('srcdoc')) frame.removeAttribute('srcdoc');
      }
    },

    schedule() {
      if (!this.open) return;
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => this.now(), 220);
    },

    now() {
      const previous=document.getElementById('previewFrame');
      if (!previous || !this.open) return;
      clearTimeout(previewTimer);
      previewTimer=0;
      // 在可见容器内创建新沙箱。避免复用曾被隐藏的子页面时视口停留在零宽度。
      const frame=previous.cloneNode(false);
      frame.dataset.jimuReady='no';
      frame.addEventListener('load',()=>{
        if (!this.open || !frame.isConnected) return;
        frame.dataset.jimuReady='yes';
        if (pendingScroll) frame.contentWindow.postMessage({kind:'jimu:restore',y:pendingScroll},'*');
      },{once:true});
      frame.srcdoc=root.Render.pageHtml(root.Store.state,{preview:true});
      previous.replaceWith(frame);
    },

    trigger(id,event,value) {
      if (!this.open) this.toggle(true);
      else if (previewTimer) this.now();
      const frame=document.getElementById('previewFrame');
      const send=()=>{
        if (this.open && frame.isConnected) frame.contentWindow.postMessage({kind:'jimu:trigger',id,event,value},'*');
      };
      if (frame.dataset.jimuReady==='yes') send();
      else frame.addEventListener('load',send,{once:true});
    }
  };

  /* ============================================================
     对外
     ============================================================ */
  root.Panels = {
    init() {
      renderLibrary();
      renderInspector();
      Preview.init();
      root.Store.on('change', p => {
        if (p && p.rebuild) renderInspector();
        Preview.schedule();
      });
      root.Store.on('select', () => {
        renderInspector();
        if (sfNodeId && root.Store.selection.indexOf(sfNodeId) < 0) closeSubface();
      });
    },
    renderInspector,
    renderLibrary,
    openSubface,
    closeSubface,
    focusInspector,
    refreshSnippet,
    Preview
  };
})(typeof window !== 'undefined' ? window : globalThis);
