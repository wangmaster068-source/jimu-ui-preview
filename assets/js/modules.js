/* ============================================================
   积木 UI · 模块注册表
   每个模块 = 一个可拼接的"积木"：
   type / 分类 / 端口 / 参数字段 / 参数默认值 / 渲染函数
   渲染函数只负责输出 HTML 片段，不接触构建台的 DOM。
   ============================================================ */
(function (root) {
  'use strict';

  /* ---------------------------------------------- 小工具 */
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  const nl = (s) => esc(s).replace(/\n/g, '<br>');
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const list = (s) => String(s || '').split(/[,，\n]/).map(t => t.trim()).filter(Boolean);

  /* ---------------------------------------------- 图标 */
  const ICONS = {
    page: '<rect x="4" y="3" width="12" height="14" rx="2"/><path d="M7 7h6M7 10h6M7 13h3"/>',
    section: '<rect x="3" y="4" width="14" height="5" rx="1.5"/><rect x="3" y="11" width="14" height="5" rx="1.5"/>',
    grid: '<rect x="3.5" y="3.5" width="5.5" height="5.5" rx="1"/><rect x="11" y="3.5" width="5.5" height="5.5" rx="1"/><rect x="3.5" y="11" width="5.5" height="5.5" rx="1"/><rect x="11" y="11" width="5.5" height="5.5" rx="1"/>',
    spacer: '<path d="M10 3v14M7 6l3-3 3 3M7 14l3 3 3-3"/>',
    heading: '<path d="M4 4.5h9M4 9h12M4 13.5h7"/>',
    text: '<path d="M4 6h12M4 10h12M4 14h7"/>',
    button: '<rect x="3" y="7" width="14" height="6" rx="3"/><path d="M8 10h4"/>',
    image: '<rect x="3" y="4" width="14" height="12" rx="2"/><circle cx="7.5" cy="8" r="1.2"/><path d="M3.5 14l4-4 3 3 2.5-2.5 3.5 3.5"/>',
    badge: '<rect x="3" y="7.5" width="14" height="5" rx="2.5"/><path d="M7 10h6"/>',
    divider: '<path d="M3 10h14"/><path d="M3 6h14" opacity=".35"/><path d="M3 14h14" opacity=".35"/>',
    quote: '<path d="M7 7H4v4h3l-1.5 3M14 7h-3v4h3l-1.5 3"/>',
    form: '<rect x="3" y="3.5" width="14" height="13" rx="2"/><path d="M6 7.5h8M6 11h8M6 14h4"/>',
    input: '<rect x="3" y="7" width="14" height="6" rx="2"/><path d="M6.5 8.5v3"/>',
    select: '<rect x="3" y="7" width="14" height="6" rx="2"/><path d="M11.5 9.5l1.5 1.5 1.5-1.5"/>',
    switch: '<rect x="3" y="7" width="14" height="6" rx="3"/><circle cx="13" cy="10" r="1.8"/>',
    card: '<rect x="3" y="4" width="14" height="12" rx="2"/><path d="M3 8h14"/>',
    list: '<path d="M7 6h9M7 10h9M7 14h9"/><circle cx="4.5" cy="6" r=".8"/><circle cx="4.5" cy="10" r=".8"/><circle cx="4.5" cy="14" r=".8"/>',
    stat: '<path d="M4 15V9M9 15V5M14 15v-4"/>',
    hero: '<rect x="3" y="4" width="14" height="12" rx="2"/><path d="M6 7.5h8M6 10.5h5"/><path d="M6 13.5h2.5"/>',
    navbar: '<rect x="3" y="5" width="14" height="10" rx="2"/><path d="M3 8.5h14"/><path d="M5.5 6.7h2M12 6.7h3"/>',
    footer: '<path d="M3 6h14"/><path d="M3 12h6M3 15h4M14 12h3"/>',
    color: '<path d="M10 3s5 5.2 5 8a5 5 0 0 1-10 0c0-2.8 5-8 5-8z"/>',
    radius: '<rect x="4" y="4" width="12" height="12" rx="5"/>',
    density: '<path d="M4 6h12M4 14h12M10 8.5v3"/>'
  };
  function icon(name, size) {
    const s = size || 16;
    return '<svg viewBox="0 0 20 20" width="' + s + '" height="' + s + '" fill="none" ' +
      'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      (ICONS[name] || ICONS.card) + '</svg>';
  }

  /* ---------------------------------------------- 端口模板 */
  const MOUNT_IN = { id: 'in', kind: 'mount', label: '挂载' };
  const STYLE_IN = { id: 'style', kind: 'style', label: '样式' };
  const MOUNT_OUT = { id: 'out', kind: 'mount', label: '子模块' };
  const STYLE_OUT = { id: 'out', kind: 'style', label: '样式' };

  const IN = () => [{ ...MOUNT_IN }, { ...STYLE_IN }];
  const BOTH = () => [{ ...MOUNT_IN }, { ...STYLE_IN }];

  /* ---------------------------------------------- 分类 */
  const CATS = [
    { id: 'layout', name: '布局骨架', color: 'var(--cat-layout)' },
    { id: 'basic', name: '基础元素', color: 'var(--cat-basic)' },
    { id: 'form', name: '表单交互', color: 'var(--cat-form)' },
    { id: 'group', name: '组合区块', color: 'var(--cat-group)' },
    { id: 'motion', name: '动效设计', color: '#7960ad' },
    { id: 'style', name: '样式令牌', color: 'var(--cat-style)' }
  ];

  const MODULES = {};
  const LIST = [];

  function add(m) {
    m.ports = m.ports || {};
    m.ports.in = m.ports.in || [];
    m.ports.out = m.ports.out || [];
    m.fields = m.fields || [];
    m.defaults = m.defaults || {};
    m.chips = m.chips || function () { return []; };
    m.render = m.render || function () { return ''; };
    MODULES[m.type] = m;
    LIST.push(m);
    return m;
  }

  /* ============================================================
     布局骨架
     ============================================================ */
  add({
    type: 'page', label: '页面', cat: 'layout', icon: 'page', role: 'root',
    desc: '整页根容器。连到它的模块会按连接顺序自上而下排布。',
    ports: { in: [{ ...STYLE_IN }], out: [{ ...MOUNT_OUT, label: '页面内容' }] },
    fields: [
      { k: 'bg', label: '页面底色', type: 'select', options: [['tint', '浅蓝底'], ['white', '纯白'], ['soft', '雾蓝渐变']] },
      { k: 'maxWidth', label: '内容宽度', type: 'select', options: [['1080', '标准 1080'], ['880', '窄版 880'], ['1280', '宽版 1280']] },
      { k: 'pad', label: '上下留白', type: 'range', min: 0, max: 96, step: 8 },
      { k: 'density', label: '模块间距', type: 'range', min: 8, max: 56, step: 4 }
    ],
    defaults: { bg: 'tint', maxWidth: '1080', pad: 40, density: 28 },
    chips: p => [p.bg === 'white' ? '纯白' : p.bg === 'soft' ? '雾蓝渐变' : '浅蓝底', p.maxWidth + 'px'],
    render: (p, ctx, children) =>
      '<div class="pv-page" style="--page-max:' + num(p.maxWidth, 1080) + 'px;--page-pad:' +
      num(p.pad, 40) + 'px;--page-gap:' + num(p.density, 28) + 'px">' + children + '</div>'
  });

  add({
    type: 'section', label: '区块', cat: 'layout', icon: 'section',
    desc: '内容分组容器。可设标题、卡片底、横/纵向排布。',
    ports: { in: BOTH(), out: [{ ...MOUNT_OUT, label: '区块内容' }] },
    fields: [
      { k: 'title', label: '区块标题', type: 'text', placeholder: '可留空' },
      { k: 'sub', label: '副标题', type: 'text' },
      { k: 'layout', label: '排列方向', type: 'select', options: [['col', '纵向'], ['row', '横向']] },
      { k: 'bg', label: '底色', type: 'select', options: [['none', '透明'], ['card', '白卡片'], ['tint', '浅蓝块']] },
      { k: 'pad', label: '内边距', type: 'range', min: 0, max: 48, step: 4 },
      { k: 'gap', label: '模块间距', type: 'range', min: 0, max: 40, step: 4 }
    ],
    defaults: { title: '', sub: '', layout: 'col', bg: 'none', pad: 0, gap: 16 },
    chips: p => [p.layout === 'row' ? '横向' : '纵向', p.bg === 'card' ? '白卡片' : p.bg === 'tint' ? '浅蓝块' : '透明'],
    render: (p, ctx, children) => {
      const head = p.title || p.sub
        ? '<div class="pv-sec-head">' +
          (p.title ? '<h2 class="pv-sec-title">' + esc(p.title) + '</h2>' : '') +
          (p.sub ? '<p class="pv-sec-sub">' + esc(p.sub) + '</p>' : '') + '</div>'
        : '';
      const cls = p.bg === 'card' ? 'pv-panel' : p.bg === 'tint' ? 'pv-tint' : 'pv-plain';
      return '<section class="pv-section ' + cls + '"><div class="pv-sec-inner">' + head +
        '<div class="pv-flow' + (p.layout === 'row' ? ' is-row' : '') + '" style="--gap:' +
        num(p.gap, 16) + 'px;--pad:' + num(p.pad, 0) + 'px">' + children + '</div></div></section>';
    }
  });

  add({
    type: 'grid', label: '栅格', cat: 'layout', icon: 'grid',
    desc: '等分多列排布，窄屏自动折行。适合卡片墙、功能矩阵。',
    ports: { in: BOTH(), out: [{ ...MOUNT_OUT, label: '栅格单元' }] },
    fields: [
      { k: 'cols', label: '列数', type: 'range', min: 1, max: 4, step: 1 },
      { k: 'gap', label: '间距', type: 'range', min: 8, max: 32, step: 4 },
      { k: 'equal', label: '等高单元格', type: 'toggle' }
    ],
    defaults: { cols: 3, gap: 16, equal: true },
    chips: p => [p.cols + ' 列', p.gap + 'px 间距'],
    render: (p, ctx, children) => '<div class="pv-grid' + (p.equal ? ' is-equal' : '') + '" style="--cols:' +
      num(p.cols, 3) + ';--gap:' + num(p.gap, 16) + 'px">' + children + '</div>'
  });

  add({
    type: 'spacer', label: '间距', cat: 'layout', icon: 'spacer',
    desc: '纯留白占位，用于手动调节节奏。',
    ports: { in: [{ ...STYLE_IN }], out: [] },
    fields: [{ k: 'height', label: '高度 (px)', type: 'range', min: 4, max: 120, step: 4 }],
    defaults: { height: 24 },
    chips: p => [p.height + 'px'],
    render: p => '<div style="height:' + num(p.height, 24) + 'px"></div>'
  });

  /* ============================================================
     基础元素
     ============================================================ */
  add({
    type: 'heading', label: '标题', cat: 'basic', icon: 'heading',
    desc: '一到四级标题，字重与字号随层级变化。',
    ports: { in: IN(), out: [] },
    fields: [
      { k: 'text', label: '标题文字', type: 'text' },
      { k: 'level', label: '层级', type: 'select', options: [['h1', 'H1 主标题'], ['h2', 'H2 区块标题'], ['h3', 'H3 小标题'], ['h4', 'H4 标签标题']] },
      { k: 'align', label: '对齐', type: 'select', options: [['left', '左对齐'], ['center', '居中'], ['right', '右对齐']] }
    ],
    defaults: { text: '一个清晰的标题', level: 'h2', align: 'left' },
    chips: p => [p.level.toUpperCase(), p.align === 'center' ? '居中' : p.align === 'right' ? '右对齐' : '左对齐'],
    render: p => {
      const tag = ['h1', 'h2', 'h3', 'h4'].indexOf(p.level) >= 0 ? p.level : 'h2';
      return '<' + tag + ' class="pv-h pv-' + tag + '" style="text-align:' + esc(p.align) + '">' +
        esc(p.text) + '</' + tag + '>';
    }
  });

  add({
    type: 'text', label: '文本', cat: 'basic', icon: 'text',
    desc: '正文段落。支持换行，字号与颜色可调。',
    ports: { in: IN(), out: [] },
    fields: [
      { k: 'content', label: '内容', type: 'textarea' },
      { k: 'size', label: '字号 (px)', type: 'range', min: 11, max: 20, step: 1 },
      { k: 'tone', label: '颜色', type: 'select', options: [['ink', '正文墨色'], ['muted', '次要灰蓝'], ['accent', '强调蓝']] },
      { k: 'align', label: '对齐', type: 'select', options: [['left', '左对齐'], ['center', '居中'], ['right', '右对齐']] }
    ],
    defaults: { content: '在这里写正文。\n换行会被保留，方便排说明文字。', size: 14, tone: 'muted', align: 'left' },
    chips: p => [p.size + 'px', p.tone === 'muted' ? '次要色' : p.tone === 'accent' ? '强调色' : '正文色'],
    render: p => '<p class="pv-text tone-' + esc(p.tone) + '" style="font-size:' + num(p.size, 14) +
      'px;text-align:' + esc(p.align) + '">' + nl(p.content) + '</p>'
  });

  add({
    type: 'button', label: '按钮', cat: 'basic', icon: 'button',
    desc: '主行动点。四种变体、三种尺寸、可撑满宽度。',
    ports: { in: IN(), out: [] },
    fields: [
      { k: 'text', label: '按钮文案', type: 'text' },
      { k: 'variant', label: '变体', type: 'select', options: [['primary', '主按钮'], ['ghost', '描边'], ['quiet', '文字'], ['danger', '危险']] },
      { k: 'size', label: '尺寸', type: 'select', options: [['sm', '小'], ['md', '中'], ['lg', '大']] },
      { k: 'full', label: '撑满宽度', type: 'toggle' }
    ],
    defaults: { text: '继续', variant: 'primary', size: 'md', full: false },
    chips: p => [p.variant === 'primary' ? '主按钮' : p.variant === 'ghost' ? '描边' : p.variant === 'danger' ? '危险' : '文字', p.size.toUpperCase()],
    render: p => '<div class="pv-btn-wrap' + (p.full ? ' is-full' : '') + '"><a class="pv-btn pv-btn-' +
      esc(p.variant) + ' pv-btn-' + esc(p.size) + '">' + esc(p.text) + '</a></div>'
  });

  add({
    type: 'image', label: '图片', cat: 'basic', icon: 'image',
    desc: '占位图框，定好比例与圆角，接真实素材时直接替换。',
    ports: { in: IN(), out: [] },
    fields: [
      { k: 'label', label: '图内标注', type: 'text' },
      { k: 'ratio', label: '比例', type: 'select', options: [['16-9', '16 : 9'], ['4-3', '4 : 3'], ['1-1', '1 : 1'], ['3-4', '3 : 4'], ['21-9', '21 : 9']] },
      { k: 'tone', label: '占位风格', type: 'select', options: [['soft', '浅蓝渐变'], ['line', '线框'], ['solid', '浅灰实底']] },
      { k: 'caption', label: '图注', type: 'text' }
    ],
    defaults: { label: '封面图', ratio: '16-9', tone: 'soft', caption: '' },
    chips: p => [p.ratio.replace('-', ':'), p.tone === 'line' ? '线框' : p.tone === 'solid' ? '实底' : '渐变'],
    render: p => '<figure class="pv-figure"><div class="pv-media ratio-' + esc(p.ratio) + ' tone-' +
      esc(p.tone) + '">' + (p.label ? '<span>' + esc(p.label) + '</span>' : '') + '</div>' +
      (p.caption ? '<figcaption class="pv-cap">' + esc(p.caption) + '</figcaption>' : '') + '</figure>'
  });

  add({
    type: 'badge', label: '标签', cat: 'basic', icon: 'badge',
    desc: '状态/分类小标签，五种色调。',
    ports: { in: IN(), out: [] },
    fields: [
      { k: 'text', label: '文字', type: 'text' },
      { k: 'tone', label: '色调', type: 'select', options: [['blue', '蓝'], ['green', '绿'], ['amber', '琥珀'], ['gray', '灰'], ['red', '红']] }
    ],
    defaults: { text: '新功能', tone: 'blue' },
    chips: p => [p.tone],
    render: p => '<span class="pv-badge tone-' + esc(p.tone) + '">' + esc(p.text) + '</span>'
  });

  add({
    type: 'divider', label: '分割线', cat: 'basic', icon: 'divider',
    desc: '分隔内容段落，实线/虚线/点线可选。',
    ports: { in: IN(), out: [] },
    fields: [
      { k: 'style', label: '线型', type: 'select', options: [['solid', '实线'], ['dashed', '虚线'], ['dotted', '点线']] },
      { k: 'space', label: '上下间距', type: 'range', min: 0, max: 40, step: 4 }
    ],
    defaults: { style: 'solid', space: 12 },
    chips: p => [p.style === 'solid' ? '实线' : p.style === 'dashed' ? '虚线' : '点线'],
    render: p => '<hr class="pv-divider is-' + esc(p.style) + '" style="margin:' + num(p.space, 12) + 'px 0">'
  });

  add({
    type: 'quote', label: '引用', cat: 'basic', icon: 'quote',
    desc: '强调一段话，左侧色条 + 弱化来源。',
    ports: { in: IN(), out: [] },
    fields: [
      { k: 'text', label: '引用内容', type: 'textarea' },
      { k: 'source', label: '来源', type: 'text' }
    ],
    defaults: { text: '把设计拆成可复用的积木，成本就降下来了。', source: '产品说明' },
    chips: p => [p.source || '无来源'],
    render: p => '<blockquote class="pv-quote"><p>' + nl(p.text) + '</p>' +
      (p.source ? '<cite>— ' + esc(p.source) + '</cite>' : '') + '</blockquote>'
  });

  /* ============================================================
     表单交互
     ============================================================ */
  add({
    type: 'form', label: '表单', cat: 'form', icon: 'form',
    desc: '字段容器。把输入框拖进来即可成组提交。',
    ports: { in: BOTH(), out: [{ ...MOUNT_OUT, label: '表单项' }] },
    fields: [
      { k: 'title', label: '表单标题', type: 'text' },
      { k: 'desc', label: '说明', type: 'text' },
      { k: 'submit', label: '提交按钮文案', type: 'text' },
      { k: 'layout', label: '字段排布', type: 'select', options: [['col', '纵向'], ['row', '横向']] },
      { k: 'note', label: '底部备注', type: 'text' }
    ],
    defaults: { title: '留下联系方式', desc: '我们会在一个工作日内回复。', submit: '提交', layout: 'col', note: '' },
    chips: p => [p.layout === 'row' ? '横向字段' : '纵向字段', p.submit],
    render: (p, ctx, children) => '<form class="pv-form"><h3 class="pv-form-title">' +
      esc(p.title) + '</h3>' +
      (p.desc ? '<p class="pv-form-desc">' + esc(p.desc) + '</p>' : '') +
      '<div class="pv-form-fields' + (p.layout === 'row' ? ' is-row' : '') + '">' + children + '</div>' +
      '<div class="pv-form-foot"><button class="pv-btn pv-btn-primary" type="submit">' + esc(p.submit) +
      '</button>' + (p.note ? '<span class="pv-form-note">' + esc(p.note) + '</span>' : '') + '</div></form>'
  });

  add({
    type: 'input', label: '输入框', cat: 'form', icon: 'input',
    desc: '单行输入，可设类型、占位符与必填。',
    ports: { in: IN(), out: [] },
    fields: [
      { k: 'label', label: '字段名', type: 'text' },
      { k: 'fieldName', label: '提交字段名', type: 'text', placeholder: '留空沿用文案' },
      { k: 'placeholder', label: '占位提示', type: 'text' },
      { k: 'type', label: '输入类型', type: 'select', options: [['text', '文本'], ['email', '邮箱'], ['password', '密码'], ['tel', '电话'], ['number', '数字']] },
      { k: 'required', label: '必填', type: 'toggle' },
      { k: 'hint', label: '辅助说明', type: 'text' }
    ],
    defaults: { label: '姓名', placeholder: '请输入', type: 'text', required: true, hint: '' },
    chips: p => [p.type, p.required ? '必填' : '选填'],
    render: p => '<label class="pv-field"><span class="pv-label">' + esc(p.label) +
      (p.required ? '<i class="pv-req">*</i>' : '') + '</span><input class="pv-input" type="' +
      esc(p.type) + '" name="' + esc(p.fieldName || p.label) + '" placeholder="' + esc(p.placeholder) + '"' +
      (p.required ? ' required' : '') + '>' +
      (p.hint ? '<span class="pv-hint">' + esc(p.hint) + '</span>' : '') + '</label>'
  });

  add({
    type: 'select', label: '下拉选择', cat: 'form', icon: 'select',
    desc: '选项用逗号分隔，第一项作为占位。',
    ports: { in: IN(), out: [] },
    fields: [
      { k: 'label', label: '字段名', type: 'text' },
      { k: 'fieldName', label: '提交字段名', type: 'text', placeholder: '留空沿用文案' },
      { k: 'options', label: '选项', type: 'text', placeholder: '选项一, 选项二' },
      { k: 'hint', label: '辅助说明', type: 'text' }
    ],
    defaults: { label: '需求类型', options: '官网, 小程序, 后台系统', hint: '' },
    chips: p => [String(p.options || '').split(/[,，]/).length + ' 个选项'],
    render: p => '<label class="pv-field"><span class="pv-label">' + esc(p.label) +
      '</span><select class="pv-input pv-select" name="' + esc(p.fieldName || p.label) + '"><option value="">请选择</option>' +
      list(p.options).map(o => '<option>' + esc(o) + '</option>').join('') + '</select>' +
      (p.hint ? '<span class="pv-hint">' + esc(p.hint) + '</span>' : '') + '</label>'
  });

  add({
    type: 'switch', label: '开关', cat: 'form', icon: 'switch',
    desc: '二元选项，带说明文字。',
    ports: { in: IN(), out: [] },
    fields: [
      { k: 'label', label: '开关文案', type: 'text' },
      { k: 'fieldName', label: '提交字段名', type: 'text', placeholder: '留空沿用文案' },
      { k: 'desc', label: '说明', type: 'text' },
      { k: 'on', label: '默认开启', type: 'toggle' }
    ],
    defaults: { label: '接收产品更新', desc: '每月最多一封，随时可退订。', on: true },
    chips: p => [p.on ? '默认开' : '默认关'],
    render: p => '<label class="pv-switch-row"><span><span class="pv-label">' + esc(p.label) + '</span>' +
      (p.desc ? '<span class="pv-hint">' + esc(p.desc) + '</span>' : '') + '</span>' +
      '<input type="checkbox" class="pv-switch-control" role="switch" name="' + esc(p.fieldName || p.label) + '"' +
      (p.on ? ' checked' : '') + '><span class="pv-toggle" aria-hidden="true"></span></label>'
  });

  /* ============================================================
     组合区块
     ============================================================ */
  add({
    type: 'card', label: '卡片', cat: 'group', icon: 'card',
    desc: '带标题与描述的卡片。可继续往卡内挂按钮、标签。',
    ports: { in: BOTH(), out: [{ ...MOUNT_OUT, label: '卡内内容' }] },
    fields: [
      { k: 'tag', label: '角标', type: 'text', placeholder: '如 01 / 新' },
      { k: 'title', label: '卡片标题', type: 'text' },
      { k: 'desc', label: '描述', type: 'textarea' },
      { k: 'pad', label: '内边距', type: 'range', min: 12, max: 32, step: 2 },
      { k: 'hover', label: '悬停上浮', type: 'toggle' }
    ],
    defaults: { tag: '', title: '卡片标题', desc: '一句话说明这张卡片解决什么问题。', pad: 20, hover: true },
    chips: p => [p.tag ? '角标 ' + p.tag : '无角标', p.hover ? '悬停浮起' : '静态'],
    render: (p, ctx, children) => '<article class="pv-card' + (p.hover ? ' is-hover' : '') +
      '" style="--pad:' + num(p.pad, 20) + 'px">' +
      (p.tag ? '<div class="pv-glyph">' + esc(p.tag) + '</div>' : '') +
      '<h3 class="pv-card-title">' + esc(p.title) + '</h3>' +
      (p.desc ? '<p class="pv-card-desc">' + nl(p.desc) + '</p>' : '') +
      (children ? '<div class="pv-card-body">' + children + '</div>' : '') + '</article>'
  });

  add({
    type: 'list', label: '列表', cat: 'group', icon: 'list',
    desc: '一行一项，支持分割线、序号、勾选三种样式。',
    ports: { in: IN(), out: [] },
    fields: [
      { k: 'items', label: '条目（每行一项）', type: 'textarea' },
      { k: 'variant', label: '样式', type: 'select', options: [['divided', '分割线'], ['plain', '无装饰'], ['numbered', '序号'], ['check', '勾选']] },
      { k: 'size', label: '字号 (px)', type: 'range', min: 11, max: 18, step: 1 }
    ],
    defaults: { items: '模块化拼装，改一处不牵动全局\n统一设计令牌，品牌色一键替换\n导出干净 HTML，直接交付开发', variant: 'check', size: 13 },
    chips: p => [p.variant === 'check' ? '勾选' : p.variant === 'numbered' ? '序号' : p.variant === 'divided' ? '分割线' : '无装饰', list(p.items).length + ' 条'],
    render: p => '<ul class="pv-list is-' + esc(p.variant) + '" style="font-size:' + num(p.size, 13) + 'px">' +
      list(p.items).map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>'
  });

  add({
    type: 'stat', label: '数据卡', cat: 'group', icon: 'stat',
    desc: '一个关键数字 + 说明，适合首屏信任区。',
    ports: { in: IN(), out: [] },
    fields: [
      { k: 'value', label: '数值', type: 'text' },
      { k: 'label', label: '指标名', type: 'text' },
      { k: 'note', label: '补充说明', type: 'text' }
    ],
    defaults: { value: '72%', label: '交付周期缩短', note: '相比传统切图流程' },
    chips: p => [p.value, p.label],
    render: p => '<div class="pv-stat"><span class="pv-stat-value">' + esc(p.value) +
      '</span><span class="pv-stat-label">' + esc(p.label) + '</span>' +
      (p.note ? '<span class="pv-stat-note">' + esc(p.note) + '</span>' : '') + '</div>'
  });

  // 自带矢量插图，使用每个模块自己的渐变 ID，随设计稿导出。
  function blockArt(id) {
    const key = 'brick-' + String(id || 'sample').replace(/[^A-Za-z0-9_-]/g,'') + '-';
    const paint = name => 'url(#' + key + name + ')';
    const surfaces = {
      base:['#fff','#f5f2ff','#cec7ff','#a497ec','#f0edff'],
      violet:['#c9bcff','#9375ff','#7754ee','#4122b7','#a48afe'],
      mint:['#dbfff8','#86ede3','#41ceca','#159daa','#82ece6'],
      pearl:['#fff','#f0edff','#dad4fa','#a39ce0','#faf9ff'],
      iris:['#e6e2ff','#b9aeff','#9e8bf9','#6e55e9','#c3b7ff']
    };
    const gradient=(name,stops)=>'<linearGradient id="'+key+name+'" x2="0.7" y2="1">'+
      stops.map((c,i)=>'<stop offset="'+(i/(stops.length-1))+'" stop-color="'+c+'"/>').join('')+'</linearGradient>';
    const definitions=Object.entries(surfaces).map(([name,[top,front,side,dark,light]])=>
      gradient(name+'Top',[top,front]) + gradient(name+'L',[light,side]) + gradient(name+'R',[side,dark]) +
      gradient(name+'Stud',[light,side,dark])).join('');
    function stud(name,x,y) {
      return `<g transform="translate(${x} ${y})">
        <ellipse cy="2" rx="21" ry="11" fill="${paint('shade')}" opacity=".55"/>
        <path d="M-16-7a16 8.1 0 0 0 32 0v6a16 8.1 0 0 1-32 0z" fill="${paint(name+'Stud')}"/>
        <ellipse cy="-7" rx="16" ry="8.1" fill="${paint(name+'Top')}" stroke="#fff" stroke-opacity=".5"/>
      </g>`;
    }
    function brick(name,x,y,scale,h,studs) {
      const top='M-91-5-11-47Q0-53 11-47L91-5Q101 0 91 5L11 47Q0 53-11 47L-91 5Q-101 0-91-5Z';
      const face=side=>`<path transform="scale(${side==='L'?1:-1} 1)" fill="${paint(name+side)}"
        d="M-96 0Q-96 2-91 5L-11 47Q-5 50 .2 50v${h}q-5 0-11-3l-80-42q-5-3-5-9Z"/>`;
      return `<g transform="translate(${x} ${y}) scale(${scale})">
        <ellipse cy="${h+9}" rx="115" ry="56" fill="${paint('shade')}"/>
        ${face('L')}${face('R')}
        <path d="${top}" fill="${paint(name+'Top')}" stroke="white" stroke-opacity=".45" stroke-width="1.5"/>
        ${studs?stud(name,0,-21)+stud(name,42,0)+stud(name,-42,0)+stud(name,0,21):''}
      </g>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" class="pv-block-art" viewBox="0 0 520 412" aria-hidden="true">
      <defs>${definitions}<radialGradient id="${key}shade"><stop stop-color="#443495" stop-opacity=".38"/><stop offset="1" stop-color="#584ea5" stop-opacity="0"/></radialGradient></defs>
      <g fill="none" stroke="#afa6ef" stroke-width="1.25" stroke-dasharray="4 6">
        <path d="m22 215 229-121q9-5 18 0l229 121q8 5 0 10L269 346q-9 5-18 0L22 225q-8-5 0-10Z"/>
        <path d="M86 251V114l74-39M424 251V92l-46-25"/>
      </g>
      <ellipse cx="270" cy="300" rx="237" ry="112" fill="${paint('shade')}"/>
      ${brick('base',260,253,2.01,8,false)}
      <path d="m92 244 168 88 168-88-168-88Z" fill="none" stroke="#b9b2ed" stroke-dasharray="5 4"/>
      ${brick('iris',260,163,.93,44,true)}
      ${brick('mint',159,203,.9,48,true)}
      ${brick('iris',360,191,.92,60,true)}
      ${brick('pearl',260,249,.94,53,false)}
      <path d="m232 235 56 29m0-29-56 29" stroke="#765dee" stroke-width="11" stroke-linecap="round"/>
      <path d="M260 179v-45M172 168v-72M348 168v-72" stroke="#8a7ee7" fill="none" stroke-width="1.6" stroke-dasharray="3 5"/>
      ${brick('violet',260,79,1.04,66,true)}
      <g fill="#7056df"><path d="M114 66Q116 85 134 86Q116 88 114 106Q112 88 94 86Q112 85 114 66"/><path d="M409 274Q411 287 424 289Q411 291 409 304Q407 291 394 289Q407 287 409 274"/></g>
      <circle cx="395" cy="85" r="7" fill="#43c9c4"/><circle cx="94" cy="279" r="4" fill="#a99bff"/>
    </svg>`;
  }

  add({
    type: 'hero', label: '首屏', cat: 'group', icon: 'hero',
    desc: '标题 + 副文 + 双按钮的首屏组合块。',
    ports: { in: BOTH(), out: [] },
    fields: [
      { k: 'eyebrow', label: '眉标', type: 'text' },
      { k: 'blockArt', label: '积木插图', type: 'toggle' },
      { k: 'title', label: '主标题', type: 'text' },
      { k: 'sub', label: '副标题', type: 'textarea' },
      { k: 'primary', label: '主按钮', type: 'text' },
      { k: 'secondary', label: '次按钮', type: 'text' },
      { k: 'align', label: '对齐', type: 'select', options: [['left', '左对齐'], ['center', '居中']] },
      { k: 'tone', label: '背景', type: 'select', options: [['tint', '浅蓝'], ['white', '纯白'], ['deep', '深蓝']] }
    ],
    defaults: {
      eyebrow: '模块化 UI 平台', title: '像搭积木一样，拼出可交付的界面',
      sub: '把页面拆成可复用的模块，用连线定义层级与样式，改一处即可全站生效。',
      primary: '开始拼装', secondary: '查看示例', align: 'left', tone: 'tint'
    },
    chips: p => [p.align === 'center' ? '居中' : '左对齐', p.tone === 'deep' ? '深蓝底' : p.tone === 'white' ? '纯白' : '浅蓝'],
    render: (p, ctx, children, id) => '<section class="pv-hero tone-' + esc(p.tone) + ' is-' + esc(p.align) +
      (p.blockArt ? ' has-art"><div class="pv-hero-copy">' : '">') +
      (p.eyebrow ? '<span class="pv-eyebrow">' + esc(p.eyebrow) + '</span>' : '') +
      '<h1 class="pv-h1">' + esc(p.title) + '</h1>' +
      (p.sub ? '<p class="pv-lead">' + nl(p.sub) + '</p>' : '') +
      '<div class="pv-actions">' +
      (p.primary ? '<a class="pv-btn pv-btn-primary pv-btn-lg">' + esc(p.primary) + '</a>' : '') +
      (p.secondary ? '<a class="pv-btn pv-btn-ghost pv-btn-lg">' + esc(p.secondary) + '</a>' : '') +
      '</div>' + (p.blockArt ? '</div>' + blockArt(id) : '') + '</section>'
  });

  add({
    type: 'navbar', label: '导航栏', cat: 'group', icon: 'navbar',
    desc: '品牌名 + 菜单 + 行动按钮，可吸顶。',
    ports: { in: BOTH(), out: [] },
    fields: [
      { k: 'brand', label: '品牌名', type: 'text' },
      { k: 'links', label: '菜单（逗号分隔）', type: 'text' },
      { k: 'cta', label: '右侧按钮', type: 'text' },
      { k: 'sticky', label: '吸顶', type: 'toggle' }
    ],
    defaults: { brand: '积木 UI', links: '产品, 模块库, 定价, 文档', cta: '免费试用', sticky: true },
    chips: p => [list(p.links).length + ' 个菜单', p.sticky ? '吸顶' : '常规'],
    render: p => '<header class="pv-nav' + (p.sticky ? ' is-sticky' : '') + '">' +
      '<div class="pv-nav-brand"><span class="pv-brand-mark"></span>' + esc(p.brand) + '</div>' +
      '<nav class="pv-nav-links">' + list(p.links).map(l => '<a>' + esc(l) + '</a>').join('') + '</nav>' +
      (p.cta ? '<a class="pv-btn pv-btn-primary pv-btn-sm">' + esc(p.cta) + '</a>' : '') + '</header>'
  });

  add({
    type: 'footer', label: '页脚', cat: 'group', icon: 'footer',
    desc: '版权信息与次级链接，收口整页。',
    ports: { in: BOTH(), out: [] },
    fields: [
      { k: 'brand', label: '品牌名', type: 'text' },
      { k: 'text', label: '一句话', type: 'text' },
      { k: 'links', label: '链接（逗号分隔）', type: 'text' },
      { k: 'copy', label: '版权行', type: 'text' }
    ],
    defaults: { brand: '积木 UI', text: '模块化界面构建台', links: '隐私条款, 使用协议, 联系我们', copy: '© 2026 积木 UI' },
    chips: p => [list(p.links).length + ' 个链接'],
    render: p => '<footer class="pv-footer"><div class="pv-footer-main"><div class="pv-footer-brand">' +
      '<span class="pv-brand-mark"></span><b>' + esc(p.brand) + '</b><span>' + esc(p.text) + '</span></div>' +
      '<div class="pv-footer-links">' + list(p.links).map(l => '<a>' + esc(l) + '</a>').join('') + '</div></div>' +
      '<div class="pv-footer-copy">' + esc(p.copy) + '</div></footer>'
  });

  /* ============================================================
     样式令牌（只输出"样式"，不产生内容）
     ============================================================ */
  add({
    type: 'styleColor', label: '配色令牌', cat: 'style', icon: 'color', styleSource: true,
    desc: '输出强调色 / 表面色 / 文字色。连到任意模块的样式口，整枝生效。',
    ports: { in: [], out: [{ ...STYLE_OUT }] },
    fields: [
      { k: 'accent', label: '强调色', type: 'color' },
      { k: 'surface', label: '表面色', type: 'color' },
      { k: 'ink', label: '文字色', type: 'color' }
    ],
    defaults: { accent: '#2F7DF6', surface: '#FFFFFF', ink: '#0E2038' },
    chips: p => [p.accent],
    render: () => ''
  });

  add({
    type: 'styleRadius', label: '圆角令牌', cat: 'style', icon: 'radius', styleSource: true,
    desc: '统一圆角半径。连到模块或页面样式口，子级一起变。',
    ports: { in: [], out: [{ ...STYLE_OUT }] },
    fields: [{ k: 'radius', label: '圆角 (px)', type: 'range', min: 0, max: 28, step: 2 }],
    defaults: { radius: 14 },
    chips: p => [p.radius + 'px'],
    render: () => ''
  });

  add({
    type: 'styleDensity', label: '密度令牌', cat: 'style', icon: 'density', styleSource: true,
    desc: '统一基础间距，用于控制整体疏密节奏。',
    ports: { in: [], out: [{ ...STYLE_OUT }] },
    fields: [{ k: 'gap', label: '基础间距 (px)', type: 'range', min: 8, max: 36, step: 4 }],
    defaults: { gap: 20 },
    chips: p => [p.gap + 'px'],
    render: () => ''
  });

  /* 设计模块与动效使用相同的节点、端口与参数编辑器。 */
  const field = (k, label, type = 'text') => ({ k, label, type });
  const range = (k, label, min, max, step) => ({ k, label, type: 'range', min, max, step });
  const bounded = (value, min, max, fallback) => Math.min(max, Math.max(min, num(value, fallback)));
  function design(type, label, cat, iconName, desc, defaults, fields, render, container = false) {
    return add({ type, label, cat, icon: iconName, desc, defaults, fields, render,
      ports: { in: BOTH(), out: container ? [{ ...MOUNT_OUT }] : [] } });
  }

  design('disclosure', '折叠问答', 'group', 'select', '可用鼠标或键盘展开的问答条目。',
    { title: '如何保存我的设计？', answer: '编辑时自动保存，也可以导出工程 JSON 作为备份。', open: false },
    [field('title', '问题'), field('answer', '回答', 'textarea'), field('open', '默认展开', 'toggle')],
    p => '<details class="jx-box jx-faq"' + (p.open ? ' open' : '') + '><summary>' + esc(p.title) + '</summary><p>' + nl(p.answer) + '</p></details>');

  design('timeline', '时间线', 'group', 'list', '按顺序展示项目里程碑或操作步骤。',
    { title: '项目里程碑', items: '梳理需求\n制作原型\n交付设计' }, [field('title', '标题'), field('items', '步骤（每行一项）', 'textarea')],
    p => '<section class="jx-box"><strong>' + esc(p.title) + '</strong><ol class="jx-timeline">' +
      String(p.items || '').split(/\r?\n/).filter(s => s.trim()).map(s => '<li>' + esc(s) + '</li>').join('') + '</ol></section>');

  design('meterCard', '进度卡', 'group', 'stat', '带可读数值的任务进度条。',
    { title: '本周进度', value: 68 }, [field('title', '指标名称'), range('value', '完成百分比', 0, 100, 1)],
    p => {
      const v = bounded(p.value, 0, 100, 0);
      return '<div class="jx-box"><div class="jx-meter"><strong>' + esc(p.title) + '</strong><b>' + v + '%</b></div><progress aria-label="' + esc(p.title) + '" max="100" value="' + v + '"></progress></div>';
    });

  design('emojiNote', 'Emoji 提示卡', 'basic', 'quote', '用系统 Emoji 搭配标题与说明。',
    { emoji: '💡', title: '设计提示', text: '先确定信息层级，再调整颜色。' },
    [field('emoji', 'Emoji'), field('title', '标题'), field('text', '说明', 'textarea')],
    p => '<aside class="jx-box jx-note"><span aria-hidden="true">' + esc(p.emoji) + '</span><div><strong>' + esc(p.title) + '</strong><p>' + nl(p.text) + '</p></div></aside>');

  design('profileCard', '成员名片', 'group', 'card', '用文字头像展示成员和职责。',
    { avatar: '林', title: '林遥', role: '产品设计师' }, [field('avatar', '头像文字或 Emoji'), field('title', '姓名'), field('role', '职责')],
    p => '<article class="jx-box jx-profile"><span aria-hidden="true">' + esc(p.avatar) + '</span><div><strong>' + esc(p.title) + '</strong><p>' + esc(p.role) + '</p></div></article>');

  design('motionFrame', '动效容器', 'motion', 'section', '连接子模块，让整块内容淡入、滑入、缩放或在悬停时上浮。',
    { title: '动效示例', effect: 'rise', duration: 500 },
    [field('title', '空容器示例文字'), { k: 'effect', label: '效果', type: 'select', options: [['fade','淡入'],['rise','上滑进入'],['pop','缩放进入'],['lift','悬停上浮']] }, range('duration', '时长（毫秒）', 100, 1800, 50)],
    (p, st, kids) => {
      const effect = ['fade','rise','pop','lift'].includes(p.effect) ? p.effect : 'fade';
      return '<div class="jx-motion jx-' + effect + '" style="--jx-time:' + bounded(p.duration,100,1800,500) + 'ms">' +
        (kids || '<div class="jx-box">' + esc(p.title) + '</div>') + '</div>';
    }, true);

  design('loadingDots', '等待指示器', 'motion', 'spacer', '三点依次起伏，适合等待状态。',
    { text: '正在加载', duration: 900 }, [field('text', '状态文案'), range('duration', '周期（毫秒）', 500, 2000, 100)],
    p => '<div class="jx-wait" role="status" style="--jx-time:' + bounded(p.duration,500,2000,900) + 'ms"><span aria-hidden="true"><i></i><i></i><i></i></span>' + esc(p.text) + '</div>');

  design('skeleton', '骨架屏', 'motion', 'list', '用柔和的扫光展示内容加载占位。',
    { text: '内容加载中', lines: 3 }, [field('text', '读屏提示'), range('lines', '占位行数', 1, 6, 1)],
    p => '<div class="jx-box jx-skeleton" role="img" aria-label="' + esc(p.text) + '">' +
      '<i></i>'.repeat(Math.round(bounded(p.lines,1,6,3))) + '</div>');

  /* ---------------------------------------------- 导出 */
  root.UI = {
    registerDesign: design,
    MODULES: MODULES,
    LIST: LIST,
    CATS: CATS,
    icon: icon,
    esc: esc,
    nl: nl,
    list: list,
    get: (type) => MODULES[type] || null,
    byCat: (cat) => LIST.filter(m => m.cat === cat),
    catOf: (type) => {
      const m = MODULES[type];
      if (!m) return CATS[0];
      return CATS.filter(c => c.id === m.cat)[0] || CATS[0];
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
