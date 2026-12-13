(function (root) {
  'use strict';
  const defs = root.UI.LIST.filter(def => def.openSource);
  function mount(host, insert) {
    const gallery = host.attachShadow({mode:'open'});
    const style = document.createElement('style');
    style.textContent = root.Render.baseCss + `
      :host{display:block;container-type:inline-size;--action:var(--blue-600,#513bc8);--border:#e4e5eb;--fg:#252735;--secondary:#676b7c;--soft:#f4f5f8;font:13px/1.5 var(--font,system-ui);color:var(--fg)}
      [hidden]{display:none!important}
      button,select,input{color:inherit;font:inherit;border:1px solid var(--border);border-radius:7px;background:white;min-width:0}
      button,select{cursor:pointer}
      button:hover:not(:disabled){background:#f1efff;color:var(--action)}
      button:disabled{opacity:.35;cursor:default}
      :focus-visible{outline:2px solid var(--action);outline-offset:-2px}
      .ui-icon{display:block;flex:none}
      .catalog-tools{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;margin-bottom:12px;position:sticky;top:0;background:white;z-index:2;padding:2px 0 6px}
      .shelf-search{display:flex;align-items:center;gap:7px;background:var(--soft);padding:0 10px;border-radius:8px;border:1px solid transparent;grid-column:1/-1;color:var(--secondary)}
      .shelf-search:focus-within{background:#fff;border-color:#9989ef;box-shadow:0 0 0 2px #6851df12}
      .shelf-search input{height:34px;background:none;border:0;padding:0;outline:none;width:100%;color:var(--fg);font-size:13px}
      .shelf-search input::placeholder{color:#6c7180}
      .catalog-tools select{font-size:12.5px;height:30px;padding-inline:5px;text-overflow:ellipsis;border-color:var(--border)}
      .page-nav,.actions,.actions button,.tile-head{display:flex;align-items:center}
      .page-nav{gap:2px;font-size:12px;color:var(--secondary);white-space:nowrap;font-variant-numeric:tabular-nums}
      .page-nav span{min-width:42px;text-align:center;line-height:26px}
      .page-nav button{display:grid;place-items:center;width:26px;height:28px;background:none;border:none;padding:0}
      .shelf{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,246px),1fr));gap:12px}
      .component{display:flex;flex-direction:column;gap:9px;padding:12px;border:1px solid var(--border);background:white;border-radius:12px;min-width:0;transition:box-shadow .15s,border-color .15s}
      .component:hover,.component:focus-within{border-color:#cbd0dd;box-shadow:0 2px 10px #28284309}
      .tile-head{justify-content:space-between;gap:6px}
      .tile-head h3,.source{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;margin:0}
      .tile-head h3{font-size:13px;font-weight:600;color:var(--fg)}
      .source{font-size:11px;max-width:46%;color:var(--secondary);flex:none}
      .sample{display:grid;align-content:center;min-height:80px;padding:10px;border-radius:8px;background:#f3f4f8;cursor:grab;overflow:hidden;--accent:#6552d7;--surface:white;--tint:#eae7ff;--line:#dedfea;--radius:9px;--ink:#232634;--muted:#54586a}
      .sample .jx-box{padding:10px}.sample .jimu-alert{margin:0}.sample small{font-size:11px}
      .sample:has(.gx-surface){padding:0;display:block;min-height:0;overflow:hidden}
      .actions{justify-content:space-between;gap:4px;margin-top:auto}
      .actions select{padding:2px 4px;height:28px;font-size:12px;text-overflow:ellipsis;color:#52576a;max-width:100%}
      .actions button{justify-content:center;gap:3px;font-size:12px;font-weight:550;flex:none;padding:4px 8px;line-height:20px;margin-left:auto;background:#f1efff;border:none;color:var(--action)}
      .actions button:hover:not(:disabled){background:var(--action);color:white}
      .no-results{margin:8px auto;padding:24px 6px;font-size:13px;color:var(--secondary);text-align:center;grid-column:1/-1}
      @container(min-width:540px){
        .catalog-tools{grid-template-columns:minmax(235px,1fr) minmax(165px,24%) auto;position:static;background:none;gap:10px}
        .catalog-tools select{font-size:14px;padding:0 10px}
        .shelf-search{grid-column:auto;background:white;border-color:var(--border)}
        .catalog-tools select,.shelf-search{height:41px}
        .shelf-search input{font-size:14px}
        .page-nav{gap:8px;font-size:13px}
        .page-nav button{border:1px solid var(--border);background:white;width:38px;height:38px;border-radius:8px}
        .shelf{grid-template-columns:repeat(auto-fill,minmax(245px,1fr));gap:16px}
        .component{padding:15px;gap:12px}
        .tile-head h3{font-size:15px}.source{font-size:12px}
        .sample{min-height:120px}
        .actions select,.actions button{height:32px;font-size:13px}
      }
      :host(#standaloneShelf) .catalog-tools{background:var(--bg,#f5f6f9)}
      :host(#standaloneShelf) .shelf-search{background:white;border-color:var(--border)}
      @container(max-width:220px){
        .page-nav button{width:22px}
        .page-nav span{min-width:36px}
        .catalog-tools{column-gap:3px}
        .catalog-tools select{padding-inline:3px;font-size:12px}
      }
      @media(max-height:540px){.catalog-tools{position:static}}
    `;
    const tools = document.createElement('div');
    tools.className = 'catalog-tools';
    const icon = root.JimuIcon;
    tools.innerHTML = '<label class="shelf-search">' + icon('search',16) +
      '<input type="search" aria-label="搜索组件" placeholder="搜索名称、作者或标签"></label>' +
      '<select aria-label="按功能分类"></select>' +
      '<div class="page-nav"><button type="button" aria-label="上一页" title="上一页">'+icon('back',16)+'</button>' +
      '<span aria-live="polite"></span><button type="button" aria-label="下一页" title="下一页">'+icon('next',16)+'</button></div>';
    const search = tools.querySelector('input'), filter = tools.querySelector('select');
    const [prev,next] = tools.querySelectorAll('button');
    const status = tools.querySelector('[aria-live]');
    const counts = new Map();
    for (const def of defs) counts.set(def.openSource.group,(counts.get(def.openSource.group)||0)+1);
    filter.add(new Option('全部功能（'+defs.length+'）',''));
    filter.add(new Option('本次导入（'+defs.filter(d=>d.catalog).length+'）','imported'));
    for (const [group,count] of counts) filter.add(new Option(group+'（'+count+'）',group));
    let page = 0;
    const pageSize = 12;
    const shelf = document.createElement('div');
    shelf.className = 'shelf';
    gallery.append(style,tools,shelf);
    function makeCard(def) {
      const card = document.createElement('article');
      card.dataset.component = def.type;
      card.className = 'component';
      card.innerHTML = '<div class="tile-head"><h3></h3><span class="source"></span></div>' +
        '<div class="sample"></div><div class="actions"><select></select>' +
        '<button type="button">'+icon('plus',14)+'放入画布</button></div>';
      const title=card.querySelector('h3'), source=card.querySelector('.source');
      title.textContent = def.label;
      title.title = def.label;
      source.textContent = def.openSource.name;
      source.title = def.openSource.name;
      card.querySelector('select').setAttribute('aria-label',def.label+'样式');
      const preview = card.querySelector('.sample');
      const select = card.querySelector('select');
      for (const [value,label] of def.sampleVariant?.options || []) select.add(new Option(label,value));
      select.hidden = !def.sampleVariant;
      const draw = () => {
        preview.innerHTML = def.render({...def.defaults,variant:select.value},null,'','shelf');
        if (def.catalog) preview.firstElementChild.style.zoom = Math.min(1,160/def.defaults.height);
      };
      select.onchange = draw;
      draw();
      if (root.Board) {
        preview.draggable = true;
        preview.title = '拖到构图或图板';
        preview.ondragstart = event => {
          event.dataTransfer.setData('text/modui',def.type);
          event.dataTransfer.setData('text/modui-variant',select.value);
          event.dataTransfer.effectAllowed = 'copy';
        };
      } else preview.style.cursor = 'default';
      card.querySelector(':scope > .actions > button').onclick = () => insert(def.type,select.value);
      return card;
    }
    function refresh(reset) {
      if (reset) page=0;
      const words=search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      const matches=defs.filter(def => {
        if (filter.value==='imported' ? !def.catalog : filter.value && def.openSource.group!==filter.value) return false;
        const info=(def.label+' '+def.desc+' '+def.openSource.name+' '+def.openSource.group).toLowerCase();
        return words.every(word=>info.includes(word));
      });
      const pages=Math.max(1,Math.ceil(matches.length/pageSize));
      page=Math.min(Math.max(0,page),pages-1);
      shelf.replaceChildren(...matches.slice(page*pageSize,(page+1)*pageSize).map(makeCard));
      status.textContent=matches.length ? (page+1)+' / '+pages : '0 / 0';
      status.setAttribute('aria-label', matches.length+' 项，第 '+(matches.length?page+1:0)+' 页，共 '+(matches.length?pages:0)+' 页');
      status.title=matches.length+' 个组件';
      if (!matches.length) {
        const tip=document.createElement('p');
        tip.className='no-results';
        tip.setAttribute('role','status');
        tip.textContent='没有匹配的组件，请试试其他关键词或分类。';
        shelf.append(tip);
      }
      if (panel && panel.scrollTop > 0) panel.scrollTop=0;
      prev.disabled=page===0;
      next.disabled=page+1>=pages;
    }
    search.oninput=filter.onchange=()=>refresh(true);
    prev.onclick=()=>{page--;refresh(false);};
    next.onclick=()=>{page++;refresh(false);};
    const panel = host.closest('#openPanel');
    root.WheelPages.bind(panel || host, tools.querySelector('.page-nav'), {viewport:panel || document.scrollingElement});
    refresh(true);
  }
  root.OpenShelf = {mount};
})(window);
