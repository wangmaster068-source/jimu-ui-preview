(function (root) {
  'use strict';
  const defs = root.UI.LIST.filter(def => def.openSource);
  function mount(host, insert) {
    const gallery = host.attachShadow({mode:'open'});
    const style = document.createElement('style');
    style.textContent = root.Render.baseCss + `
      :host{display:block;color:#243750;font:14px/1.5 system-ui,"Microsoft YaHei",sans-serif}
      .shelf{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:12px}
      article{display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid #d5dfed;background:white;border-radius:10px;min-width:0}
      h3{font-size:15px;margin:0}.source{font-size:12px;color:#556983}
      .sample{display:grid;align-content:center;min-height:86px;padding:10px;border-radius:7px;background:#edf2fa;cursor:grab;overflow:hidden;--accent:#346ec8;--surface:white;--tint:#e8effb;--line:#d4deef;--radius:9px;--ink:#203650;--muted:#526782}
      .sample .jx-box{padding:10px}.sample .jimu-alert{margin:0}.sample small{font-size:11px}
      .actions{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-top:auto}
      select,button{font:inherit;border-radius:5px;padding:5px 7px}
      select{min-width:0;max-width:100%;color:#263d5a;background:white;border:1px solid #c5d3e6}
      button{background:#264f96;color:white;border:0;cursor:pointer}button:hover{background:#1e407b}
      :focus-visible{outline:2px solid #346acb;outline-offset:2px}
    `;
    style.textContent += `
      .catalog-tools{display:grid;gap:6px;margin:0 0 10px}.catalog-tools input{min-width:0;width:100%;font:inherit;border:1px solid #c5d3e6;border-radius:6px;padding:6px}
      .page-nav{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.page-nav span{font-size:12px;color:#52647a;margin-right:auto}.page-nav button{padding:3px 6px}.page-nav button:disabled{opacity:.4}
      article h3,article .source{overflow-wrap:anywhere}.sample:has(.gx-surface){padding:0;display:block;min-height:0;overflow:hidden}
    `;
    const tools = document.createElement('div');
    tools.className = 'catalog-tools';
    tools.innerHTML = '<input type="search" aria-label="搜索组件" placeholder="搜索名称、作者或标签"><select aria-label="按功能分类"></select>' +
      '<div class="page-nav"><span aria-live="polite"></span><button type="button" aria-label="上一页">上一页</button><button type="button" aria-label="下一页">下一页</button></div>';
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
      card.innerHTML = '<h3>' + def.label + '</h3><div class="source">' + def.openSource.name +
        '</div><div class="sample"></div><div class="actions"><select aria-label="' + def.label +
        '样式"></select><button type="button">放入画布</button></div>';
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
      status.textContent=matches.length ? matches.length+' 项 · '+(page+1)+' / '+pages : '没有匹配的组件';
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
