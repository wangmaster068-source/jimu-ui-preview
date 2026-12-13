/* ============================================================
   积木 UI · 启动与全局动作
   ============================================================ */
(function (root) {
  'use strict';

  const Store = root.Store;
  let toastTimer = null;
  let fileInput = null;

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
  }

  /* ---------------------------------------------- 状态栏 */
  function updateStatus() {
    const s = Store.state;
    const n = document.getElementById('statusNodes');
    const e = document.getElementById('statusEdges');
    if (n) n.textContent = s.nodes.length;
    if (e) e.textContent = s.edges.length;
  }

  function updateHistory() {
    const u = document.querySelector('[data-act="undo"]');
    const r = document.querySelector('[data-act="redo"]');
    if (u) u.disabled = !Store.canUndo();
    if (r) r.disabled = !Store.canRedo();
  }

  function setDirty() {
    const f = document.getElementById('saveFlag');
    if (!f) return;
    f.textContent = '保存中…';
    f.classList.add('dirty');
  }

  function setSaved(at) {
    const flag = document.getElementById('saveFlag');
    flag.textContent = '本机已保存 ' + at.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    flag.classList.remove('dirty', 'failed');
  }

  /* ---------------------------------------------- 导出面板 */
  let expOpts = { scale: 1, background: 'theme' };

  const EXP_ICON = {
    image: '<path d="M3 5.5h14v9H3z"/><circle cx="7.2" cy="9" r="1.2"/><path d="M4 14l3.6-3.2 2.6 2.4 2.3-2.2L16 14"/>',
    doc: '<path d="M6 3.5h5l3.5 3.5v9.5H6z"/><path d="M11 3.5V7h3.5M8 10.5h5M8 13h4"/>',
    proj: '<rect x="3.5" y="5" width="13" height="9.5" rx="2"/><path d="M3.5 8h13M7 10.5h2"/>'
  };

  function ensureExportGrid() {
    const grid = document.getElementById('exportGrid');
    if (!grid || grid.dataset.ready) return;
    grid.dataset.ready = '1';

    grid.innerHTML = root.Export.FORMATS.map(f =>
      '<button class="exp-card" data-key="' + f.key + '">' +
      '<span class="exp-ico"><svg viewBox="0 0 20 20" width="15" height="15" fill="none" ' +
      'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      (EXP_ICON[f.group] || EXP_ICON.doc) + '</svg></span>' +
      '<span class="exp-ext">' + f.ext + '</span>' +
      '<span class="exp-name">' + f.name + '</span>' +
      '<span class="exp-desc">' + f.desc + '</span>' +
      '</button>').join('');

    grid.querySelectorAll('.exp-card').forEach(card => {
      card.addEventListener('click', async () => {
        if (card.classList.contains('busy')) return;
        const nameEl = card.querySelector('.exp-name');
        const label = nameEl.textContent;
        card.classList.add('busy');
        nameEl.textContent = '生成中…';
        try {
          const res = await root.Export.run(card.dataset.key, expOpts);
          closeExportDialog();
          toast(res && res.note ? res.note : '已导出 ' + label);
        } catch (err) {
          toast('导出失败：' + (err && err.message ? err.message : '浏览器不支持'));
        }
        card.classList.remove('busy');
        nameEl.textContent = label;
      });
    });

    const scale = document.getElementById('expScale');
    if (scale) scale.querySelectorAll('[data-scale]').forEach(b => {
      b.addEventListener('click', () => {
        expOpts.scale = Number(b.dataset.scale);
        scale.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      });
    });

    const bg = document.getElementById('expBg');
    if (bg) bg.querySelectorAll('[data-bg]').forEach(b => {
      b.addEventListener('click', () => {
        expOpts.background = b.dataset.bg;
        bg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      });
    });

    document.querySelectorAll('[data-exp-close]').forEach(b => {
      b.addEventListener('click', closeExportDialog);
    });

    const imp = document.getElementById('expImport');
    if (imp) imp.addEventListener('click', () => {
      closeExportDialog();
      if (fileInput) fileInput.click();
    });
  }

  function openExportDialog() {
    const modal = document.getElementById('exportModal');
    if (!modal) return;
    ensureExportGrid();
    const summary=document.getElementById('expBindings');
    const report=root.JimuLogic.report(Store.state);
    summary.hidden=!Store.state.bindings.length;
    summary.dataset.broken=String(Boolean(report.errors.length));
    summary.textContent=report.errors.length ?
      report.errors.length+' 条功能连接需要修复，点击定位 →' :
      report.active.length+' 条功能连接将写入网页'+(report.paused.length?' · 已停用 '+report.paused.length+' 条':'')+'　查看连接 →';
    summary.onclick=()=>{ closeExportDialog(); root.JimuTerminal.open(null,report.errors[0]?.binding.id); };
    modal.hidden = false;
  }

  function closeExportDialog() {
    const modal = document.getElementById('exportModal');
    if (modal) modal.hidden = true;
  }

  function initImport() {
    fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '';
    fileInput.hidden = true;
    document.body.appendChild(fileInput);
    async function openFile(file) {
      if (!file) return;
      try {
        const kind=await root.StudioMedia.detect(file);
        if(root.StudioMedia.mediaType(kind)){await root.StudioMedia.applyFile(file,kind);toast('媒体已作为画板背景导入');return;}
        const zip=kind==='zip';
        if(!zip && kind!=='json')throw new Error('识别为 '+kind+'。可打开工程 JSON、交付 ZIP 或背景媒体');
        if (file.size > (zip ? 64 : 12) * 1024 * 1024) throw new Error('文件过大，请使用较小的工程 JSON');
        const data = zip ? root.Export.readProjectZip(await file.arrayBuffer()) : await file.text();
        Store.importJSON(await root.StudioMedia.prepareProject(data));
        root.Canvas.fitView();
        toast('已打开 ' + file.name + '，可撤销');
      } catch (err) { toast('打开失败：' + err.message); }
    }
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0]; fileInput.value = ''; await openFile(file);
    });
    document.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
    document.addEventListener('drop', e => {
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      if (e.dataTransfer.files.length !== 1) return toast('请一次打开一个工程文件');
      openFile(e.dataTransfer.files[0]);
    });
  }

  /* ---------------------------------------------- 动作 */
  function resetDoc(kind) {
    if (Store.state.nodes.length && !window.confirm('这会清空当前画布（本地自动保存也会被覆盖），继续？')) return;
    Store.reset(kind);
    root.Canvas.render();
    setTimeout(() => root.Canvas.fitView(), 30);
    toast(kind === 'blank' ? '已新建空白画布' : '已载入示例工程');
  }

  function act(name, el) {
    switch (name) {
      case 'open': fileInput.click(); break;
      case 'save': if (Store.flush()) toast('工程已保存到本机'); break;
      case 'copy': root.Export.run('json', {}).catch(() => toast('导出工程失败')); break;
      case 'restore': {
        const backup = Store.backup();
        if (!backup) return toast('尚无自动备份。修改已保存的草稿后将保留上一版。');
        if (confirm('恢复 ' + new Date(backup.at).toLocaleString() + ' 留存的旧版草稿？可撤销此操作。')) {
          try { Store.importJSON(backup.data); toast('已恢复备份'); } catch (e) { toast('恢复失败：' + e.message); }
        }
        break;
      }
      case 'new': resetDoc('blank'); break;
      case 'sample': resetDoc('sample'); break;
      case 'undo': Store.undo(); break;
      case 'redo': Store.redo(); break;
      case 'preview': root.Panels.Preview.toggle(); break;
      case 'closePreview': root.Panels.Preview.toggle(false); break;
      case 'export': openExportDialog(); break;
      default: break;
    }
  }

  function bindToolbar() {
    document.querySelectorAll('[data-act]').forEach(b => {
      b.addEventListener('click', () => {
        b.closest('details')?.removeAttribute('open');
        act(b.dataset.act, b);
      });
    });
    document.querySelectorAll('[data-hud]').forEach(b => {
      b.addEventListener('click', () => {
        const a = b.dataset.hud;
        if (a === 'in') root.Canvas.zoomBy(1.15);
        else if (a === 'out') root.Canvas.zoomBy(1 / 1.15);
        else if (a === 'fit') root.Canvas.fitView();
        else if (a === 'reset') root.Canvas.zoomBy(1 / Store.state.view.k);
      });
    });
  }

  /* 构图（左）与图板（右）的分栏：可拖动，比例记在本地 */
  function initSplitter() {
    const stage = document.querySelector('.stage-main');
    const graph = document.getElementById('paneGraph');
    const boardPane = document.getElementById('paneBoard');
    const split = document.getElementById('splitter');
    if (!stage || !graph || !boardPane || !split) return;

    const defaultRatio = 46;
    let ratio = defaultRatio;
    try {
      const saved = parseFloat(localStorage.getItem('modui.split'));
      if (saved >= 28 && saved <= 72) ratio = saved;
    } catch (e) { /* ignore */ }

    function apply(r) {
      ratio = Math.min(72, Math.max(28, r));
      split.setAttribute('aria-valuenow', Math.round(ratio));
      graph.style.flex = '0 0 ' + ratio + '%';
      boardPane.style.flex = '1 1 0';
    }
    apply(ratio);

    function finish() {
      split.classList.remove('dragging');
      document.body.style.cursor = '';
      try { localStorage.setItem('modui.split', String(ratio)); } catch {}
      root.Board.resize();
    }
    split.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !e.isPrimary) return;
      split.setPointerCapture(e.pointerId);
      split.classList.add('dragging');
      document.body.style.cursor = 'col-resize';
    });
    split.addEventListener('pointermove', e => {
      if (!split.hasPointerCapture(e.pointerId)) return;
      const r = stage.getBoundingClientRect();
      if (!r.width) return;
      apply(((e.clientX - r.left) / r.width) * 100);
      root.Board.scheduleResize();
    });
    split.addEventListener('lostpointercapture', finish);
    split.addEventListener('dblclick', () => { apply(defaultRatio); finish(); });
    split.addEventListener('keydown', e => {
      const keys = {ArrowLeft:ratio-2, ArrowRight:ratio+2, Home:28, End:72, Enter:defaultRatio};
      if (!Object.hasOwn(keys,e.key)) return;
      e.preventDefault();
      apply(keys[e.key]);
      finish();
    });
  }

  function bindKeys() {
    document.addEventListener('keydown', e => {
      if (document.querySelector('#designCenter[open]')) return;
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
      const meta = e.ctrlKey || e.metaKey;

      if (e.key === 'Escape') document.querySelector('.file-menu').open = false;
      if (meta && e.key.toLowerCase() === 'o') { e.preventDefault(); act('open'); return; }
      if (meta && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        act('save');
        return;
      }
      if (meta && e.code==='Backquote' && document.getElementById('exportModal').hidden) {
        e.preventDefault();
        root.JimuTerminal.toggle(true);
        return;
      }
      if (typing || e.target.closest('#logicDock')) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (root.Canvas.deleteSelection()) e.preventDefault();
      } else if (meta && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) Store.redo(); else Store.undo();
      } else if (meta && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        Store.redo();
      } else if (meta && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        Store.duplicateSelection();
      } else if (e.key === 'Escape') {
        const modal = document.getElementById('exportModal');
        if (modal && !modal.hidden) {
          closeExportDialog();
          return;
        }
        root.Panels.closeSubface();
        Store.select([]);
      }
    });
  }

  /* ---------------------------------------------- 启动 */
  function boot() {
    Store.init();
    root.Panels.init();
    root.Canvas.init();
    initSplitter();
    root.Board.init();
    root.Workspace.init();
    root.JimuTerminal.init();
    const params = new URLSearchParams(location.search);
    if (params.has('insert') && root.UI.get(params.get('insert'))?.openSource) {
      root.Board.placeOpenComponent(params.get('insert'), params.get('variant'));
      params.delete('insert');
      params.delete('variant');
      history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '') + location.hash);
    } else if (['open','imported'].includes(params.get('gallery'))) {
      root.Workspace.setMode('board');
      root.Board.setView('spec');
      const filter = document.getElementById('specFilter');
      filter.value = params.get('gallery');
      filter.dispatchEvent(new Event('change'));
    }
    bindToolbar();
    bindKeys();
    initImport();
    root.StudioTools.init();
    const tool=params.get('studio');
    if(tool)root.StudioTools.open(tool);

    const title = document.getElementById('docTitle');
    if (title) {
      title.value = Store.state.meta.title || '未命名页面';
      let titleMarked = false;
      title.addEventListener('blur', () => { titleMarked = false; });
      title.addEventListener('input', () => {
        if (!titleMarked) { Store.mark(); titleMarked = true; updateHistory(); }
        Store.state.meta.title = title.value.trim() || '未命名页面';
        Store.save();
      });
    }

    const count = document.getElementById('libCount');
    if (count) count.textContent = root.UI.LIST.filter(def=>!def.catalog).length + ' 个积木';

    Store.on('change', event => {
      // 拖动期间节点和连线已同步更新，保留当前指针目标。
      if (event.reason !== 'move') root.Canvas.render();
      if (document.activeElement !== title) title.value = Store.state.meta.title;
      updateStatus();
      updateHistory();
    });
    Store.on('saving', setDirty);
    Store.on('saved', e => setSaved(e.at));
    Store.on('saveError', e => {
      const flag = document.getElementById('saveFlag');
      flag.textContent = e.message; flag.classList.add('failed');
    });
    const finishSave = () => { if (Store.dirty) Store.flush(); };
    window.addEventListener('pagehide', finishSave);
    document.addEventListener('visibilitychange', () => { if (document.hidden) finishSave(); });
    document.addEventListener('click', e => { if (!e.target.closest('.file-menu')) document.querySelector('.file-menu').open = false; });

    updateStatus();
    updateHistory();
    if (Store.firstRun) setTimeout(() => root.Canvas.fitView(), 90);
  }

  root.App = { toast: toast, act: act };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);

