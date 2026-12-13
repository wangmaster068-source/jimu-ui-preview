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
      makeNode('n_page', 'page', 40, 320, { bg: 'white', maxWidth: '1280', pad: 32, density: 24 }),
      makeNode('n_radius', 'styleRadius', 40, 520, { radius: 18 }),

      makeNode('n_nav', 'navbar', 316, 20, {
        brand: '积木 UI', links: '产品, 搭建步骤', cta: '体验交互', sticky: true
      }),
      makeNode('n_hero', 'hero', 316, 205, {
        blockArt: true, eyebrow: '积木 UI · 模块化设计',
        title: '像搭积木一样，设计你的网页',
        sub: '拖入组件，调整布局，实时预览。把你的设计导出为可以直接使用的网页。',
        primary: '查看步骤', secondary: '展开或收起示例', align: 'left', tone: 'tint'
      }),
      makeNode('n_section', 'section', 316, 440, {
        title: '从第一个模块开始',
        sub: '用熟悉的拖放操作，搭建自己的页面。',
        layout: 'col', bg: 'none', pad: 8, gap: 18
      }),
      makeNode('n_footer', 'footer', 316, 840, {
        brand: '积木 UI', text: '模块化界面构建台',
        links: '返回顶部', copy: '© 2026 积木 UI · 让界面像积木一样可复用'
      }),

      makeNode('n_grid', 'grid', 590, 470, { cols: 3, gap: 16, equal: true }),

      makeNode('n_card1', 'card', 860, 300, {
        tag: '01', title: '拖放组件',
        desc: '选中组件就能编辑文案、尺寸和间距。', pad: 20, hover: true
      }),
      makeNode('n_card2', 'card', 860, 480, {
        tag: '02', title: '连接层级',
        desc: '在构图中连接模块，图板会同步更新页面结构。', pad: 20, hover: true
      }),
      makeNode('n_card3', 'card', 860, 660, {
        tag: '03', title: '统一样式',
        desc: '连接样式令牌，为整组组件设置颜色、圆角和间距。', pad: 20, hover: true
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
      meta: { title: '产品落地页示例' },
      theme: { preset: 'lilac', radius: 14 },
      view: { x: 20, y: 10, k: 0.62, fitted: true },
      nodes: nodes,
      edges: edges,
      bindings: [
        {id:'act_steps', source:'n_hero', event:'primary', action:'scroll', target:'n_section'},
        {id:'act_gallery', source:'n_hero', event:'secondary', action:'toggle', target:'n_grid'},
        {id:'act_top', source:'n_nav', event:'item:1', action:'scroll', target:'n_hero'},
        {id:'act_guide', source:'n_nav', event:'item:2', action:'scroll', target:'n_section'},
        {id:'act_try', source:'n_nav', event:'cta', action:'notice', value:'点击成功！在构图终端里可以修改这条提示。'},
        {id:'act_return', source:'n_footer', event:'item:1', action:'scroll', target:'n_nav'}
      ]
    };
  }

  root.Samples = { build: build };
})(typeof window !== 'undefined' ? window : globalThis);
