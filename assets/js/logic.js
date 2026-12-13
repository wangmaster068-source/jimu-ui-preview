/* 积木 UI 功能连接。结构、样式和交互分别保存，事件不会改变页面树。 */
(function (root) {
  'use strict';
  const { UI } = root;
  const actions = {
    scroll:    { label:'滚动到模块', target:'node' },
    toggle:    { label:'切换显示', target:'node' },
    show:      { label:'显示模块', target:'node' },
    hide:      { label:'隐藏模块', target:'node' },
    text:      { label:'更新文字', target:'text', value:'新内容', example:'你好，{{value}}' },
    increment: { label:'调整数值', target:'text', value:'增减量', example:'1' },
    focus:     { label:'聚焦输入框', target:'field' },
    notice:    { label:'显示提示', value:'提示文字', example:'操作完成' },
    navigate:  { label:'打开链接', value:'链接地址', example:'https://example.com 或 ./about.html' },
    copy:      { label:'复制内容', value:'复制文字', example:'{{value}}' },
    submit:    { label:'提交表单', target:'form' },
    reset:     { label:'重置表单', target:'form' },
    download:  { label:'下载表单 JSON', target:'form' },
    post:      { label:'提交到 API · POST', value:'接口地址', example:'https://example.com/api/form', api:true },
    get:       { label:'读取 API · GET', value:'接口地址', example:'https://example.com/api/data', api:true },
    emit:      { label:'触发自定义事件', value:'事件名', example:'cart:add' }
  };
  const textTypes = new Set(['text','heading','badge','button','stat','card','section','form','hero','quote',
    'profileCard','emojiNote','disclosure','meterCard','loadingDots','input','select','timeline','studioLetter','studioEmoji']);
  const fieldTypes = new Set(['input','select','switch','quickFilter','estimate','taskChecks']);
  const idOK = s => typeof s==='string' && /^[a-zA-Z0-9_.:-]{1,160}$/.test(s);
  const isModule = n => !!n && !!UI.get(n.type) && !UI.get(n.type).styleSource;
  const caption = n => {
    if (!n) return '未找到模块';
    const p=n.params || {}, def=UI.get(n.type);
    const detail=String(p.title || p.text || p.label || p.content || p.brand || '').trim().replace(/\s+/g,' ');
    return (def?.label || n.type)+(detail ? ' · '+detail.slice(0,24) : '');
  };
  // 从开源组件实际含有的控件推导事件，避免让纯展示卡片提供不存在的表单提交。
  const catalogProfiles=new Map();
  function profile(n) {
    const def=UI.get(n.type);
    if (!def?.catalog) return null;
    if (!catalogProfiles.has(n.type)) {
      const tpl=document.createElement('template');
      tpl.innerHTML=def.render(def.defaults,{},'',n.id);
      const buttons=[...tpl.content.querySelectorAll('button,a,[role=button]')].map((b,i)=>
        (b.getAttribute('aria-label') || b.textContent.trim() || '按钮 '+(i+1)).replace(/\s+/g,' ').slice(0,30));
      const field=tpl.content.querySelector('input:not([type=hidden]),select,textarea');
      catalogProfiles.set(n.type,{buttons,field:!!field,typing:!!field && !['radio','checkbox','range','select-one'].includes(field.type)});
    }
    return catalogProfiles.get(n.type);
  }
  function events(n) {
    if (!isModule(n)) return [];
    const p=n.params || {}, result=[];
    const push=(key,label)=>result.push([key,label]);
    if (n.type==='hero') {
      if (p.primary) push('primary','主按钮 · '+p.primary);
      if (p.secondary) push('secondary','次按钮 · '+p.secondary);
    }
    if (n.type==='navbar' || n.type==='footer') {
      UI.list(p.links).forEach((s,i)=>push('item:'+(i+1),'链接 '+(i+1)+' · '+s));
      if (n.type==='navbar' && p.cta) push('cta','行动按钮 · '+p.cta);
    }
    if (n.type==='form') push('submit','提交表单');
    const catalog=profile(n);
    if (catalog?.buttons.length) catalog.buttons.forEach((name,i)=>push('control:'+(i+1),'点击 · '+name));
    if (fieldTypes.has(n.type) || catalog?.field || n.type==='form') {
      if (!['select','switch','taskChecks'].includes(n.type)) push('input','实时输入');
      push('change','值改变');
      if (['input','quickFilter'].includes(n.type) || catalog?.typing) push('enter','按下 Enter');
    }
    if (n.type==='disclosure') push('toggle','展开或折叠');
    push('click',n.type==='button' ? '点击按钮' : '点击模块');
    push('dblclick','双击模块');
    return result;
  }
  const eventName=(node,key)=>events(node).find(([k])=>k===key)?.[1] || key;
  function accepts(n,kind) {
    if (!isModule(n)) return false;
    if (kind==='text') return textTypes.has(n.type) && !(n.type==='input' && n.params.type==='password')
      && !(n.type==='section' && !n.params.title) && n.type!=='select';
    if (kind==='field') return fieldTypes.has(n.type) || !!profile(n)?.field;
    if (kind==='form') return n.type==='form';
    return true;
  }
  function newId() {
    return 'act_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,9);
  }
  function address(value,api) {
    if (typeof value!=='string' || !value.trim() || value.length>2048) return false;
    const s=value.trim();
    if (/[\u0000-\u0020\u007f\\]/.test(s) || /^\/\//.test(s)) return false;
    if (!api && /^(?:mailto:|tel:)[^\s]+$/i.test(s)) return true;
    if (api && /^(?:#|\?)/.test(s)) return false;
    if (/^[\w.+-]+:/.test(s) && !/^https?:\/\//i.test(s)) return false;
    try {
      const url=new URL(s,'https://jimu.invalid/current/');
      return ['http:','https:'].includes(url.protocol) && !url.username && !url.password;
    } catch { return false; }
  }
  const ruleKeys = new Set(['id','source','event','action','target','value','when','path','newTab','disabled']);
  function structure(b) {
    if (!b || Array.isArray(b) || typeof b!=='object' || Object.keys(b).some(k=>!ruleKeys.has(k))
      || !idOK(b.id) || !idOK(b.source) || !idOK(b.event) || !idOK(b.action) || !Object.hasOwn(actions,b.action)) return false;
    if (b.target!==undefined && !idOK(b.target)) return false;
    if (['value','when','path'].some(k=>b[k]!==undefined && (typeof b[k]!=='string' || b[k].length>4000))) return false;
    return ['newTab','disabled'].every(k=>b[k]===undefined || typeof b[k]==='boolean');
  }
  function verifyImport(list) {
    if (list===undefined) return;
    if (!Array.isArray(list) || list.length>3000 || list.some(b=>!structure(b)) ||
      new Set(list.map(b=>b.id)).size!==list.length) throw new Error('工程中的功能连接格式无效，原工程已保留');
  }

  // 只跟随结构端口。功能连接可以双向，绝不参与层级和样式计算。
  function graph(state) {
    const nodes=new Map(state.nodes.map(n=>[n.id,n]));
    const page=state.nodes.find(n=>n.type==='page');
    const parents=new Map();
    for (const e of state.edges) if (e.to.port==='in') parents.set(e.to.node,e.from.node);
    const rootOf=id=>{
      const seen=new Set();
      while(parents.has(id) && !seen.has(id)) { seen.add(id); id=parents.get(id); }
      return nodes.get(id);
    };
    const attached=id=>!page || rootOf(id)===page;
    return {nodes,page,parents,attached,rootOf};
  }
  function check(b,g,skipTree=false) {
    if (!structure(b)) return '不支持的连接格式';
    const source=g.nodes.get(b.source), spec=actions[b.action], target=g.nodes.get(b.target);
    if (!isModule(source)) return '请选择触发模块';
    if (!events(source).some(([k])=>k===b.event)) return '触发事件已失效，请重新选择';
    if (spec.target && !accepts(target,spec.target)) return '请选择可用于此动作的目标模块';
    if (spec.api && b.target && !accepts(target,'text')) return '返回结果需要可更新文字的模块';
    if (b.target && !spec.target && !spec.api) return '当前动作不需要目标模块';
    if (spec.value && !b.value?.trim()) return '请填写'+spec.value;
    if (b.action==='post' && (source.type!=='form' || b.event!=='submit')) return 'POST 只支持表单的提交事件';
    if (b.action==='submit' && (b.event==='submit' || source.type==='form')) return '请选择表单外的按钮来触发提交';
    if (['navigate','copy','download','get','post','submit'].includes(b.action) &&
      ['change','input','toggle'].includes(b.event)) return '请使用点击、按下 Enter 或提交来执行此动作';
    if ((b.action==='navigate'||spec.api) && !address(b.value,spec.api)) return '请使用有效的网页地址或相对路径';
    if (b.path && (!spec.api || !/^[\w\u4e00-\u9fff-]+(?:\.[\w\u4e00-\u9fff-]+)*$/.test(b.path) ||
         b.path.split('.').some(p=>['constructor','prototype','__proto__'].includes(p)))) return '返回字段格式应为 data.title 或 data.0.name';
    if (b.action==='emit' && !/^[A-Za-z][\w:.-]{0,79}$/.test(b.value)) return '事件名以英文字母开头，可包含数字和 . : - _';
    if (b.action==='increment' && !Number.isFinite(Number(b.value))) return '请输入有效数字，例如 1 或 -1';
    const references=[];
    if (['text','copy','notice'].includes(b.action)) {
      for (const match of b.value.matchAll(/\{\{\s*([\w.:-]+)\s*\}\}/g)) {
        const key=match[1];
        if (key==='value') {
          if (source.params.type==='password') return '密码内容不能用于联动';
          continue;
        }
        const node=g.nodes.get(key);
        if (!isModule(node)) return '找不到引用的模块 '+key;
        if (node.params.type==='password') return '密码内容不能用于联动';
        references.push(key);
      }
    }
    if (!skipTree) for (const id of [b.source,b.target,...references].filter(Boolean)) {
      if (!g.attached(id)) return caption(g.nodes.get(id))+' 尚未接入页面';
    }
    return '';
  }
  function report(state) {
    const g=graph(state), active=[], errors=[], paused=[];
    for (const b of state.bindings||[]) {
      if (b.disabled) { paused.push(b); continue; }
      const message=check(b,g);
      if (message) errors.push({binding:b,message}); else active.push(b);
    }
    return {active,errors,paused};
  }
  const escapeJSON=value=>JSON.stringify(value).replace(/</g,'\\u003c').replace(/>/g,'\\u003e')
    .replace(/&/g,'\\u0026').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  function line(b) {
    const {source,event}=b;
    const options={};
    for (const k of ['action','target','value','when','path','newTab','disabled']) {
      if (b[k]!==undefined) options[k]=b[k];
    }
    return 'Jimu.on('+[source,event,options].map(escapeJSON).join(', ')+');';
  }
  function parse(source,code,state) {
    const g=graph(state), result=[];
    for (const [i,raw] of code.split(/\r?\n/).entries()) {
      const text=raw.trim();
      if (!text || text.startsWith('//')) continue;
      const match=/^Jimu\.on\((.*)\)\s*;?$/.exec(text);
      const fail=msg=>{throw new Error('第 '+(i+1)+' 行 · '+msg);};
      if (!match) fail('每行填写一条 Jimu.on(...) 语句');
      let args;
      try { args=JSON.parse('['+match[1]+']'); } catch { fail('参数请使用 JSON 格式和双引号'); }
      if (args.length!==3 || args[0]!==source || !args[2] || typeof args[2]!=='object' || Array.isArray(args[2]) ||
        ['id','source','event'].some(k=>Object.hasOwn(args[2],k))) fail('请保留当前模块 ID、事件名和动作对象');
      const b={...args[2],id:newId(),source,event:args[1]};
      const error=check(b,g);
      if (error) fail(error);
      result.push(b);
    }
    if (result.length+(state.bindings||[]).filter(b=>b.source!==source).length>3000) throw new Error('连接数量超出工程上限');
    return result;
  }
  function script(state,preview=false) {
    const {active}=report(state);
    return '// 积木 UI · 功能连接\n(function () {\nconst Jimu = ('+root.createJimuRuntime.toString()+')('+Boolean(preview)+');\n\n'+
      active.map(line).join('\n')+'\n})();\n';
  }
  function mark(html,node) {
    return html.replace(/^(\s*<[a-z][\w-]*)\b/i,(_,tag)=>tag+' data-jimu-id="'+UI.esc(node.id)+'" data-jimu-type="'+UI.esc(node.type)+'"');
  }
  function describe(b,state) {
    const src=state.nodes.find(n=>n.id===b.source), dst=state.nodes.find(n=>n.id===b.target);
    return caption(src)+' · '+eventName(src,b.event)+' → '+actions[b.action].label+
      (dst?' · '+caption(dst):'')+(b.disabled?'（停用）':'');
  }
  root.JimuLogic={actions,graph,check,report,events,eventName,isModule,caption,accepts,verifyImport,structure,
    line,parse,script,mark,newId,describe};
})(window);
