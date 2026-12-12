/* ============================================================
   积木 UI · 示例工程
   一个完整落地页：页面 → 导航/首屏/区块/页脚
                        区块 → 栅格 → 三张卡片
   并挂上两个样式令牌，演示"样式也是连线"。
   ============================================================ */
(function (root) {
  'use strict';

  const UI = root.UI;

  function makeNode(id, type, x, y, params) {
    const def = UI.get(type);
    return {
      id: id,
      type: type,
      x: x,
      y: y,
      params: Object.assign({}, def ? def.defaults : {}, params || {})
    };
  }

  function edge(kind, fromNode, toNode, toPort) {
    return {
      id: 'e_' + fromNode + '_' + toNode + (toPort === 'style' ? '_s' : ''),
      kind: kind,
      from: { node: fromNode, port: 'out' },
      to: { node: toNode, port: toPort || 'in' }
    };
  }

  function build() {
    const nodes = [
      makeNode('n_page', 'page', 40, 320, { bg: 'tint', maxWidth: '1080', pad: 40, density: 28 }),
      makeNode('n_radius', 'styleRadius', 40, 520, { radius: 18 }),

      makeNode('n_nav', 'navbar', 316, 40, {
        brand: '积木 UI', links: '产品, 模块库, 定价, 文档', cta: '免费试用', sticky: true
      }),
      makeNode('n_hero', 'hero', 316, 170, {
        eyebrow: '模块化 UI 平台',
        title: '像搭积木一样，拼出可交付的界面',
        sub: '把页面拆成可复用的模块，用连线定义层级与样式。改一处令牌，整页同步。',
        primary: '开始拼装', secondary: '查看示例', align: 'left', tone: 'tint'
      }),
      makeNode('n_section', 'section', 316, 440, {
        title: '把界面拆成可复用的积木',
        sub: '三个模块，覆盖重复劳动最多的环节。',
        layout: 'col', bg: 'card', pad: 24, gap: 18
      }),
      makeNode('n_footer', 'footer', 316, 840, {
        brand: '积木 UI', text: '模块化界面构建台',
        links: '隐私条款, 使用协议, 联系我们', copy: '© 2026 积木 UI · 让界面像积木一样可复用'
      }),

      makeNode('n_grid', 'grid', 590, 470, { cols: 3, gap: 16, equal: true }),

      makeNode('n_card1', 'card', 860, 300, {
        tag: '01', title: '模块即组件',
        desc: '每个积木自带参数与端口，拖进画布就能用。', pad: 20, hover: true
      }),
      makeNode('n_card2', 'card', 860, 480, {
        tag: '02', title: '连线即结构',
        desc: '用贝塞尔连线表达层级与顺序，比拖拽排序更直观。', pad: 20, hover: true
      }),
      makeNode('n_card3', 'card', 860, 660, {
        tag: '03', title: '令牌即主题',
        desc: '配色、圆角、密度是独立模块，接上就整枝生效。', pad: 20, hover: true
      }),
      makeNode('n_badge', 'badge', 1120, 430, { text: '可复用', tone: 'green' })
    ];

    const edges = [
      edge('mount', 'n_page', 'n_nav', 'in'),
      edge('mount', 'n_page', 'n_hero', 'in'),
      edge('mount', 'n_page', 'n_section', 'in'),
      edge('mount', 'n_page', 'n_footer', 'in'),
      edge('style', 'n_radius', 'n_grid', 'style'),
      edge('mount', 'n_section', 'n_grid', 'in'),
      edge('mount', 'n_grid', 'n_card1', 'in'),
      edge('mount', 'n_grid', 'n_card2', 'in'),
      edge('mount', 'n_grid', 'n_card3', 'in'),
      edge('mount', 'n_card1', 'n_badge', 'in')
    ];

    return {
      version: 1,
      meta: { title: '积木 UI · 产品落地页示例' },
      theme: { preset: 'morning', radius: 14 },
      view: { x: 20, y: 10, k: 0.62 },
      nodes: nodes,
      edges: edges
    };
  }

  root.Samples = { build: build };
})(typeof window !== 'undefined' ? window : globalThis);
