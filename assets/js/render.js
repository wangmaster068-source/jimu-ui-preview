/* ============================================================
   积木 UI · 渲染引擎
   输入：{ nodes, edges, theme }
   输出：真实的 HTML 页面（预览 iframe 与「导出 HTML」共用同一份）
   纯函数，不依赖 DOM，可在 Node 中做冒烟测试。
   ============================================================ */
(function (root) {
  'use strict';

  const UI = root.UI;
  const esc = UI.esc;

  const THEMES = [
    { id: 'morning', name: '晨雾蓝', accent: '#2F7DF6', bg: '#F5F9FE', tint: '#EDF5FF', deep: '#0F2E52' },
    { id: 'salt', name: '海盐', accent: '#2A93C9', bg: '#F4FAFD', tint: '#E9F6FC', deep: '#0C3646' },
    { id: 'iris', name: '鸢尾', accent: '#5A6CF0', bg: '#F6F7FE', tint: '#EEF0FF', deep: '#1A2150' },
    { id: 'sage', name: '青瓷', accent: '#2E9C8D', bg: '#F4FBFA', tint: '#E8F6F3', deep: '#0D3A33' },
    { id: 'lilac', name: '紫藤', accent: '#6046d9', bg: '#F8F8FC', tint: '#EDEBFF', deep: '#262044' },
    { id: 'slate', name: '远山', accent: '#54718E', bg: '#F6F9FC', tint: '#EDF3F9', deep: '#12293F' }
  ];

  function themeOf(state) {
    const t = THEMES.filter(x => x.id === state.theme.preset)[0] || THEMES[0];
    const radius = Number(state.theme.radius);
    return {
      id: t.id, name: t.name,
      accent: state.theme.accent || t.accent,
      bg: t.bg, tint: t.tint, deep: t.deep,
      radius: Number.isFinite(radius) ? radius : 14
    };
  }

  function baseStyle(theme) {
    return {
      accent: theme.accent,
      surface: '#FFFFFF',
      ink: '#0E2038',
      muted: '#5D7896',
      line: '#E3EBF5',
      tint: theme.tint,
      deep: theme.deep,
      radius: theme.radius,
      gap: 20
    };
  }

  function cssVars(st) {
    return '--accent:' + st.accent + ';--surface:' + st.surface + ';--ink:' + st.ink +
      ';--muted:' + st.muted + ';--line:' + st.line + ';--radius:' + st.radius + 'px' +
      ';--gap:' + st.gap + 'px;--tint:' + st.tint + ';--deep:' + st.deep;
  }

  /* ---------------------------------------------- 图索引 */
  function indexGraph(state) {
    const byId = new Map();
    (state.nodes || []).forEach(n => byId.set(n.id, n));

    const children = new Map();   // parentId -> [childNode]
    const styles = new Map();     // nodeId -> [styleSourceNode]
    const parentOf = new Map();   // nodeId -> parentId（结构连线）

    (state.edges || []).forEach(e => {
      if (!e || !e.from || !e.to) return;
      const a = byId.get(e.from.node);
      const b = byId.get(e.to.node);
      if (!a || !b) return;
      const def = UI.get(a.type);
      if (!def) return;
      const port = def.ports.out.filter(p => p.id === e.from.port)[0];
      const kind = port ? port.kind : (e.kind || 'mount');
      if (kind === 'style') {
        if (!styles.has(b.id)) styles.set(b.id, []);
        styles.get(b.id).push(a);
      } else {
        if (!children.has(a.id)) children.set(a.id, []);
        children.get(a.id).push(b);
        parentOf.set(b.id, a.id);
      }
    });

    // 按画布上的视觉位置排序，所见即所得
    children.forEach(arr => arr.sort((x, y) => (x.y || 0) - (y.y || 0) || (x.x || 0) - (y.x || 0)));

    return { byId, children, styles, parentOf };
  }

  function resolveStyle(node, parent, idx) {
    const accent = node.params?.templateAccent;
    if (typeof accent === 'string' && /^#[0-9a-f]{6}$/i.test(accent)) {
      parent = {...parent,accent,deep:accent,tint:accent+'12',ink:accent};
    }
    const srcs = idx.styles.get(node.id);
    if (!srcs || !srcs.length) return parent;
    const st = Object.assign({}, parent);
    srcs.forEach(src => {
      const p = src.params || {};
      if (src.type === 'styleColor') {
        if (p.accent) st.accent = p.accent;
        if (p.surface) st.surface = p.surface;
        if (p.ink) st.ink = p.ink;
      } else if (src.type === 'styleRadius') {
        const r = Number(p.radius);
        if (Number.isFinite(r)) st.radius = r;
      } else if (src.type === 'styleDensity') {
        const g = Number(p.gap);
        if (Number.isFinite(g)) st.gap = g;
      }
    });
    return st;
  }

  function renderNode(node, parent, idx, seen, opts) {
    const def = UI.get(node.type);
    if (!def || seen.has(node.id)) return '';
    seen.add(node.id);

    const st = resolveStyle(node, parent, idx);
    let kids = (idx.children.get(node.id) || [])
      .map(c => renderNode(c, st, idx, seen, opts))
      .join('');
    if(root.StudioLayout)kids=root.StudioLayout.children(kids,node);
    let out = def.render(node.params || {}, st, kids, node.id) || '';

    if(root.StudioLayout)out=root.StudioLayout.sized(out,node);
    if(root.StudioMotion)out=root.StudioMotion.mark(out,node);
    if(opts.interactive && out)out=root.JimuLogic.mark(out,node);
    // 图板模式：给每个积木打上真实块级标记（display:contents 不影响布局）
    if (opts && opts.blocks && out) {
      out = '<div class="pv-block" data-bid="' + node.id + '" data-type="' + node.type +
        '" style="display:contents">' + out + '</div>';
    }
    if (st !== parent && out) {
      out = '<div class="pv-scope" style="display:contents;' + cssVars(st) + '">' + out + '</div>';
    }
    if (node.type !== 'page' && node.params?.studioLayout?.placed && node.params.studioLayout.free && out) {
      opts.floating.set(node.id, out);
      return '';
    }
    return out;
  }

  function build(state, opts) {
    const theme = themeOf(state);
    const base = baseStyle(theme);
    const idx = indexGraph(state);
    opts = { ...opts, floating: new Map() };
    const seen = new Set();

    const pages = (state.nodes || []).filter(n => n.type === 'page');
    const page = pages[0];
    let body = '';
    let pageBg = theme.bg;

    if (page) {
      body = renderNode(page, base, idx, seen, opts);
      const p = page.params || {};
      if (p.bg === 'white') pageBg = '#FFFFFF';
      else if (p.bg === 'soft') pageBg = 'linear-gradient(180deg,' + theme.tint + ' 0%,#FFFFFF 46%)';
      else pageBg = theme.bg;
    } else {
      // 没有页面节点时，把游离的顶层模块兜底排成一页，方便随时预览
      const hasParent = new Set();
      (state.edges || []).forEach(e => {
        if (e?.to?.port==='in' && idx.byId.has(e.to.node)) hasParent.add(e.to.node);
      });
      const roots = (state.nodes || [])
        .filter(n => !hasParent.has(n.id) && n.type !== 'page' && !(UI.get(n.type) || {}).styleSource)
        .sort((a, b) => (a.y || 0) - (b.y || 0) || (a.x || 0) - (b.x || 0));
      body = '<div class="pv-page" style="--page-max:1080px;--page-pad:40px;--page-gap:24px">' +
        roots.map(n => renderNode(n, base, idx, seen, opts)).join('') + '</div>';
    }

    if (opts.floating.size) {
      // A shared grid cell keeps independent positions while sizing the page to the lowest item.
      const floating = state.nodes.map(node => opts.floating.get(node.id) || '').join('');
      body = '<div style="display:grid;grid-template-columns:minmax(0,1fr);isolation:isolate">' +
        '<div style="grid-area:1/1;min-width:0;align-self:start">' + body + '</div>' + floating + '</div>';
    }
    return { html: root.StudioMedia?root.StudioMedia.render(body,state.meta?.background):body, pageBg, theme, base };
  }

  /* ---------------------------------------------- 样式表 */
  const BASE_CSS = [
    '*,*::before,*::after{box-sizing:border-box}',
    'html{-webkit-text-size-adjust:100%}',
    'body{margin:0;font-family:"Inter","PingFang SC","Microsoft YaHei",system-ui,-apple-system,"Segoe UI",sans-serif;',
    'color:var(--ink);line-height:1.65;-webkit-font-smoothing:antialiased;background:#F5F9FE}',
    'a{color:inherit}',
    '.pv-page{max-width:var(--page-max,1080px);margin:0 auto;padding:var(--page-pad,40px) 24px;',
    'display:flex;flex-direction:column;gap:var(--page-gap,28px)}',
    /* 标题 */
    '.pv-h{margin:0;color:var(--ink);line-height:1.3;letter-spacing:-.015em}',
    '.pv-h1{font-size:clamp(30px,4.4vw,46px);font-weight:700;line-height:1.1;letter-spacing:-.03em;margin:0}',
    '.pv-h2{font-size:24px;font-weight:660}',
    '.pv-h3{font-size:18.5px;font-weight:650}',
    '.pv-h4{font-size:15px;font-weight:650}',
    /* 导航 */
    '.pv-nav{display:flex;align-items:center;gap:22px;padding:12px 16px;background:var(--surface);',
    'border:1px solid var(--line);border-radius:calc(var(--radius) + 2px)}',
    '.pv-nav.is-sticky{position:sticky;top:10px;z-index:20;box-shadow:0 10px 28px rgba(20,58,105,.07)}',
    '.pv-nav-brand{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:650;white-space:nowrap}',
    '.pv-brand-mark{width:20px;height:20px;border-radius:6px;background:var(--accent);position:relative;flex:0 0 auto}',
    '.pv-brand-mark::after{content:"";position:absolute;inset:6px;background:#fff;border-radius:2px;opacity:.9}',
    '.pv-nav-links{display:flex;gap:20px;margin-left:auto}',
    '.pv-nav-links a{font-size:13px;color:var(--muted);text-decoration:none;white-space:nowrap}',
    '.pv-nav-links a:hover{color:var(--accent)}',
    /* 首屏 */
    '.pv-hero{padding:56px 40px;border-radius:calc(var(--radius) + 6px);display:flex;flex-direction:column;gap:16px}',
    '.pv-hero.tone-tint{background:var(--tint)}',
    '.pv-hero.tone-white{background:var(--surface);border:1px solid var(--line)}',
    '.pv-hero.tone-deep{background:var(--deep)}',
    '.pv-hero.is-center{align-items:center;text-align:center}',
    '.pv-hero.has-art{display:grid;grid-template-columns:1.05fr 1fr;align-items:center;gap:3%;padding:3.2% 4.5%}',
    '.pv-hero.has-art.tone-tint{background:linear-gradient(112deg,#f7f7ff 1%,var(--tint) 65%,#e3e0ff)}',
    '.pv-hero-copy{display:flex;flex-direction:column;min-width:0;gap:20px;align-items:flex-start;overflow-wrap:anywhere;container-type:inline-size}',
    '.pv-hero-copy .pv-h1{font-size:clamp(33px,10.8cqi,62px);font-weight:750;line-height:1.21;letter-spacing:-.04em;color:#1c193d;text-wrap:balance}',
    '.pv-hero-copy .pv-lead{font-size:clamp(15px,3.25cqi,18px);line-height:1.7;color:#585775;max-width:27em}',
    '.pv-hero-copy .pv-eyebrow{font-size:13px;border-radius:7px;letter-spacing:.05em}',
    '.pv-hero-copy .pv-btn{font-size:15px;min-height:44px;height:auto;padding:10px 24px;white-space:normal}',
    '.pv-hero.has-art.is-center{grid-template-columns:1fr;gap:16px;justify-items:center}',
    '.pv-hero.has-art.is-center .pv-hero-copy{width:100%;align-items:center}',
    '.pv-hero.has-art.is-center .pv-actions{justify-content:center}',
    '.pv-block-art{display:block;width:100%;max-width:560px;height:auto;min-width:0;justify-self:center}',
    '.pv-hero.tone-deep .pv-h1{color:#fff}',
    '.pv-hero.tone-deep .pv-lead{color:rgba(255,255,255,.76)}',
    '.pv-hero.tone-deep .pv-eyebrow{color:#fff;background:rgba(255,255,255,.14)}',
    '.pv-hero.tone-deep .pv-btn-ghost{background:transparent;border-color:rgba(255,255,255,.3);color:#fff}',
    '.pv-eyebrow{display:inline-flex;align-items:center;font-size:11.5px;font-weight:650;letter-spacing:.06em;',
    'text-transform:uppercase;color:var(--accent);background:rgba(47,125,246,.09);padding:5px 11px;',
    'border-radius:999px;width:fit-content}',
    '.pv-hero.tone-deep .pv-eyebrow,.pv-hero .pv-eyebrow{background:color-mix(in srgb,var(--accent) 10%,transparent)}',
    '.pv-lead{margin:0;font-size:15px;line-height:1.75;color:var(--muted);max-width:52ch}',
    '.pv-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:6px}',
    /* 按钮 */
    '.pv-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;',
    'border-radius:calc(var(--radius) * .68);font-weight:600;text-decoration:none;cursor:pointer;',
    'border:1px solid transparent;transition:transform .15s ease,box-shadow .15s ease,background .15s ease;',
    'font-family:inherit;text-align:center;white-space:nowrap}',
    '.pv-btn:hover{transform:translateY(-1px)}',
    '.pv-btn-sm{height:32px;padding:0 13px;font-size:12.5px}',
    '.pv-btn-md{height:38px;padding:0 17px;font-size:13.5px}',
    '.pv-btn-lg{height:44px;padding:0 22px;font-size:14px}',
    '.pv-btn-primary{background:var(--accent);color:#fff;box-shadow:0 6px 16px color-mix(in srgb,var(--accent) 26%,transparent)}',
    '.pv-btn-ghost{background:var(--surface);border-color:var(--line);color:var(--ink)}',
    '.pv-btn-ghost:hover{background:var(--tint)}',
    '.pv-btn-quiet{background:transparent;color:var(--accent);padding-left:4px;padding-right:4px}',
    '.pv-btn-danger{background:#E4574C;color:#fff}',
    '.pv-btn-wrap.is-full .pv-btn{width:100%}',
    /* 区块 */
    '.pv-section{display:block}',
    '.pv-sec-inner{display:flex;flex-direction:column;gap:18px}',
    '.pv-sec-head{display:flex;flex-direction:column;gap:6px}',
    '.pv-sec-title{margin:0;font-size:22px;font-weight:660;letter-spacing:-.02em}',
    '.pv-sec-sub{margin:0;font-size:13.5px;color:var(--muted)}',
    '.pv-flow{display:flex;flex-direction:column;gap:var(--gap,16px);padding:var(--pad,0)}',
    '.pv-flow.is-row{flex-direction:row;flex-wrap:wrap;align-items:center}',
    '.pv-section.pv-panel{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:24px}',
    '.pv-section.pv-tint{background:var(--tint);border-radius:var(--radius);padding:24px}',
    /* 栅格 */
    '.pv-grid{display:grid;grid-template-columns:repeat(var(--cols,3),minmax(0,1fr));gap:var(--gap,16px)}',
    '.pv-grid.is-equal > *{height:100%}',
    '.pv-grid.is-equal .pv-card{height:100%}',
    /* 卡片 */
    '.pv-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);',
    'padding:var(--pad,20px);display:flex;flex-direction:column;gap:8px}',
    '.pv-card.is-hover{transition:transform .18s ease,box-shadow .18s ease,border-color .18s ease}',
    '.pv-card.is-hover:hover{transform:translateY(-3px);box-shadow:0 16px 32px rgba(20,58,105,.09);',
    'border-color:color-mix(in srgb,var(--accent) 32%,var(--line))}',
    '.pv-glyph{width:30px;height:30px;border-radius:9px;display:inline-flex;align-items:center;',
    'justify-content:center;font-size:12px;font-weight:700;color:var(--accent);',
    'background:color-mix(in srgb,var(--accent) 12%,transparent);margin-bottom:2px}',
    '.pv-card-title{margin:0;font-size:15.5px;font-weight:650;line-height:1.4}',
    '.pv-card-desc{margin:0;font-size:13px;line-height:1.7;color:var(--muted)}',
    '.pv-card-body{margin-top:4px;display:flex;flex-direction:column;gap:8px;align-items:flex-start}',
    /* 文本 */
    '.pv-text{margin:0;line-height:1.8}.pv-text.tone-ink{color:var(--ink)}',
    '.pv-text.tone-muted{color:var(--muted)}.pv-text.tone-accent{color:var(--accent)}',
    /* 媒体 */
    '.pv-figure{margin:0;display:flex;flex-direction:column;gap:6px}',
    '.pv-media{width:100%;border-radius:var(--radius);display:flex;align-items:center;justify-content:center;',
    'font-size:12px;font-weight:600;color:color-mix(in srgb,var(--accent) 62%,#fff);',
    'position:relative;overflow:hidden;border:1px solid var(--line)}',
    '.ratio-16-9{aspect-ratio:16/9}.ratio-4-3{aspect-ratio:4/3}.ratio-1-1{aspect-ratio:1/1}',
    '.ratio-3-4{aspect-ratio:3/4}.ratio-21-9{aspect-ratio:21/9}',
    '.pv-media.tone-soft{background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 15%,#fff),color-mix(in srgb,var(--accent) 4%,#fff))}',
    '.pv-media.tone-line{background:repeating-linear-gradient(135deg,#FBFDFF,#FBFDFF 10px,#F0F6FF 10px,#F0F6FF 20px)}',
    '.pv-media.tone-solid{background:#EFF4FA}',
    '.pv-cap{font-size:11.5px;color:var(--muted);margin:0}',
    /* 标签 */
    '.pv-badge{display:inline-flex;align-items:center;font-size:11px;font-weight:650;padding:3px 9px;',
    'border-radius:999px;line-height:1.6;width:fit-content}',
    '.pv-badge.tone-blue{background:#EAF2FF;color:#1A61D4}',
    '.pv-badge.tone-green{background:#E7F7F0;color:#1E855C}',
    '.pv-badge.tone-amber{background:#FFF4E2;color:#A2681A}',
    '.pv-badge.tone-gray{background:#F1F4F8;color:#5D7896}',
    '.pv-badge.tone-red{background:#FDEDEC;color:#B4382E}',
    /* 分割线 */
    '.pv-divider{border:0;border-top:1px solid var(--line)}',
    '.pv-divider.is-dashed{border-top-style:dashed}',
    '.pv-divider.is-dotted{border-top-style:dotted}',
    /* 引用 */
    '.pv-quote{margin:0;padding:4px 0 4px 16px;border-left:3px solid var(--accent);',
    'display:flex;flex-direction:column;gap:8px}',
    '.pv-quote p{margin:0;font-size:14.5px;line-height:1.75;color:var(--ink)}',
    '.pv-quote cite{font-style:normal;font-size:12px;color:var(--muted)}',
    /* 列表 */
    '.pv-list{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;color:var(--ink)}',
    '.pv-list li{padding:8px 0;line-height:1.65}',
    '.pv-list.is-divided li + li{border-top:1px solid var(--line)}',
    '.pv-list.is-numbered{counter-reset:n}',
    '.pv-list.is-numbered li{counter-increment:n;display:flex;gap:10px;align-items:flex-start}',
    '.pv-list.is-numbered li::before{content:counter(n);flex:0 0 20px;height:20px;border-radius:6px;',
    'background:var(--tint);color:var(--accent);font-size:11px;font-weight:700;display:flex;',
    'align-items:center;justify-content:center;margin-top:3px}',
    '.pv-list.is-check li{position:relative;padding-left:26px}',
    '.pv-list.is-check li::before{content:"";position:absolute;left:1px;top:14px;width:13px;height:7px;',
    'border-left:2px solid var(--accent);border-bottom:2px solid var(--accent);transform:rotate(-45deg)}',
    /* 数据卡 */
    '.pv-stat{display:flex;flex-direction:column;gap:2px;padding:18px 20px;border:1px solid var(--line);',
    'border-radius:var(--radius);background:var(--surface)}',
    '.pv-stat-value{font-size:32px;font-weight:700;letter-spacing:-.03em;color:var(--accent);line-height:1.25}',
    '.pv-stat-label{font-size:13px;font-weight:650;color:var(--ink)}',
    '.pv-stat-note{font-size:11.5px;color:var(--muted)}',
    /* 表单 */
    '.pv-form{display:flex;flex-direction:column;gap:14px;background:var(--surface);',
    'border:1px solid var(--line);border-radius:var(--radius);padding:24px}',
    '.pv-form-title{margin:0;font-size:17px;font-weight:660}',
    '.pv-form-desc{margin:0;font-size:12.5px;color:var(--muted)}',
    '.pv-form-fields{display:flex;flex-direction:column;gap:12px}',
    '.pv-form-fields.is-row{flex-direction:row;flex-wrap:wrap}',
    '.pv-form-fields.is-row > *{flex:1 1 190px}',
    '.pv-form-foot{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
    '.pv-form-note{font-size:11.5px;color:var(--muted)}',
    '.pv-field{display:flex;flex-direction:column;gap:5px}',
    '.pv-label{font-size:12px;font-weight:600;color:var(--ink)}',
    '.pv-req{font-style:normal;color:#E4574C;margin-left:2px}',
    '.pv-input{height:38px;width:100%;border:1px solid var(--line);border-radius:calc(var(--radius) * .6);',
    'padding:0 11px;font-size:13px;font-family:inherit;color:var(--ink);background:#fff;outline:none}',
    '.pv-input:focus{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 14%,transparent)}',
    '.pv-select{appearance:none;-webkit-appearance:none;background-image:linear-gradient(45deg,transparent 50%,#8FA6BE 50%),linear-gradient(135deg,#8FA6BE 50%,transparent 50%);',
    'background-position:calc(100% - 15px) 16px,calc(100% - 10px) 16px;background-size:5px 5px,5px 5px;background-repeat:no-repeat}',
    '.pv-hint{font-size:11px;color:var(--muted)}',
    '.pv-switch-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:10px 0}',
    '.pv-switch-row .pv-hint{display:block;margin-top:2px}',
    '.pv-toggle{width:36px;height:20px;border-radius:999px;background:#DFE7F1;position:relative;flex:0 0 auto;display:inline-block}',
    '.pv-toggle::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;',
    'background:#fff;transition:transform .16s ease;box-shadow:0 1px 2px rgba(0,0,0,.2)}',
    '.pv-switch-row{position:relative;cursor:pointer}.pv-switch-control{position:absolute;width:1px;height:1px;clip-path:inset(50%)}',
    '.pv-switch-control:focus-visible + .pv-toggle{outline:2px solid var(--accent);outline-offset:3px}',
    '.pv-switch-control:checked + .pv-toggle{background:var(--accent)}',
    '[data-jimu-id][hidden],.jimu-status[hidden]{display:none!important}',
    '[data-jimu-id]{scroll-margin-block-start:84px}[data-jimu-click]{cursor:pointer}',
    '[data-jimu-click]:focus-visible{outline:2px solid var(--accent);outline-offset:4px}',
    '[data-jimu-id][aria-busy=true]{cursor:progress;opacity:.72}',
    '.jimu-status{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#242537;color:white;',
    'font:14px/1.55 system-ui,sans-serif;padding:11px 19px;border-radius:11px;max-width:min(520px,90vw);',
    'overflow-wrap:anywhere;z-index:2147483647;box-shadow:0 6px 24px #0002}.jimu-status[data-error=true]{background:#a72e47}',
    '.pv-switch-control:checked + .pv-toggle::after{transform:translateX(16px)}',
    /* 页脚 */
    '.pv-footer{display:flex;flex-direction:column;gap:14px;padding:24px 4px 8px;border-top:1px solid var(--line)}',
    '.pv-footer-main{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;flex-wrap:wrap}',
    '.pv-footer-brand{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--muted);flex-wrap:wrap}',
    '.pv-footer-brand b{color:var(--ink);font-weight:650;font-size:14px}',
    '.pv-footer-links{display:flex;gap:18px;flex-wrap:wrap}',
    '.pv-footer-links a{font-size:12px;color:var(--muted);text-decoration:none}',
    '.pv-footer-copy{font-size:11.5px;color:#96A9BE}',
    /* 响应式 */
    '@media (max-width:760px){',
    '.pv-page{padding:var(--page-pad,40px) 16px}',
    '.pv-nav{padding:10px 12px;gap:12px;position:static}',
    '.pv-nav-links{display:none}',
    '.pv-hero{padding:36px 22px}',
    '.pv-hero.has-art{grid-template-columns:1fr;gap:14px;padding:28px 20px 14px}',
    '.pv-hero-copy{width:100%;gap:14px}.pv-hero-copy .pv-btn{padding:8px 16px;font-size:14px}',
    '.pv-block-art{max-width:295px}',
    '.pv-grid{grid-template-columns:1fr}',
    '.pv-section.pv-panel,.pv-section.pv-tint,.pv-form{padding:18px}',
    '.pv-footer-main{flex-direction:column}',
    '.pv-flow.is-row{flex-direction:column;align-items:stretch}',
    '}'
  ].join('') + `
.jx-box{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:20px;color:var(--ink);overflow-wrap:anywhere}
.jx-box p{margin:8px 0 0;color:var(--muted);line-height:1.6}
.jx-faq summary{cursor:pointer;font-weight:650}.jx-faq summary::marker{color:var(--accent)}
.jx-timeline{list-style:none;margin:16px 0 0;padding:0}.jx-timeline li{position:relative;padding:0 0 18px 22px;margin-left:5px;border-left:2px solid var(--line)}.jx-timeline li:last-child{border-color:transparent;padding-bottom:0}.jx-timeline li::before{content:"";position:absolute;left:-6px;top:.38em;width:10px;height:10px;border-radius:50%;background:var(--accent)}
.jx-meter,.jx-profile,.jx-note,.jx-wait{display:flex;align-items:center;gap:14px}.jx-meter{justify-content:space-between}.jx-meter b{color:var(--accent)}.jx-box progress{display:block;width:100%;height:10px;margin-top:14px;border:none;border-radius:6px;overflow:hidden;accent-color:var(--accent)}.jx-box progress::-webkit-progress-bar{background:var(--tint)}.jx-box progress::-webkit-progress-value{background:var(--accent)}
.jx-note{align-items:flex-start;border-inline-start:4px solid var(--accent)}.jx-note>span{font-size:1.6em}.jx-profile>span{display:grid;place-items:center;min-width:44px;height:44px;border-radius:50%;background:var(--tint);color:var(--accent);font-size:20px}
.jx-wait{color:var(--muted)}.jx-wait span{display:flex;gap:4px}.jx-wait i{width:7px;height:7px;border-radius:50%;background:var(--accent)}
.jx-skeleton i{display:block;height:12px;border-radius:6px;background:linear-gradient(110deg,var(--line) 25%,var(--tint) 45%,var(--line) 65%);background-size:200% 100%}.jx-skeleton i+i{margin-top:10px}.jx-skeleton i:last-child{width:65%}
@media (prefers-reduced-motion:no-preference){.jx-fade{animation:jx-fade var(--jx-time) ease-out}.jx-rise{animation:jx-rise var(--jx-time) ease-out}.jx-pop{animation:jx-pop var(--jx-time) ease-out}.jx-lift{transition:transform var(--jx-time) ease}.jx-lift:hover,.jx-lift:focus-within{transform:translateY(-4px)}.jx-wait i{animation:jx-dot var(--jx-time) ease-in-out infinite}.jx-wait i:nth-child(2){animation-delay:calc(var(--jx-time) * .15)}.jx-wait i:nth-child(3){animation-delay:calc(var(--jx-time) * .3)}.jx-skeleton i{animation:jx-sweep 1.8s linear infinite}}
@keyframes jx-fade{from{opacity:.15}to{opacity:1}}@keyframes jx-rise{from{opacity:.2;transform:translateY(10px)}to{opacity:1;transform:none}}@keyframes jx-pop{from{opacity:.3;transform:scale(.96)}to{opacity:1;transform:none}}@keyframes jx-dot{50%{transform:translateY(-3px)}}@keyframes jx-sweep{from{background-position:200% 0}to{background-position:0 0}}
@media print{.jx-motion,.jx-wait i,.jx-skeleton i{animation:none!important;transform:none!important}}
` + (root.OpenSourceAssets ? root.OpenSourceAssets.notices + '\n' + root.OpenSourceAssets.css : '');

  /* ---------------------------------------------- 输出 */
  function cssFor(state,board=false) {
    const fontIds=new Set(), projects=new Set();let emoji=false;
    for(const node of state.nodes){
      if(node.type==='studioLetter')fontIds.add(node.params.font||root.StudioFonts?.items[0]?.id);
      if(node.type==='studioAsset')projects.add(node.params.source);
      if(node.type==='studioEmoji')emoji=true;
    }
    const ids=[...fontIds];
    const templateLicenses = new Set(state.nodes.map(n => n.params?.templateLicense).filter(Boolean));
    const credits = [...templateLicenses].map(key => root.DesignTemplates?.licenses[key]);
    const notice=[...credits,...(root.StudioSources||[]).filter(s=>projects.has(s.id)).map(s=>s.name+' '+s.url+' '+s.notice),ids.length&&root.StudioFonts?.noticeFor(ids),emoji&&root.StudioEmoji?.notice].filter(Boolean).join('\n').replace(/\*\//g,'* /').replace(/</g,'‹');
    return BASE_CSS + '\n'+STUDIO_CSS+ '\n'+ (ids.length?root.StudioFonts.cssFor(ids):'')+'\n/* '+notice+' */'+(root.StudioMotion?.css(state,board)||'');
  }
  const STUDIO_CSS='.studio-size{box-sizing:border-box;position:relative}.studio-size> :first-child{max-width:100%}.studio-size[style*="height:"]>:first-child{min-height:100%}.studio-scene{position:relative;isolation:isolate;overflow:clip;min-height:320px}.studio-bg{position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden}.studio-bg img,.studio-bg video{width:100%;height:100%;display:block}.studio-bg.bg-wash,.studio-bg.bg-drift:empty,.studio-bg.bg-pulse:empty{background:linear-gradient(120deg,#c1d6ed,#c6ead8,#ded0ef);background-size:220% 220%}.studio-bg.bg-wash:after{content:"";position:absolute;inset:0;background:linear-gradient(110deg,#8ebbe155,transparent,#a399df77);background-size:220% 220%}@media(prefers-reduced-motion:no-preference){.bg-drift{animation:studioDrift var(--bg-period) ease-in-out infinite alternate}.bg-pulse{animation:studioPulse var(--bg-period) ease-in-out infinite alternate}.bg-wash,.bg-wash:after{animation:studioWash var(--bg-period) ease-in-out infinite alternate}}@keyframes studioDrift{from{transform:scale(1.14) translateX(-3%)}to{transform:scale(1.14) translateX(3%)}}@keyframes studioPulse{to{transform:scale(1.12)}}@keyframes studioWash{to{background-position:100% 100%}}';
  function pageHtml(state, options={}) {
    const built = build(state, {interactive:!options.static});
    const tags = options.static ? '' : options.package
      ? '\n<script src="assets/actions.js"></script>\n<script src="assets/custom.js"></script>'
      : '\n<script>\n' + root.JimuLogic.script(state,!!options.preview) + '</script>';
    const title = (state.meta && state.meta.title) || '积木 UI 页面';
    return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      (options.preview ? '<meta http-equiv="Content-Security-Policy" content="connect-src \'none\'; form-action \'none\'; base-uri \'none\'">\n' : '') +
      '<title>' + esc(title) + '</title>\n<style>\n' + cssFor(state) + '\n</style>\n</head>\n' +
      '<body style="background:' + built.pageBg + ';' + cssVars(built.base) + '">\n' +
      (built.html || '<div class="pv-page"><p style="color:#5D7896">还没有内容，回到画布拖入模块。</p></div>') +
      tags + '\n</body>\n</html>';
  }

  function nodeSnippet(state, node) {
    const def = UI.get(node.type);
    if (!def) return '';
    const st = styleOf(state, node);
    const html = def.render(node.params || {}, st, '', node.id);
    return html || '（该模块只输出样式令牌，不产生 HTML）';
  }

  /* 图板专用：带积木块标记的片段 + 用容器查询替代媒体查询（适配画纸宽度切换） */
  function boardDoc(state) {
    const built = build(state, { blocks: true });
    const css = cssFor(state,true)
      .replace('body{', '.pv-root{')
      .replace('@media (max-width:760px){', '@container (max-width:760px){');
    return {
      css: css + '.pv-root{position:relative;width:100%;container-type:inline-size}',
      html: '<div class="pv-root" style="background:' + built.pageBg + ';' + cssVars(built.base) + '">' +
        built.html + '</div>',
      theme: built.theme
    };
  }

  /* 某个模块最终解析出的样式：把从页面到自身的祖先链一起算进来
     （供副界面的「样式解析」节点使用） */
  function styleOf(state, node) {
    const built = build(state);
    const idx = indexGraph(state);
    const chain = [];
    let cur = node;
    let guard = 0;
    while (cur && guard++ < 200) {
      chain.unshift(cur);
      cur = idx.byId.get(idx.parentOf.get(cur.id));
    }
    let st = built.base;
    chain.forEach(n => { if (n) st = resolveStyle(n, st, idx); });
    return st;
  }

  root.Render = {
    THEMES: THEMES,
    themeOf: themeOf,
    build: build,
    pageHtml: pageHtml,
    boardDoc: boardDoc,
    baseCss: BASE_CSS,
    cssFor,
    nodeSnippet: nodeSnippet,
    styleOf: styleOf,
    cssVars: cssVars
  };
})(typeof window !== 'undefined' ? window : globalThis);
