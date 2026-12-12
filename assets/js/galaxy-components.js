(function (root) {
  'use strict';
  const {revision,license,groups,items} = root.GalaxyCatalog;
  const UI = root.UI;
  const heights = {Cards:285, Forms:350, Patterns:165, Notifications:145};
  const category = {Buttons:'basic',Cards:'group',Inputs:'form',Checkboxes:'form',
    'Radio-buttons':'form','Toggle-switches':'form',Forms:'form',loaders:'motion',
    Patterns:'style',Tooltips:'basic',Notifications:'group'};
  const icon = {Buttons:'button', Cards:'card', Inputs:'input', Checkboxes:'form',
    'Radio-buttons':'form','Toggle-switches':'switch',Forms:'form',loaders:'density',
    Patterns:'color',Tooltips:'quote',Notifications:'badge'};
  const labelHints = [
    ['download','下载'],['upload','上传'],['search','搜索'],['submit','提交'],['login','登录'],
    ['delete','删除'],['like','点赞'],['heart','爱心'],['share','分享'],['gradient','渐变'],
    ['toggle','切换'],['neon','霓虹'],['glass','玻璃'],['circle','圆形'],['wave','波浪'],
    ['spin','旋转'],['slide','滑动'],['glow','发光'],['3d','立体'],['dark','深色'],['minimal','极简']
  ];
  const prefix = 'https://github.com/uiverse-io/galaxy/blob/' + revision + '/';
  root.OpenSourceAssets.notices += '\n/*! Uiverse Galaxy\n' + license + '\n*/';
  for (const [id,group,file,author,slug,tags,html,css] of items) {
    const functionName = groups[group];
    const hint = labelHints.find(([key]) => tags.toLowerCase().includes(key));
    const label = (hint ? hint[1] : '') + functionName + ' · ' + slug;
    const height = heights[group] || 112;
    const instancePrefix = instance => id + '-' + String(instance || 'sample').replace(/[^\w-]/g,'') + '-';
    const cssFor = instance => '/* Uiverse.io by '+author+' · MIT */\n@scope ([data-gx-key="'+instancePrefix(instance)+'"]) { ' +
      ':scope{display:grid;place-items:center;color:#202c40;font:16px/1.4 system-ui,sans-serif;background:#f3f5f9} ' +
      css.replaceAll('__GXI__',instancePrefix(instance)) +
      '\n@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}} }';
    const def = UI.registerDesign(id,label,category[group],icon[group],functionName + ' · ' + author + ' · ' + tags,
      {height}, [{k:'height',label:'展示高度（像素）',type:'range',min:64,max:640,step:1}],
      (p,theme,children,instance) => {
        const instanceKey = instancePrefix(instance);
        const size = Math.min(640, Math.max(64, Number(p.height) || height));
        return '<div class="gx-surface" data-galaxy="' + id + '" data-gx-key="'+instanceKey+'" style="position:relative;isolation:isolate;contain:layout paint;width:100%;height:' +
          size + 'px;overflow:auto"><style>' + cssFor(instance) + '</style>' +
          html.replaceAll('__GXI__',instanceKey) + '</div>';
      });
    def.openSource = {name:'Uiverse · '+author,group:functionName,url:prefix+encodeURIComponent(group)+'/'+encodeURIComponent(file)+'.html',license:prefix+'LICENSE'};
    def.catalog = {group:functionName,slug,author,tags,cssFor};
  }
})(window);
