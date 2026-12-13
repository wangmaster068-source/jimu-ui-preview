/* 可视化连接、可编辑的 Jimu.on 代码和项目命令共用一份 Store.bindings。 */
(function (root) {
  'use strict';
  const S=root.Store, L=root.JimuLogic, $=id=>document.getElementById(id);
  const el=id=>$('logic'+id);
  const history=[], codeDrafts=new Map();
  let cursor=0, view='links', draft=null, syncing=false, ready=false;
  const defaultHeight=()=>innerWidth<=900 ? 356 : 306;
  let panelHeight=defaultHeight();
  const visible=()=>ready && !el('Dock').hidden;
  const rules=()=>S.state.bindings;
  const modules=()=>S.state.nodes.filter(L.isModule);
  const current=()=>draft && rules().find(b=>b.id===draft.id);
  const source=()=>S.node(draft?.source);
  const labelOf=n=>L.caption(n);
  const eventOf=(n,key)=>L.eventName(n,key);
  const sourceOptions=()=>modules().map(n=>[n.id,labelOf(n),n.id]);
  const codeOf=id=>rules().filter(b=>b.source===id).map(L.line).join('\n');
  const tabElements=()=>[...document.querySelectorAll('[data-logic-tab]')];
  const inScope=id=>id && L.isModule(S.node(id));
  function log(message,tone='') {
    const row=document.createElement('div');
    row.className='terminal-line '+tone;
    const mark=document.createElement('span');
    mark.textContent=({cmd:'›',ok:'✓',error:'!',muted:'·',warn:'!'}[tone] || '·');
    const text=document.createElement('span');
    text.textContent=message;
    row.append(mark,text);
    const host=el('Output');
    host.append(row);
    while (host.childElementCount>180) host.firstElementChild.remove();
    host.scrollTop=host.scrollHeight;
    if (tone!=='muted') el('Unread').hidden=view==='console' || !visible();
  }
  function fill(select,options,value,empty) {
    const fragment=document.createDocumentFragment();
    if (empty!==undefined) fragment.append(new Option(empty,''));
    for (const [key,label,title] of options) {
      const option=new Option(label,key);
      option.title=title?label+' · '+title:label;
      fragment.append(option);
    }
    select.replaceChildren(fragment);
    if (value!==undefined && [...select.options].some(o=>o.value===value)) select.value=value;
    select.title=select.selectedOptions[0]?.title || select.selectedOptions[0]?.textContent || '';
  }
  function suggest(node,target) {
    const event=L.events(node)[0]?.[0] || 'click';
    const b={id:L.newId(),source:node?.id || '',event,action:'notice'};
    if (!node) return b;
    if (target) {
      b.action=['input','change'].includes(event) && L.accepts(target,'text')?'text':L.accepts(target,'field')?'focus':'scroll';
      b.target=target.id;
      if (b.action==='text') b.value='{{value}}';
    } else if (node.type==='form') {
      b.action='download'; b.target=node.id;
    } else if (node.type==='switch') {
      b.action='toggle';
    } else if (['input','select'].includes(node.type)) {
      b.action='text'; b.value='{{value}}';
    } else if (node.type==='navbar' || node.type==='footer' || node.type==='hero') {
      b.action='scroll';
    } else b.value='操作完成';
    return b;
  }
  function choose(id,bindingId,fresh=false,target) {
    const specific=rules().find(b=>b.id===bindingId);
    const nodeId=specific?.source || (inScope(id)?id:null) || S.selection.find(inScope) ||
      (inScope(draft?.source)?draft.source:null) || rules()[0]?.source ||
      modules().find(n=>['button','hero','form','input'].includes(n.type))?.id || modules()[0]?.id;
    const b=specific || (!fresh && rules().find(x=>x.source===nodeId));
    draft=b?{...b}:suggest(S.node(nodeId),S.node(target));
    redraw();
  }
  function selectSource(id) {
    if (!inScope(id)) return;
    syncing=true;
    S.select([id]);
    syncing=false;
  }
  function badge() {
    const count=rules().length;
    $('terminalBadge').textContent=String(count);
    $('terminalBadge').hidden=!count;
    el('Count').textContent=String(count);
    el('Count').hidden=!count;
  }
  function renderList() {
    const list=el('List');
    const keep=list.scrollTop;
    const fragment=document.createDocumentFragment();
    const g=L.graph(S.state);
    rules().forEach((b,index)=>{
      const node=S.node(b.source);
      const item=document.createElement('button');
      item.type='button'; item.dataset.bindId=b.id;
      item.setAttribute('aria-pressed',String(b.id===draft?.id));
      const error=b.disabled?'':L.check(b,g);
      item.className='logic-row'+(b.disabled?' is-paused':error?' is-broken':'');
      const dot=document.createElement('i'), summary=document.createElement('span');
      const title=document.createElement('strong'), detail=document.createElement('span');
      title.textContent=labelOf(node);
      detail.textContent=eventOf(node,b.event)+' → '+L.actions[b.action].label;
      if (b.disabled) detail.textContent='已停用 · '+detail.textContent;
      if (error) detail.textContent=error;
      summary.append(title,detail);
      item.append(dot,summary);
      item.title=(index+1)+' · '+L.describe(b,S.state);
      item.onclick=()=>{selectSource(b.source); choose(b.source,b.id);};
      fragment.append(item);
    });
    if (!rules().length) {
      const empty=document.createElement('p');
      empty.className='logic-empty';
      empty.textContent='拖动模块的菱形端口到另一模块，或从右侧选择触发事件。';
      fragment.append(empty);
    }
    list.replaceChildren(fragment);
    list.scrollTop=keep;
    const active=list.querySelector('[aria-pressed=true]');
    if (active && active.offsetHeight) {
      const r=active.getBoundingClientRect(), a=list.getBoundingClientRect();
      if (r.top<a.top) list.scrollTop-=a.top-r.top;
      if (r.bottom>a.bottom) list.scrollTop+=r.bottom-a.bottom;
      if (r.left<a.left) list.scrollLeft-=a.left-r.left;
      if (r.right>a.right) list.scrollLeft+=r.right-a.right;
    }
  }
  function hint(text,error=false) {
    el('Hint').textContent=text;
    el('Hint').dataset.error=String(error);
  }
  function contextHint() {
    const node=source(),spec=L.actions[draft.action];
    const g=L.graph(S.state);
    const missing=[draft.source,draft.target].find(id=>id && !g.attached(id) && g.nodes.has(id));
    el('Attach').hidden=!missing;
    el('Attach').dataset.node=missing || '';
    if (!node) return hint('先从模块库加入一个可见模块，再为它设置功能。');
    if (missing) return hint(labelOf(S.node(missing))+' 未挂入页面，导出时不可见。',true);
    if (draft.action==='post') return hint('提交非敏感字段的 JSON。预览不发送请求，导出后需可访问的接口。');
    if (spec.api) return hint('填写 API 地址，可把返回的单个字段写入目标模块。不要在地址中放密钥。');
    if (draft.action==='download') return hint('校验表单后下载 JSON，跳过密码、隐藏及文件字段。');
    if (draft.action==='emit') return hint('在交付包 assets/custom.js 中监听 jimu:事件名，接入自己的业务函数。');
    if (['text','notice','copy'].includes(draft.action)) return hint('用 {{value}} 引用触发值，或用 {{模块 ID}} 读取其他模块的值。');
    if (draft.action==='navigate') return hint('支持网页、相对路径、锚点、邮件和电话链接。预览不会跳离工作台。');
    if (draft.disabled) return hint('连接已停用，启用后才会写入网页。');
    hint('拖动橙色菱形到目标模块即可建立新连接。相同事件按列表顺序执行。');
  }
  function fields() {
    const spec=L.actions[draft.action], node=source();
    const need=spec.target || spec.api;
    el('TargetField').hidden=!need;
    el('TargetLabel').textContent=spec.api?'显示结果（可选）':'目标模块';
    const targets=need ? modules().filter(n=>L.accepts(n,spec.target||'text')) : [];
    fill(el('Target'),targets.map(n=>[n.id,labelOf(n),n.id]),draft.target||'',spec.api?'不显示返回值':'选择目标模块');
    el('ValueField').hidden=!spec.value;
    el('ValueLabel').textContent=spec.value || '参数';
    el('Value').placeholder=spec.example || '';
    el('Value').value=draft.value || '';
    el('PathField').hidden=!spec.api;
    el('Path').value=draft.path || '';
    el('WhenField').hidden=draft.when===undefined;
    el('When').value=draft.when||'';
    el('Condition').setAttribute('aria-pressed',String(draft.when!==undefined));
    el('Condition').textContent=draft.when!==undefined?'移除条件':'添加条件';
    el('NewTabField').hidden=draft.action!=='navigate';
    el('NewTab').checked=!!draft.newTab;
    el('Pause').hidden=el('Delete').hidden=!current();
    el('Pause').textContent=current()?.disabled?'启用':'停用';
    el('Save').textContent=current()?'保存更改':'添加连接';
    el('Save').disabled=!node;
    el('Form').dataset.new=String(!current());
    contextHint();
  }
  function renderForm() {
    const node=source();
    fill(el('Source'),sourceOptions(),draft.source,node?undefined:'暂无触发模块');
    const events=L.events(node);
    const missing=node && !events.some(([key])=>key===draft.event);
    fill(el('Event'),events,draft.event,missing?'事件已失效，请重选':undefined);
    const choices=Object.entries(L.actions).filter(([k])=>k==='post'?node?.type==='form' && draft.event==='submit':
      (['input','change','toggle'].includes(draft.event)?!['navigate','submit','download','copy','get'].includes(k):true));
    fill(el('Action'),choices.map(([key,spec])=>[key,spec.label]),draft.action);
    fields();
  }
  function renderCode() {
    const id=draft.source;
    fill(el('CodeSource'),sourceOptions(),id,id?undefined:'请先添加模块');
    el('Script').value=codeDrafts.get(id) ?? codeOf(id);
    el('Apply').disabled=el('Insert').disabled=el('Script').disabled=!id;
    codeNote(codeDrafts.has(id)?'模块代码尚未应用。':'每行一个 Jimu.on 调用，参数使用双引号。应用后替换这个模块的全部连接。');
  }
  function codeNote(text,error=false) {
    el('CodeHint').textContent=text;
    el('CodeHint').dataset.error=String(error);
  }
  function markNodes() {
    for (const node of $('nodes').children) {
      node.classList.toggle('logic-source',node.dataset.id===draft?.source);
      node.classList.toggle('logic-target',node.dataset.id===draft?.target);
    }
  }
  function redraw() {
    if (!visible() || !draft) return;
    badge();
    el('PromptId').textContent=draft.source || 'jimu';
    el('PromptId').title=draft.source;
    if (view==='links') { renderForm(); renderList(); }
    if (view==='code') renderCode();
    markNodes();
    root.Canvas.drawEdges();
  }
  function tab(name,focus=false) {
    view=name;
    for (const button of tabElements()) {
      const selected=button.dataset.logicTab===view;
      button.setAttribute('aria-selected',String(selected));
      button.tabIndex=selected?0:-1;
      $(button.getAttribute('aria-controls')).hidden=!selected;
    }
    if (view==='console') {
      el('Unread').hidden=true;
      el('Output').scrollTop=el('Output').scrollHeight;
      if (focus) el('Command').focus({preventScroll:true});
    }
    redraw();
  }

  function resize(height=panelHeight) {
    const stage=el('Dock').parentElement;
    panelHeight=height;
    const max=Math.max(138,Math.min(stage.clientHeight-126,stage.clientHeight*.75));
    const min=Math.min(max,190);
    const next=Math.round(Math.min(max,Math.max(min,height)));
    el('Dock').style.setProperty('--logic-height',next+'px');
    const grip=el('Resize');
    grip.setAttribute('aria-valuenow',next);
    grip.setAttribute('aria-valuemin',min);
    grip.setAttribute('aria-valuemax',Math.round(max));
  }
  function open(id,bindingId) {
    if (!ready) return;
    root.Panels.closeSubface();
    root.Workspace.revealGraph();
    el('Dock').hidden=false;
    document.querySelector('.stage').classList.add('logic-open');
    $('toggleTerminal').setAttribute('aria-expanded','true');
    resize();
    const b=rules().find(b=>b.id===bindingId);
    if (id || b) selectSource(b?.source || id);
    choose(id,bindingId);
    tab('links');
  }
  function close() {
    if (!visible()) return;
    el('Dock').hidden=true;
    document.querySelector('.stage').classList.remove('logic-open');
    $('toggleTerminal').setAttribute('aria-expanded','false');
    root.Canvas.drawEdges();
  }
  function toggle(consoleOnly=false) {
    if (visible() && (!consoleOnly || view==='console')) return close();
    if (!visible()) open();
    if (consoleOnly) tab('console',true);
  }
  function link(from,to) {
    if (!visible()) open(from);
    selectSource(from);
    choose(from,null,true,to);
    tab('links');
    hint('已选中 '+labelOf(S.node(to))+'，确认动作后点击“添加连接”。');
    el('Event').focus({preventScroll:true});
  }
  function writeRules(next) {
    syncing=true;
    try { S.setBindings(next); } finally { syncing=false; }
    badge();
  }
  function collect() {
    const b={id:draft.id,source:el('Source').value,event:el('Event').value,action:el('Action').value};
    const spec=L.actions[b.action];
    if ((spec.target || spec.api) && el('Target').value) b.target=el('Target').value;
    if (spec.value) b.value=spec.api || b.action==='navigate'?el('Value').value.trim():el('Value').value;
    if (spec.api && el('Path').value.trim()) b.path=el('Path').value.trim();
    if (!el('WhenField').hidden && el('When').value!=='') b.when=el('When').value;
    if (b.action==='navigate' && el('NewTab').checked) b.newTab=true;
    if (draft.disabled) b.disabled=true;
    return b;
  }
  function saveRule(b) {
    const error=L.check(b,L.graph(S.state));
    if (error) throw new Error(error);
    const index=rules().findIndex(row=>row.id===b.id);
    if (rules().some(other=>other.id!==b.id && L.line(other)===L.line(b))) throw new Error('该连接已存在');
    const next=rules().slice();
    if (index<0) next.push(b); else next[index]=b;
    writeRules(next);
    draft={...b};
    selectSource(b.source);
    redraw();
    log((index<0?'已添加':'已保存')+' · '+L.describe(b,S.state),'ok');
    hint('已保存，可在预览中操作或点击“试运行”。');
  }
  function remove(id) {
    const b=rules().find(x=>x.id===id);
    if (!b) return;
    writeRules(rules().filter(x=>x.id!==id));
    choose(b.source);
    log('已删除连接 · 可按 Ctrl + Z 撤销','muted');
    hint('已删除，可撤销。');
  }
  function applyCode() {
    const id=draft.source;
    if (!inScope(id)) throw new Error('请选择一个模块');
    const next=L.parse(id,el('Script').value,S.state);
    const old=rules().filter(b=>b.source===id);
    // 替换同一模块的规则，尽量沿用原 ID 和全局顺序。
    next.forEach((b,i)=>{if (old[i]) b.id=old[i].id;});
    const combined=[];
    let index=0;
    for (const item of rules()) {
      if (item.source!==id) combined.push(item);
      else if (index<next.length) combined.push(next[index++]);
    }
    combined.push(...next.slice(index));
    writeRules(combined);
    codeDrafts.delete(id);
    choose(id,next[0]?.id);
    codeNote('已应用 '+next.length+' 条连接，支持撤销。');
    log('已更新 '+id+' 的 '+next.length+' 条连接','ok');
  }
  function checkAll() {
    const result=L.report(S.state);
    log('检查完成 · '+result.active.length+' 条可运行，'+result.paused.length+' 条停用，'+result.errors.length+' 条待修复',result.errors.length?'warn':'ok');
    for (const {binding:b,message} of result.errors) log('#'+(rules().indexOf(b)+1)+' '+b.source+' · '+message,'error');
    const g=L.graph(S.state);
    const detached=modules().filter(n=>!g.attached(n.id));
    if (detached.length) log(detached.length+' 个模块未挂入页面，导出不包含这些模块。用 mount 模块ID 接入。','warn');
    const forms=modules().filter(n=>n.type==='form' && g.attached(n.id) && !result.active.some(b=>b.source===n.id && b.event==='submit'));
    for (const form of forms) log('未配置提交动作 · '+labelOf(form)+' ('+form.id+')','warn');
    if (codeDrafts.size) log('有未应用的代码草稿，导出只包含已保存的功能连接。','warn');
    return result;
  }
  function preview(id,event,value) {
    const b=id && rules().find(row=>!row.disabled && row.source===id && (!event || row.event===event));
    if (id && !b) throw new Error('此事件没有已启用的连接，请先保存。');
    if (b) {
      const error=L.check(b,L.graph(S.state));
      if (error) throw new Error(error);
    }
    if (!b) {
      log('已打开交互预览，可在上方直接操作。','ok');
      root.Panels.Preview.toggle(true);
      return;
    }
    root.Panels.Preview.trigger(b.source,b.event,value);
    log('试运行 · '+L.caption(S.node(id))+' / '+L.eventName(S.node(id),b.event),'muted');
  }
  function runCurrent() {
    try {
      if (view==='links' && draft.source) {
        const b=collect();
        if (!current() || L.line(b)!==L.line(current())) {
          hint('请先保存这条连接，再试运行。',true);
          return;
        }
      }
      if (view==='code' && codeDrafts.has(draft.source)) return codeNote('请先应用代码，再试运行。',true);
      if (draft?.disabled && view!=='console') throw new Error('连接已停用');
      if (current()) preview(draft.source,draft.event);
      else preview();
    } catch (e) {
      if (view==='links') hint(e.message,true);
      else if (view==='code') codeNote(e.message,true);
      else log(e.message,'error');
    }
  }
  function words(input) {
    const items=[];
    let pending='',quote='',started=false;
    for (let i=0;i<input.length;i++) {
      const c=input[i];
      if (quote) {
        if (c===quote) quote='';
        else if (c==='\\' && [quote,'\\'].includes(input[i+1])) pending+=input[++i];
        else pending+=c;
      } else if (c==='"' || c==="'") { quote=c; started=true; }
      else if (/\s/.test(c)) {
        if (started) items.push(pending);
        pending=''; started=false;
      } else { started=true; pending+=c; }
    }
    if (quote) throw new Error('缺少结束引号');
    if (started) items.push(pending);
    return items;
  }
  function resolve(name) {
    const id=!name || name==='.'?draft?.source:name;
    const node=S.node(id) || (/^#\d+$/.test(id)?modules()[Number(id.slice(1))-1]:null);
    if (!L.isModule(node)) throw new Error('找不到可用模块 '+(name||'')+'，用 ls 查看列表');
    return node;
  }
  function lookup(name) {
    const b=rules().find(x=>x.id===name) || rules()[Number(String(name).replace(/^#/,''))-1];
    if (!b) throw new Error('请用 links 查看连接编号');
    return b;
  }
  const help=[
    'ls  列出模块    ·    use 模块ID  选中模块    ·    events  查看事件    ·    actions  查看动作',
    'links  查看连接    ·    code  编辑当前模块    ·    edit 编号  编辑连接    ·    remove 编号  删除连接',
    'bind 模块ID 事件 动作 [目标ID] [参数]    ·    可用 . 指当前模块，#1 指 ls 的第一个模块',
    'bind . click notice "按钮已触发"    ·    bind n_hero primary scroll n_section',
    'bind . input text 目标ID "{{value}}"    ·    bind . submit post https://example.com/api',
    'check  检查连接    ·    preview  交互预览    ·    run [模块ID] [事件] [测试值]    ·    close  退出预览',
    'mount 模块ID  挂到页面    ·    undo / redo  撤销或重做    ·    export html / zip / json  导出    ·    clear  清屏'
  ].join('\n');
  async function execute(input) {
    const command=input.trim();
    if (!command) return;
    if (history.at(-1)!==command) history.push(command);
    if (history.length>60) history.shift();
    cursor=history.length;
    tab('console');
    log(command,'cmd');
    try {
      const [raw,...args]=words(command);
      const cmd=raw.toLowerCase();
      switch(cmd) {
        case 'help': case '?': case '帮助': log(help);break;
        case 'clear': case '清屏': el('Output').replaceChildren();break;
        case 'ls': case 'nodes': case '模块':
          log(modules().map((n,i)=>'#'+(i+1)+'  '+n.id+'  '+labelOf(n)).join('\n') || '请先添加模块'); break;
        case 'use': case 'select': {
          const node=resolve(args[0]); selectSource(node.id); choose(node.id);
          log('当前模块 · '+node.id+' '+labelOf(node),'ok'); break;
        }
        case 'events': log(L.events(resolve(args[0])).map(([k,v])=>k+'  '+v).join('\n')); break;
        case 'actions': log(Object.entries(L.actions).map(([k,v])=>k+'  '+v.label+(v.target?' [目标ID]':'')+(v.value?' ['+v.value+']':'')).join('\n'));break;
        case 'links': case '连接': log(rules().map((b,i)=>'#'+(i+1)+'  '+L.line(b)).join('\n') || '还没有功能连接');break;
        case 'mount': {
          const id=resolve(args[0]).id;
          if (!S.attachToPage(id)) throw new Error('请确认页面存在，且该模块尚未接入');
          log(id+' 已接入页面','ok');break;
        }
        case 'bind': case 'link': {
          const [from,event,action,...params]=args;
          if (!Object.hasOwn(L.actions,action)) throw new Error('格式为 bind 模块ID 事件 动作 [目标ID] [参数]，输入 actions 查看动作。');
          const b={id:L.newId(),source:resolve(from).id,event,action};
          const spec=L.actions[action];
          if (spec.target) {
            if (!params.length) throw new Error('缺少目标模块 ID');
            b.target=resolve(params.shift()).id;
          }
          if (spec.value) b.value=params.join(' ');
          else if (params.length) throw new Error('此动作不需要附加参数');
          saveRule(b);
          break;
        }
        case 'remove': case 'unlink': remove(lookup(args[0]).id);break;
        case 'edit': open(null,lookup(args[0]).id);break;
        case 'check': case '检查': checkAll();break;
        case 'code': {
          const id=resolve(args[0]).id;
          selectSource(id); choose(id); tab('code');break;
        }
        case 'run': case '运行': preview(resolve(args[0]).id,args[1],args[2]);break;
        case 'preview': case '预览': preview();break;
        case 'close': root.Panels.Preview.toggle(false);break;
        case 'undo': case 'redo': log(S[cmd]()?'已更新工程':'没有更多历史记录','muted');break;
        case 'export': {
          const format=args[0] || 'html';
          if (!['html','zip','json'].includes(format)) throw new Error('可选 html、zip 或 json');
          const file=await root.Export.run(format);
          log('已导出 '+file,'ok');break;
        }
        default: throw new Error('未识别项目命令，输入 help 查看用法。');
      }
    } catch (e) { log(e.message,'error'); }
  }

  function bindFields() {
    el('New').onclick=()=>{
      choose(draft?.source,null,true);
      el('Source').focus({preventScroll:true});
    };
    el('Source').onchange=()=>{
      const id=el('Source').value;
      selectSource(id);
      choose(id,null,true);
    };
    el('Event').onchange=()=>{
      const desired=el('Event').value;
      draft.event=desired;
      if ((draft.action==='post' && desired!=='submit') ||
          (['input','change','toggle'].includes(desired) && ['navigate','submit','copy','download','get'].includes(draft.action))) {
        draft={id:draft.id,source:draft.source,event:desired,action:'notice',value:'{{value}}'};
        if (current()?.disabled) draft.disabled=true;
      }
      renderForm();
    };
    el('Action').onchange=()=>{
      const before=draft;
      const action=el('Action').value;
      const spec=L.actions[action];
      draft={id:before.id,source:before.source,event:before.event,action};
      if (before.disabled) draft.disabled=true;
      if (before.when!==undefined) draft.when=before.when;
      if ((spec.target || spec.api) && L.accepts(S.node(before.target),spec.target||'text')) draft.target=before.target;
      if (spec.target==='form' && source()?.type==='form') draft.target=source().id;
      if (['notice','copy','text'].includes(action)) draft.value=['input','change'].includes(draft.event)?'{{value}}':'';
      if (action==='increment') draft.value='1';
      if (spec.api && L.actions[before.action].api) draft.value=before.value;
      fields(); markNodes();
    };
    el('Target').onchange=()=>{
      if (el('Target').value) draft.target=el('Target').value;
      else delete draft.target;
      markNodes();
      contextHint();
    };
    for (const key of ['Value','Path','When']) {
      el(key).oninput=()=>{draft[key.toLowerCase()]=el(key).value;};
    }
    el('NewTab').onchange=()=>draft.newTab=el('NewTab').checked;
    el('Condition').onclick=()=>{
      if (draft.when!==undefined) delete draft.when;
      else draft.when='';
      fields();
      if (draft.when!==undefined) el('When').focus();
    };
    el('Attach').onclick=()=>{
      const id=el('Attach').dataset.node;
      const copy={...draft};
      if (!S.attachToPage(id)) return hint('无法自动接入。请检查页面节点与模块的父级关系。',true);
      draft=copy;redraw();
    };
    el('Form').onsubmit=e=>{
      e.preventDefault();
      try { saveRule(collect()); } catch(err) { hint(err.message,true); }
    };
    el('Delete').onclick=()=>remove(draft.id);
    el('Pause').onclick=()=>{
      const b={...current()};
      if (b.disabled) {
        delete b.disabled;
        const error=L.check(b,L.graph(S.state));
        if (error) return hint(error,true);
      } else b.disabled=true;
      writeRules(rules().map(row=>row.id===b.id?b:row));
      choose(b.source,b.id);
    };
  }
  function bindCode() {
    el('CodeSource').onchange=()=>{
      const id=el('CodeSource').value;
      selectSource(id); choose(id);
    };
    const script=el('Script');
    script.oninput=()=>{
      if (script.value===codeOf(draft.source)) codeDrafts.delete(draft.source);
      else codeDrafts.set(draft.source,script.value);
      codeNote(codeDrafts.has(draft.source)?'尚未应用 · 按 Ctrl + Enter 更新当前模块。':'已与功能连接同步。');
    };
    script.onkeydown=e=>{
      if ((e.ctrlKey || e.metaKey) && e.key==='Enter') { e.preventDefault(); el('Apply').click(); }
    };
    el('Insert').onclick=()=>{
      const line=L.line({id:L.newId(),source:draft.source,event:L.events(source())[0]?.[0] || 'click',action:'notice',value:'操作完成'});
      script.value+=(script.value.trim()?'\n':'')+line;
      script.oninput();
      script.focus();
      const end=script.value.lastIndexOf('操作完成');
      script.setSelectionRange(end,end+4);
    };
    el('Copy').onclick=async()=>{
      try { await navigator.clipboard.writeText(script.value); codeNote('已复制模块代码。'); }
      catch { script.focus(); script.select(); codeNote('代码已选中，按 Ctrl + C 复制。'); }
    };
    el('Apply').onclick=()=>{
      try { applyCode(); } catch(e) { codeNote(e.message,true); }
    };
  }
  function bindConsole() {
    const input=el('Command');
    el('Prompt').onsubmit=e=>{
      e.preventDefault();
      const cmd=input.value;
      input.value='';
      execute(cmd);
      input.focus({preventScroll:true});
    };
    input.onkeydown=e=>{
      if (e.isComposing || !['ArrowUp','ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      cursor=Math.max(0,Math.min(history.length,cursor+(e.key==='ArrowUp'?-1:1)));
      input.value=history[cursor] || '';
    };
    for (const b of el('Console').querySelectorAll('[data-cmd]')) b.onclick=()=>execute(b.dataset.cmd);
    window.addEventListener('message',e=>{
      const frame=$('previewFrame');
      const m=e.data;
      if (e.source!==frame.contentWindow || !visible() || m?.kind!=='jimu:trace' || !inScope(m.id) ||
        !Object.hasOwn(L.actions,m.action)) return;
      const names={ok:'执行完成',error:'执行失败',skipped:'条件未匹配',invalid:'未通过校验',preview:'预览拦截'};
      if (!Object.hasOwn(names,m.status)) return;
      const text=names[m.status]+' · '+labelOf(S.node(m.id))+' / '+eventOf(S.node(m.id),m.event)+' → '+L.actions[m.action].label;
      const bad=['error','invalid'].includes(m.status);
      log(text,bad?'error':m.status==='ok'?'ok':'muted');
      if (view==='links') hint(text,bad);
      if (view==='code') codeNote(text,bad);
    });
  }
  function bindResize() {
    const grip=el('Resize');
    let startY,base;
    grip.onpointerdown=e=>{
      if (e.button!==0 || !e.isPrimary) return;
      grip.setPointerCapture(e.pointerId);
      startY=e.clientY; base=el('Dock').offsetHeight;
    };
    grip.onpointermove=e=>{
      if (grip.hasPointerCapture(e.pointerId)) resize(base+startY-e.clientY);
    };
    grip.onlostpointercapture=()=>{panelHeight=el('Dock').offsetHeight;root.Board.scheduleResize();};
    grip.ondblclick=()=>resize(defaultHeight());
    grip.onkeydown=e=>{
      if (!['ArrowUp','ArrowDown','Enter'].includes(e.key)) return;
      e.preventDefault();
      resize(e.key==='Enter'?defaultHeight():el('Dock').offsetHeight+(e.key==='ArrowUp'?16:-16));
    };
    matchMedia('(max-width:900px)').addEventListener('change',()=>{
      if ([356,306].includes(panelHeight)) panelHeight=defaultHeight();
      if (visible()) resize();
    });
    new ResizeObserver(()=>{if (visible()) resize();}).observe(el('Dock').parentElement);
  }
  function init() {
    ready=true;
    badge();
    $('toggleTerminal').onclick=()=>toggle();
    el('Close').onclick=()=>{ close(); $('toggleTerminal').focus(); };
    const tabs=tabElements();
    tabs.forEach((button,i)=>{
      button.onclick=()=>tab(button.dataset.logicTab,true);
      button.onkeydown=e=>{
        if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        const next=tabs[(i+tabs.length+(e.key==='ArrowLeft'?-1:1))%tabs.length];
        next.focus(); tab(next.dataset.logicTab);
      };
    });
    el('Check').onclick=()=>{tab('console',true);checkAll();};
    el('Run').onclick=runCurrent;
    el('Dock').addEventListener('keydown',e=>{
      if (e.key==='Escape' && $('exportModal').hidden) {
        e.stopPropagation();
        if (root.Panels.Preview.open) root.Panels.Preview.toggle(false);
        else el('Close').click();
      }
    });
    bindResize(); bindFields(); bindCode(); bindConsole();
    log('积木 UI 项目终端 · 输入 help 查看命令，上下键可查找历史。','muted');
    S.on('select',()=>{
      if (syncing || !visible()) return;
      const id=S.selection.find(inScope);
      if (id && draft?.source!==id) choose(id);
    });
    S.on('change',e=>{
      badge();
      if (['reset','import','restore'].includes(e.reason)) {
        codeDrafts.clear(); draft=null; history.length=cursor=0;
        el('Output').replaceChildren(); el('Command').value='';
        log('已切换工程，输入 help 查看命令。','muted');
      }
      if (syncing || !visible()) return;
      if (!draft || !inScope(draft.source) || ['undo','redo','bindings'].includes(e.reason)) {
        choose(draft?.source,draft?.id);
      } else if (e.reason!=='move') redraw();
    });
  }
  root.JimuTerminal={init,open,close,toggle,link,remove,execute,markNodes,
    get visible(){return visible();},get current(){return draft?.id;},
    get unsavedCode(){return codeDrafts.size;}};
})(window);
