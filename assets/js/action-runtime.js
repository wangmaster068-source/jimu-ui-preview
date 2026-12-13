/* 这个函数整体写入导出的单页或 assets/actions.js，不读取编辑器变量。 */
window.createJimuRuntime = function createJimuRuntime(preview) {
  'use strict';
  const nodes=new Map(Array.from(document.querySelectorAll('[data-jimu-id]'),el=>[el.dataset.jimuId,el]));
  const slots=new Map();
  const get=id=>nodes.get(id);
  const type=el=>el?.dataset.jimuType;
  const own=(el,selector)=>el && [...el.querySelectorAll(selector)].find(child=>child.closest('[data-jimu-id]')===el);
  const field=el=>own(el,'input:not([type=hidden]),select,textarea');
  const formOf=el=>el?.matches('form')?el:own(el,'form');
  const labelSelectors={
    button:'.pv-btn', heading:'.pv-h', text:'.pv-text', badge:'.pv-badge', stat:'.pv-stat-value',
    quote:'.pv-quote p', card:'.pv-card-title', section:'.pv-sec-title', form:'.pv-form-title',
    hero:'.pv-h1', profileCard:'strong', emojiNote:'strong', disclosure:'summary', timeline:'strong',
    meterCard:'.jx-meter b', studioLetter:'.studio-letter', studioEmoji:'.studio-emoji'
  };
  function textNode(el) {
    const selector=labelSelectors[type(el)];
    if (selector) {
      if (el.matches(selector)) return el;
      const part=own(el,selector);
      if (part) return part;
    }
    if (el?.classList.contains('studio-size')) return el.firstElementChild;
    return el;
  }
  function readControl(input) {
    if (!input || ['password','hidden','file'].includes(input.type)) return '';
    if (input.type==='checkbox' || input.type==='radio') return String(input.checked);
    return String(input.value ?? '');
  }
  function value(id) {
    const el=get(id);
    if (!el) return '';
    const input=field(el);
    if (input) return readControl(input);
    const target=textNode(el);
    return target?.textContent.trim() || '';
  }
  function formData(form) {
    const data=Object.create(null);
    for (const input of form.querySelectorAll('input,select,textarea')) {
      if (input.disabled || input.matches(':disabled') ||
        ['hidden','password','file','submit','button','reset','image'].includes(input.type)) continue;
      if (input.type==='radio' && !input.checked) continue;
      const key=input.getAttribute('name')?.trim() || input.closest('[data-jimu-id]')?.dataset.jimuId;
      if (!key || ['__proto__','constructor','prototype'].includes(key)) continue;
      const v=input.type==='checkbox'?input.checked:input.value;
      if (Object.hasOwn(data,key)) data[key]=[].concat(data[key],v);
      else data[key]=v;
    }
    return data;
  }
  function write(el,raw) {
    const str=String(raw ?? '');
    if (type(el)==='input') {
      const input=field(el);
      if (input && input.type!=='password') input.value=str;
    } else if (type(el)==='meterCard') {
      const n=Math.max(0,Math.min(100,Number.parseFloat(str)||0));
      const progress=own(el,'progress');
      if (progress) progress.value=n;
      textNode(el).textContent=n+'%';
    } else if (type(el)==='loadingDots') {
      const wrap=own(el,'.jx-wait') || el;
      if (wrap.lastChild?.nodeType===3) wrap.lastChild.nodeValue=str;
      else wrap.append(document.createTextNode(str));
    } else {
      const target=textNode(el);
      if (!target || target.querySelector('[data-jimu-id]')) throw new Error('目标没有可写文字');
      target.textContent=str;
    }
  }
  let message, hideTimer;
  function notify(text,bad=false) {
    if (!message) {
      message=document.createElement('div');
      message.className='jimu-status';
      message.setAttribute('role','status');
      message.setAttribute('aria-live','polite');
      document.body.appendChild(message);
    }
    message.textContent=text;
    message.hidden=false;
    message.dataset.error=String(bad);
    clearTimeout(hideTimer);
    hideTimer=setTimeout(()=>message.hidden=true,3300);
  }
  function log(id,event,action,status) {
    if (preview && window.parent!==window)
      window.parent.postMessage({kind:'jimu:trace',id,event,action,status},'*');
  }
  function substitute(text,current) {
    return String(text || '').replace(/\{\{\s*([\w.:-]+)\s*\}\}/g,(_,name)=>name==='value'?current:value(name));
  }
  function control(el,event) {
    if (event.startsWith('control:')) return el.querySelectorAll('button,a,[role=button]')[Number(event.slice(8))-1];
    if (event==='primary') return own(el,'.pv-btn-primary');
    if (event==='secondary') return own(el,'.pv-btn-ghost');
    if (event==='cta') return own(el,'.pv-nav .pv-btn');
    if (event.startsWith('item:')) return el.querySelectorAll('.pv-nav-links a,.pv-footer-links a')[Number(event.slice(5))-1];
    if (event==='submit') return formOf(el);
    if (event==='toggle') return el.matches('details')?el:own(el,'details');
    if (event==='click' && type(el)==='button') return own(el,'.pv-btn');
    if (event==='click' && ['switch','input','select'].includes(type(el))) return field(el);
    return el;
  }
  function eventType(key) {
    if (key==='enter') return 'keydown';
    return ['input','change','submit','dblclick','toggle'].includes(key)?key:'click';
  }
  function eventValue(id,e) {
    const input=e?.target;
    if (input?.matches('input,textarea,select')) return readControl(input);
    if (input?.matches('details')) return String(input.open);
    if (input?.closest('.pv-nav-links a,.pv-footer-links a,.pv-btn')) return input.closest('a,button')?.textContent.trim() || '';
    return value(id);
  }

  async function request(rule,form) {
    const url=new URL(rule.value,location.href);
    if (!['https:','http:'].includes(url.protocol) || url.username || url.password)
      throw new Error('请为 API 使用完整的 HTTP(S) 地址，或将网页部署后使用相对路径');
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),15000);
    try {
      const opts={method:rule.action==='post'?'POST':'GET',credentials:'omit',referrerPolicy:'no-referrer',
        redirect:'error',signal:controller.signal,headers:{Accept:'application/json, text/plain'}};
      if (rule.action==='post') {
        opts.headers['Content-Type']='application/json';
        opts.body=JSON.stringify(formData(form));
      }
      const response=await fetch(url,opts);
      if (!response.ok) throw new Error('接口返回 HTTP '+response.status);
      if (Number(response.headers.get('content-length')||0)>1048576) throw new Error('返回内容过大');
      let content=await response.text();
      if (content.length>1048576) throw new Error('返回内容过大');
      if (rule.path) {
        try { content=JSON.parse(content); } catch { throw new Error('接口未返回 JSON'); }
        for (const k of rule.path.split('.')) {
          if (content==null || !Object.hasOwn(content,k)) throw new Error('找不到返回字段 '+rule.path);
          content=content[k];
        }
      }
      return typeof content==='object'?JSON.stringify(content):String(content ?? '');
    } catch (error) {
      if (error.name==='AbortError') throw new Error('接口请求超时');
      if (error instanceof TypeError) throw new Error('无法访问接口，请检查网络、地址和跨域设置');
      throw error;
    } finally { clearTimeout(timer); }
  }

  async function execute(rule,ctx) {
    const {action,target}=rule, el=target && get(target);
    const text=()=>substitute(rule.value,ctx.value);
    if (target && !el) throw new Error('找不到目标模块');
    if (preview && ['navigate','get','post','download','copy'].includes(action)) {
      const label={navigate:'打开链接',get:'GET',post:'POST',download:'下载表单',copy:'复制内容'}[action];
      const url=['navigate','get','post'].includes(action) ? ' · '+rule.value : '';
      notify('预览已拦截'+label+url);
      return 'preview';
    }
    switch(action) {
      case 'show': case 'hide': case 'toggle': {
        el.hidden=action==='toggle'?!el.hidden:action==='hide';
        ctx.control.setAttribute('aria-expanded',String(!el.hidden));
        break;
      }
      case 'scroll': {
        el.hidden=false;
        el.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
        if (!el.hasAttribute('tabindex')) el.tabIndex=-1;
        el.focus({preventScroll:true});
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches && el.animate)
          el.animate([{outline:'3px solid #7565dc99',outlineOffset:'4px'},{outline:'3px solid transparent',outlineOffset:'7px'}],{duration:1000});
        break;
      }
      case 'text': write(el,text()); break;
      case 'increment': {
        const n=parseFloat(value(target));
        if (!Number.isFinite(n)) throw new Error('目标文字应以数值开头');
        write(el,Number((n+Number(rule.value)).toFixed(8)));
        break;
      }
      case 'focus': {
        const input=field(el);
        if (!input) throw new Error('未找到输入框');
        el.hidden=false;
        input.focus();
        break;
      }
      case 'notice': notify(text()); break;
      case 'navigate':
        if (rule.newTab) window.open(rule.value,'_blank','noopener,noreferrer');
        else location.assign(rule.value);
        break;
      case 'copy':
        if (!navigator.clipboard?.writeText) throw new Error('当前浏览器不允许写入剪贴板');
        await navigator.clipboard.writeText(text());
        notify('已复制');
        break;
      case 'submit': formOf(el).requestSubmit(); break;
      case 'reset': formOf(el).reset(); break;
      case 'download': {
        const form=formOf(el);
        if (!form.reportValidity()) return 'invalid';
        const blob=new Blob([JSON.stringify(formData(form),null,2)],{type:'application/json'});
        const a=document.createElement('a');
        a.download='form-data.json';
        a.href=URL.createObjectURL(blob);
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(()=>URL.revokeObjectURL(a.href),3000);
        break;
      }
      case 'get': case 'post': {
        const form=action==='post'?formOf(ctx.source):null;
        if (form && !form.reportValidity()) return 'invalid';
        const response=await request(rule,form);
        if (el) write(el,response);
        else notify(action==='post'?'已提交':(response.slice(0,250) || '读取完成'));
        break;
      }
      case 'emit':
        ctx.source.dispatchEvent(new CustomEvent('jimu:'+rule.value,{bubbles:true,detail:{id:ctx.id,value:ctx.value,event:ctx.event}}));
        break;
      default: throw new Error('未知动作');
    }
    return 'ok';
  }

  function keyOf(id,event) { return JSON.stringify([id,event]); }
  async function invoke(slot,ev,override) {
    if (!slot || slot.busy) return;
    const { id,event,source,control:el,actions }=slot;
    const current=override===undefined?eventValue(id,ev):String(override);
    const context={id,event,source,control:el,value:current,originalEvent:ev};
    if (event==='submit' && !el.reportValidity()) return;
    const busy=actions.some(rule=>['get','post'].includes(rule.action));
    if (busy) { slot.busy=true; el.setAttribute('aria-busy','true'); }
    try {
      for (const rule of actions) {
        if (rule.when!==undefined && rule.when!=='' && rule.when!==current) {
          log(id,event,rule.action,'skipped');
          continue;
        }
        try {
          let result='ok';
          if (typeof rule==='function') await rule(context);
          else result=await execute(rule,context);
          log(id,event,rule.action || 'callback',result);
          if (result==='invalid' || result==='preview' && ['post','get'].includes(rule.action)) break;
        } catch (err) {
          notify(err.message || '操作失败',true);
          log(id,event,rule.action || 'callback','error');
          break;
        }
      }
    } finally {
      if (busy) { slot.busy=false; el.removeAttribute('aria-busy'); }
    }
  }
  function on(id,event,rule) {
    const source=get(id);
    if (!source || !rule || rule.disabled) return;
    const el=control(source,event);
    if (!el) return;
    const key=keyOf(id,event);
    let slot=slots.get(key);
    if (!slot) {
      slot={id,event,source,control:el,actions:[]};
      slots.set(key,slot);
      const domEvent=eventType(event);
      if (domEvent==='click') {
        el.dataset.jimuClick='true';
        if (!el.matches('button,input,textarea,select,summary,label,a[href]') && !el.querySelector('input,button,select,textarea,summary')) {
          el.tabIndex=0;
          if (!el.hasAttribute('role')) el.setAttribute('role','button');
          el.addEventListener('keydown',e=>{
            if (e.target!==el || (e.key!=='Enter' && e.key!==' ') || el.matches('a[href]')) return;
            e.preventDefault();
            el.click();
          });
        }
      }
      el.addEventListener(domEvent,ev=>{
        if (event==='enter' && (ev.key!=='Enter' || ev.isComposing || ev.repeat)) return;
        if ((domEvent==='click'||domEvent==='dblclick')) {
          if (ev.target.closest('[data-jimu-id]')!==source) return;
          // 标签点击会被浏览器再转给内部选择框，只在真正的输入控件上执行一次。
          const label=ev.target.closest('label');
          if (event==='click' && label && label.querySelector('input[type=checkbox],input[type=radio]') &&
              !ev.target.matches('input')) return;
          const inner=ev.target.closest('[data-jimu-click],button,input,select,textarea,summary,a[href]');
          if (inner && inner!==el && el.contains(inner)) {
            if (inner.hasAttribute('data-jimu-click') || ['form','page','section','grid','card','switch'].includes(type(source))) return;
          }
        }
        if (domEvent==='submit' || event==='enter' || ev.target.closest('a')) ev.preventDefault();
        invoke(slot,ev);
      });
    }
    if (!preview && rule.action==='navigate' && !rule.when && el.matches('a')) {
      el.setAttribute('href',rule.value);
      el.setAttribute('rel','noopener noreferrer');
      el.setAttribute('role','link');
      if (rule.newTab) el.target='_blank';
    }
    slot.actions.push(rule);
  }
  function trigger(id,event='click',value) {
    const slot=slots.get(keyOf(id,event));
    if (!slot) { log(id,event,'missing','error'); return; }
    return invoke(slot,null,value);
  }
  // 防止未配置表单隐式刷新页面或把字段拼入地址栏。
  document.addEventListener('submit',e=>{
    e.preventDefault();
    const id=e.target.closest('[data-jimu-id]')?.dataset.jimuId;
    if (!slots.has(keyOf(id,'submit'))) notify('表单已通过校验，尚未连接提交动作。');
  },true);
  if (preview) {
    document.addEventListener('click',e=>{ if (e.target.closest('a')) e.preventDefault(); },true);
    let capturing=false;
    window.addEventListener('scroll',()=>{
      if (capturing) return;
      capturing=true;
      requestAnimationFrame(()=>{
        parent.postMessage({kind:'jimu:scroll',y:window.scrollY},'*');
        capturing=false;
      });
    },{passive:true});
    window.addEventListener('message',e=>{
      if (e.source!==parent) return;
      if (e.data?.kind==='jimu:restore' && Number.isFinite(e.data.y)) window.scrollTo(0,e.data.y);
      if (e.data?.kind==='jimu:trigger') trigger(e.data.id,e.data.event,e.data.value);
    });
  }
  const api=Object.freeze({get,on,trigger,value,form:id=>formData(formOf(get(id))),notify});
  window.Jimu=api;
  return api;
};
