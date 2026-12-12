(function (root) {
  'use strict';
  const UI = root.UI;
  const assets = root.OpenSourceAssets;
  const text = UI.esc;
  const projects = {
    bootstrap: ['Bootstrap', 'https://getbootstrap.com/docs/5.3/components/', 'https://github.com/twbs/bootstrap/blob/v5.3.3/LICENSE'],
    heroicons: ['Heroicons', 'https://heroicons.com/', 'https://github.com/tailwindlabs/heroicons/blob/616b7a4dbbf3d011760af8066262cd5c6b3868f3/LICENSE'],
    fluent: ['Fluent Emoji', 'https://github.com/microsoft/fluentui-emoji', 'https://github.com/microsoft/fluentui-emoji/blob/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc/LICENSE'],
    colors: ['Radix Colors', 'https://www.radix-ui.com/colors', 'https://cdn.jsdelivr.net/npm/@radix-ui/colors@3.0.0/LICENSE']
  };

  function register(type, label, category, icon, project, group, description, defaultText, optionLabel, options, render) {
    const field = { k: 'variant', label: optionLabel, type: 'select', options };
    const def = UI.registerDesign(type, label, category, icon, description,
      { text: defaultText, variant: options[0][0] },
      [{ k:'text', label:'文案', type:'text' }, field],
      p => {
        const choice = options.find(pair => pair[0] === p.variant) || options[0];
        return render(text(p.text), choice[0]);
      });
    const [name, url, license] = projects[project];
    def.openSource = { name, url, license, group };
    def.sampleVariant = { field:field.k, label:field.label, options };
  }

  register('bsAlert', '状态提示条', 'group', 'badge', 'bootstrap', '界面组件',
    '使用 Bootstrap Alert 的底色、边框与状态样式。', '你的更改已保存。', '状态',
    [['success','成功'],['primary','提示'],['warning','注意']],
    (label, variant) => '<div class="jimu-alert jimu-alert-' + variant + '" role="status">' + label + '</div>');

  register('bsSpinner', '加载指示器', 'motion', 'density', 'bootstrap', '动效',
    '使用 Bootstrap 的旋转圆环与脉冲加载动画。', '正在同步…', '动效',
    [['border','旋转圆环'],['grow','脉冲圆点']],
    (label, variant) => '<div class="jx-wait" role="status"><span aria-hidden="true" style="color:var(--accent)" class="jimu-spinner-' + variant + '"></span>' + label + '</div>');

  register('heroFeature', '图标功能卡', 'group', 'card', 'heroicons', '图标',
    '用 Heroicons 轮廓图标标记功能。', '快速启动', '图标',
    [['bolt','闪电'],['sparkles','星光'],['shield-check','防护']],
    (label, variant) => '<div class="jx-box jx-profile"><span class="os-icon" aria-hidden="true">' +
      assets.icons[variant] + '</span><strong>' + label + '</strong></div>');

  register('fluentMessage', '表情消息卡', 'group', 'quote', 'fluent', 'Emoji',
    '使用 Fluent Emoji 的彩色矢量图稿。', '准备出发！', '表情',
    [['rocket','火箭'],['light_bulb','灯泡'],['party_popper','礼花']],
    (label, variant) => '<aside class="jx-box jx-note"><span class="os-emoji" aria-hidden="true">' +
      assets.emoji[variant] + '</span><strong>' + label + '</strong></aside>');

  register('radixPalette', '界面色阶卡', 'group', 'color', 'colors', '字体与配色',
    '展示 Radix Colors 的十二阶浅色 sRGB 色值。', '品牌色阶', '色系',
    [['blue','蓝色'],['jade','翡翠'],['violet','紫罗兰']],
    (label, variant) => '<section class="jx-box"><strong>' + label + '</strong><div class="os-scale">' +
      assets.scales[variant].map((hex,i) => '<span style="background:' + hex + '" title="' +
        (i+1) + ' · ' + hex + '"></span>').join('') +
      '</div><small>1 — 12 · ' + variant + ' · ' + assets.scales[variant][8] + '</small></section>');

  assets.css += '\n.os-icon svg{width:24px;height:24px}.os-emoji svg{width:44px;height:44px}.os-scale{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));margin:12px 0 6px;border-radius:5px;overflow:hidden}.os-scale span{height:26px}.jx-note:has(.os-emoji){align-items:center}';
})(window);
