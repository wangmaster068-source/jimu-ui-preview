/* ============================================================
   积木 UI · 文档仓库
   文档 = { version, meta, theme, view, nodes[], edges[], bindings[] }
   node  = { id, type, x, y, params }
   edge  = { id, kind:'mount'|'style', from:{node,port}, to:{node,port} }
   ============================================================ */
(function (root) {
  'use strict';

  const UI = root.UI;
  const scope = document.documentElement.dataset.workspace;
  const KEY = scope && scope !== 'account' ? 'modui.doc.v3.' + scope : 'modui.doc.v3';
  const LIMIT = 60;
  const SNAP = 4;

  function uid(prefix) {
    const rnd = Math.random().toString(36).slice(2, 7);
    return (prefix || 'id') + '_' + Date.now().toString(36).slice(-4) + '_' + rnd;
  }

  const Store = {
    state: null,
    selection: [],
    undoStack: [],
    redoStack: [],
    _handlers: {},
    _saveTimer: null,
    dirty: false,
    lastStored: null,
    lastBackupAt: 0,

    /* ------------------------------------------------ 生命周期 */
    init() {
      let doc = null;
      try {
        const raw = localStorage.getItem(KEY);
        this.lastStored = raw;
        if (raw) doc = JSON.parse(raw);
      } catch (e) { doc = null; }
      this.firstRun = !doc;
      if (!doc || !Array.isArray(doc.nodes)) doc = root.Samples.build();
      this.state = doc;
      this.normalize(this.state);
      this.emit('change', { rebuild: true, silent: true });
      return this.state;
    },

    normalize(doc) {
      doc.version = doc.version || 1;
      doc.theme = Object.assign({ preset: 'morning', radius: 14 }, doc.theme || {});
      doc.view = Object.assign({ x: 40, y: 24, k: 1 }, doc.view || {});
      doc.meta = Object.assign({ title: '未命名页面' }, doc.meta || {});
      doc.nodes = Array.isArray(doc.nodes) ? doc.nodes : [];
      doc.edges = Array.isArray(doc.edges) ? doc.edges : [];
      doc.nodes.forEach(n => {
        const def = UI.get(n.type);
        n.params = Object.assign({}, def ? def.defaults : {}, n.params || {});
        n.x = Number(n.x) || 0;
        n.y = Number(n.y) || 0;
      });
      const ids = new Set(doc.nodes.map(n => n.id));
      doc.bindings = Array.isArray(doc.bindings) ? doc.bindings.filter(root.JimuLogic.structure) : [];
      const seen = new Set();
      doc.edges = doc.edges.filter(e => {
        if (!e || !e.from || !e.to) return false;
        if (!ids.has(e.from.node) || !ids.has(e.to.node)) return false;
        const key = e.from.node + e.from.port + '>' + e.to.node + e.to.port;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },

    /* ------------------------------------------------ 事件 */
    on(evt, fn) {
      (this._handlers[evt] = this._handlers[evt] || []).push(fn);
    },
    emit(evt, payload) {
      (this._handlers[evt] || []).forEach(fn => fn(payload || {}));
    },

    /* ------------------------------------------------ 查询 */
    node(id) {
      if (!this.state) return null;
      return this.state.nodes.filter(n => n.id === id)[0] || null;
    },
    edgesOf(nodeId) {
      return this.state.edges.filter(e => e.from.node === nodeId || e.to.node === nodeId);
    },
    kindOf(edge) {
      const a = this.node(edge.from.node);
      if (!a) return 'mount';
      const def = UI.get(a.type);
      const port = def && def.ports.out.filter(p => p.id === edge.from.port)[0];
      return port ? port.kind : (edge.kind || 'mount');
    },
    childrenOf(nodeId) {
      const out = [];
      this.state.edges.forEach(e => {
        if (e.from.node === nodeId && this.kindOf(e) === 'mount') {
          const n = this.node(e.to.node);
          if (n) out.push(n);
        }
      });
      return out.sort((a, b) => a.y - b.y || a.x - b.x);
    },
    selectedNodes() {
      return this.state.nodes.filter(n => this.selection.indexOf(n.id) >= 0);
    },
    isSelected(id) { return this.selection.indexOf(id) >= 0; },

    /* ------------------------------------------------ 选择 */
    select(ids) {
      this.selection = (ids || []).filter(id => !!this.node(id));
      this.emit('select', { ids: this.selection.slice() });
    },
    toggleSelect(id) {
      const i = this.selection.indexOf(id);
      if (i >= 0) this.selection.splice(i, 1);
      else this.selection.push(id);
      this.emit('select', { ids: this.selection.slice() });
    },

    /* ------------------------------------------------ 历史 */
    snapshot() {
      return JSON.stringify(this.state);
    },
    mark() {
      this.undoStack.push(this.snapshot());
      if (this.undoStack.length > LIMIT) this.undoStack.shift();
      this.redoStack.length = 0;
    },
    commit(fn, evt) {
      this.mark();
      if (typeof fn === 'function') fn();
      this.save();
      this.emit('change', { rebuild: true, reason: evt || 'commit' });
    },
    quiet(fn) {
      if (typeof fn === 'function') fn();
      this.save();
      this.emit('change', { rebuild: false, reason: 'quiet' });
    },
    undo() {
      if (!this.undoStack.length) return false;
      this.redoStack.push(this.snapshot());
      const prev = JSON.parse(this.undoStack.pop());
      this.state = prev;
      this.normalize(this.state);
      this.selection = this.selection.filter(id => !!this.node(id));
      this.save();
      this.emit('change', { rebuild: true, reason: 'undo' });
      this.emit('select', { ids: this.selection.slice() });
      return true;
    },
    redo() {
      if (!this.redoStack.length) return false;
      this.undoStack.push(this.snapshot());
      const next = JSON.parse(this.redoStack.pop());
      this.state = next;
      this.normalize(this.state);
      this.selection = this.selection.filter(id => !!this.node(id));
      this.save();
      this.emit('change', { rebuild: true, reason: 'redo' });
      this.emit('select', { ids: this.selection.slice() });
      return true;
    },
    canUndo() { return this.undoStack.length > 0; },
    canRedo() { return this.redoStack.length > 0; },

    /* ------------------------------------------------ 文档变更 */
    addNode(type, x, y, params) {
      const def = UI.get(type);
      if (!def) return null;
      const node = {
        id: uid('n'),
        type: type,
        x: Math.round((x || 0) / SNAP) * SNAP,
        y: Math.round((y || 0) / SNAP) * SNAP,
        params: Object.assign({}, def.defaults, params || {})
      };
      this.commit(() => {
        this.state.nodes.push(node);
        if (type === 'page' && this.state.nodes.find(n => n.type === 'page') === node) {
          const mounted = new Set(this.state.edges.filter(e => e.to.port === 'in').map(e => e.to.node));
          for (const child of this.state.nodes) {
            if (child !== node && child.params.studioLayout?.placed && !mounted.has(child.id)) {
              this.state.edges.push({id:uid('e'),kind:'mount',from:{node:node.id,port:'out'},to:{node:child.id,port:'in'}});
            }
          }
        }
        if (node.params.studioLayout?.placed || def.openSource || type.startsWith('studio')) {
          const page = this.state.nodes.find(n => n.type === 'page');
          if (page) this.state.edges.push({ id: uid('e'), kind: 'mount',
            from: { node: page.id, port: 'out' }, to: { node: node.id, port: 'in' } });
        }
      });
      this.select([node.id]);
      return node;
    },

    buildGroup(spec, parent, top = 0) {
      const nodes = [], edges = [];
      function add(item, owner, level) {
        const def = UI.get(item.type);
        const node = {id:uid('n'), type:item.type, x:60 + level * 268, y:top + nodes.length * 158,
          params:{...def.defaults, ...item.params}};
        nodes.push(node);
        if (owner) edges.push({id:uid('e'),kind:'mount',from:{node:owner.id,port:'out'},to:{node:node.id,port:'in'}});
        for (const child of item.children || []) add(child, node, level + 1);
      }
      add(spec, parent, parent ? 1 : 0);
      return {nodes,edges};
    },

    removeNodes(ids) {
      const set = new Set(ids || []);
      if (!set.size) return;
      this.commit(() => {
        this.state.nodes = this.state.nodes.filter(n => !set.has(n.id));
        this.state.bindings = this.state.bindings.filter(b => !set.has(b.source) && !set.has(b.target));
        this.state.edges = this.state.edges.filter(e => !set.has(e.from.node) && !set.has(e.to.node));
      });
      this.selection = this.selection.filter(id => !set.has(id));
      this.emit('select', { ids: this.selection.slice() });
    },

    duplicateSelection() {
      const nodes = this.selectedNodes();
      if (!nodes.length) return;
      const map = new Map();
      const copies = nodes.map(n => {
        const copy = {
          id: uid('n'), type: n.type,
          x: n.x + 28, y: n.y + 28,
          params: JSON.parse(JSON.stringify(n.params))
        };
        const layout = copy.params.studioLayout;
        if (layout?.placed && layout.free) {
          layout.x = Math.min(layout.basis - 16, layout.x + 24);
          layout.y += 24;
        }
        map.set(n.id, copy);
        return copy;
      });
      const innerEdges = this.state.edges
        .filter(e => map.has(e.from.node) && map.has(e.to.node))
        .map(e => ({
          id: uid('e'), kind: this.kindOf(e),
          from: { node: map.get(e.from.node).id, port: e.from.port },
          to: { node: map.get(e.to.node).id, port: e.to.port }
        }));
      this.commit(() => {
        this.state.nodes = this.state.nodes.concat(copies);
        this.state.edges = this.state.edges.concat(innerEdges);
        // 同时复制触发端和目标时改连副本。外部引用仍然指向原模块。
        const copiesOfBindings = this.state.bindings.filter(b=>map.has(b.source)).map(b=>{
          const next={...b,id:root.JimuLogic.newId(),source:map.get(b.source).id};
          if (b.target && map.has(b.target)) next.target=map.get(b.target).id;
          if (['text','notice','copy'].includes(b.action) && b.value) {
            next.value=b.value.replace(/\{\{\s*([\w.:-]+)\s*\}\}/g,(all,key)=>map.has(key)?'{{'+map.get(key).id+'}}':all);
          }
          return next;
        });
        this.state.bindings.push(...copiesOfBindings);
        const page = this.state.nodes.find(n => n.type === 'page');
        for (const copy of copies) {
          if (page && copy.params.studioLayout?.placed && !innerEdges.some(edge => edge.to.node === copy.id && edge.to.port === 'in')) {
            this.state.edges.push({id:uid('e'),kind:'mount',from:{node:page.id,port:'out'},to:{node:copy.id,port:'in'}});
          }
        }
      });
      this.select(copies.map(n => n.id));
    },

    setBindings(list) {
      root.JimuLogic.verifyImport(list);
      this.commit(()=>{ this.state.bindings=list; }, 'bindings');
    },

    // 给游离的模块树补一条到当前页面的结构连线，不改变已有父子关系。
    attachToPage(id) {
      const graph=root.JimuLogic.graph(this.state);
      const top=graph.rootOf(id);
      if (!graph.page || !root.JimuLogic.isModule(top) || top.type==='page' || graph.parents.has(top.id)) return false;
      return this.connect({node:graph.page.id,port:'out'},{node:top.id,port:'in'},'mount');
    },

    connect(from, to, kind) {
      if (!from || !to) return false;
      if (from.node === to.node) return false;
      // 一个输入端口只接受一条线：先清掉旧的
      this.commit(() => {
        this.state.edges = this.state.edges.filter(e => !(e.to.node === to.node && e.to.port === to.port));
        this.state.edges.push({
          id: uid('e'),
          kind: kind || 'mount',
          from: { node: from.node, port: from.port },
          to: { node: to.node, port: to.port }
        });
      });
      return true;
    },

    disconnect(edgeId) {
      this.commit(() => {
        this.state.edges = this.state.edges.filter(e => e.id !== edgeId);
      });
    },

    /* 断开某个模块的全部连线（右键菜单用） */
    detach(nodeId) {
      const has = this.state.edges.some(e => e.from.node === nodeId || e.to.node === nodeId);
      if (!has) return false;
      this.commit(() => {
        this.state.edges = this.state.edges.filter(e =>
          e.from.node !== nodeId && e.to.node !== nodeId);
      });
      return true;
    },

    parentOf(nodeId) {
      const e = this.state.edges.filter(x => x.to.node === nodeId && this.kindOf(x) === 'mount')[0];
      return e ? this.node(e.from.node) : null;
    },

    isAncestor(ancestorId, nodeId) {
      let cur = this.node(nodeId);
      let guard = 0;
      while (cur && guard++ < 200) {
        const p = this.parentOf(cur.id);
        if (!p) return false;
        if (p.id === ancestorId) return true;
        cur = p;
      }
      return false;
    },

    /* 图板拖拽用：换父级 + 在同级里插入到第 index 位
       顺序仍以画布 y 坐标为准，所以这里顺带改写 y。 */
    moveNode(nodeId, parentId, index) {
      const node = this.node(nodeId);
      const parent = this.node(parentId);
      if (!node || !parent || nodeId === parentId) return false;
      if (this.isAncestor(nodeId, parentId)) return false;

      this.commit(() => {
        this.state.edges = this.state.edges.filter(e =>
          !(e.to.node === nodeId && this.kindOf(e) === 'mount'));
        this.state.edges.push({
          id: uid('e'), kind: 'mount',
          from: { node: parentId, port: 'out' },
          to: { node: nodeId, port: 'in' }
        });

        const sibs = this.childrenOf(parentId)
          .filter(n => n.id !== nodeId)
          .sort((a, b) => a.y - b.y || a.x - b.x);

        let y;
        if (!sibs.length) y = parent.y + 40;
        else if (index <= 0) y = sibs[0].y - 96;
        else if (index >= sibs.length) y = sibs[sibs.length - 1].y + 136;
        else y = (sibs[index - 1].y + sibs[index].y) / 2;

        node.y = Math.round(y);
        if (parent.type === 'page' || parent.x + 240 > node.x) node.x = parent.x + 250;
      });
      return true;
    },

    setParams(nodeId, patch, silent) {
      const node = this.node(nodeId);
      if (!node) return;
      const apply = () => Object.assign(node.params, patch);
      if (silent) this.quiet(apply);
      else this.commit(apply);
    },

    /* ------------------------------------------------ 持久化 */
    save() {
      this.dirty = true;
      this.emit('saving');
      clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => this.flush(), 350);
    },
    flush() {
      clearTimeout(this._saveTimer);
      try {
        const current = localStorage.getItem(KEY);
        if (current !== this.lastStored) {
          this.emit('saveError', { message: '其他标签页已保存，请导出工程再刷新' });
          return false;
        }
        const data = JSON.stringify(this.state);
        localStorage.setItem(KEY, data);
        this.lastStored = data;
        this.dirty = false;
        if (current && current !== data && Date.now() - this.lastBackupAt >= 60000) {
          try {
            localStorage.setItem(KEY + '.backup', JSON.stringify({ at: Date.now(), data: current }));
            this.lastBackupAt = Date.now();
          } catch { /* 当前草稿优先于额外备份。 */ }
        }
        this.emit('saved', { at: new Date() });
        return true;
      } catch {
        this.emit('saveError', { message: '本机保存失败，请导出工程文件' });
        return false;
      }
    },
    backup() {
      try { return JSON.parse(localStorage.getItem(KEY + '.backup')); } catch { return null; }
    },
    replaceDoc(doc, reason) {
      this.normalize(doc);
      this.mark();
      this.state = doc;
      this.selection = [];
      this.save();
      this.emit('change', { rebuild: true, reason });
      this.emit('select', { ids: [] });
    },

    reset(kind) {
      const doc = kind === 'blank' ? { version: 1, meta: { title: '未命名页面' }, theme: { preset: 'morning', radius: 14 }, view: { x: 80, y: 80, k: 1 }, nodes: [], edges: [] } : root.Samples.build();
      this.replaceDoc(doc, 'reset');
    },

    exportJSON() {
      return JSON.stringify({
        app: 'modui', version: 1, exportedAt: new Date().toISOString(),
        meta: root.StudioMedia.exportMeta(this.state.meta), theme: this.state.theme,
        nodes: this.state.nodes, edges: this.state.edges, bindings: this.state.bindings
      }, null, 2);
    },

    importJSON(text) {
      const doc = JSON.parse(text.replace(/^\uFEFF/, ''), (key, value) => {
        if (['__proto__','prototype','constructor'].includes(key)) throw new Error('不支持的工程字段');
        return value;
      });
      if (!doc || !Array.isArray(doc.nodes)) throw new Error('不是有效的积木 UI 文档');
      const safeId = value => typeof value === 'string' && /^[a-zA-Z0-9_.:-]+$/.test(value);
      if (doc.nodes.some(n => !n || !safeId(n.id) || !safeId(n.type) || !UI.get(n.type)) ||
          new Set(doc.nodes.map(n => n.id)).size !== doc.nodes.length ||
          (doc.edges != null && (!Array.isArray(doc.edges) || doc.edges.some(e =>
            !e || !safeId(e.id) || !safeId(e.from?.node) || !safeId(e.to?.node) || !safeId(e.from?.port) || !safeId(e.to?.port))))) {
        throw new Error('节点或连线无效，当前工程已保留');
      }
      root.JimuLogic.verifyImport(doc.bindings);
      this.replaceDoc(doc, 'import');
    }
  };

  root.Store = Store;
})(typeof window !== 'undefined' ? window : globalThis);
