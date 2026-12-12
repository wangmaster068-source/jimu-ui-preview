(function () {
  'use strict';
  const {entries,generated,licenses} = DesignTemplates;
  const dialog = document.createElement('dialog');
  dialog.id = 'designCenter';
  dialog.setAttribute('aria-label','模板广场');
  dialog.innerHTML = `
    <header><strong>模板广场</strong>
      <button id="exitCenter" aria-label="关闭设计窗口">×</button></header>
    <section id="market">
      <nav><div id="marketFilters"></div><input id="lookUp" type="search" placeholder="查找模板或插件" aria-label="查找模板或插件"></nav>
      <p id="marketNote"></p><div id="marketGrid"></div>
    </section>
    <section id="detail" hidden><nav><button id="backMarket">返回广场</button><strong id="detailTitle"></strong>
      <button class="primary" id="useDetail">插入图板</button></nav>
      <div id="detailPreview"></div><details id="attribution"><summary>来源与许可</summary><a target="_blank" rel="noopener"></a> <a id="dataSource" target="_blank" rel="noopener"></a><pre></pre></details>
    </section>`;
  document.body.append(dialog);
  const by = id => document.getElementById(id);
  const button = (label,fn) => {
    const el = document.createElement('button');
    el.textContent = label;
    el.onclick = fn;
    return el;
  };
  const observers = new Map();
  function release(host) {
    for (const [node,observer] of observers) {
      if (host.contains(node)) { observer.disconnect(); observers.delete(node); }
    }
    host.replaceChildren();
  }
  function spec(entry) {
    if (entry.region === '功能插件') return entry.blocks[0];
    return {type:'section',params:{templateLicense:entry.license,templateAccent:entry.accent,
      gap:entry.gap ?? 20,bg:'none',pad:12},children:entry.blocks};
  }
  function preview(host,entry,small=false) {
    release(host);
    const doc = {...Store.buildGroup(spec(entry)),theme:{preset:'morning'},meta:{}};
    const result = Render.boardDoc(doc);
    const frame = document.createElement('div');
    frame.className = 'design-frame';
    const shadow = frame.attachShadow({mode:'open'});
    const width = entry.region === '功能插件' ? 480 : 1040;
    shadow.innerHTML = '<style>'+result.css+'.pv-root{padding:20px}.pv-page{padding:0!important}</style>'+result.html;
    const paper = shadow.querySelector('.pv-root');
    paper.style.width = width + 'px';
    if (small) frame.inert = true;
    host.append(frame);
    const observer = new ResizeObserver(() => {
      if (frame.clientWidth) paper.style.zoom = Math.min(1,frame.clientWidth / width);
    });
    observer.observe(frame);
    observers.set(frame,observer);
  }
  function show(view) {
    if (!dialog.open) dialog.showModal();
    by('market').hidden = view !== 'market';
    by('detail').hidden = view !== 'detail';
    if (view === 'market') draw();
  }

  function insert(entry) {
    if (dialog.open) dialog.close();
    Workspace.setMode('board');
    Board.setView('design');
    Board.render();
    const page = Store.state.nodes.find(n=>n.type==='page');
    const rootSpec = spec(entry);
    const basis = Board.paperWidth();
    let bottom = 0;
    for (const n of Store.state.nodes) {
      const pos = Board.placement(n.id);
      if (pos) bottom = Math.max(bottom, pos.y + Board.blockSize(n.id).height);
    }
    const width = Math.min(entry.region === '功能插件' ? 440 : 1080,basis-32);
    const layout = {placed:true,free:true,adaptive:true,basis,width,x:Math.round((basis-width)/2),y:Math.ceil(bottom)+24};
    const top = Store.state.nodes.reduce((v,n)=>Math.max(v,n.y+180),0);
    const group = Store.buildGroup(rootSpec,page,top);
    group.nodes[0].params.studioLayout = layout;
    Store.commit(()=>{
      Store.state.nodes.push(...group.nodes);
      Store.state.edges.push(...group.edges);
    });
    Store.select([group.nodes[0].id]);
    Board.reveal(group.nodes[0].id);
    App.toast('已插入'+entry.name+'，可撤销');
  }

  let filter = '全部';
  for (const label of ['全部','下载热门','国内','海外','功能插件']) {
    by('marketFilters').append(button(label,()=>{filter=label;draw();}));
  }
  function draw() {
    const host = by('marketGrid');
    release(host);
    const query = by('lookUp').value.trim().toLowerCase();
    for (const el of by('marketFilters').children) el.setAttribute('aria-pressed',String(el.textContent===filter));
    by('marketNote').textContent = ['全部','下载热门'].includes(filter) ?
      '下载热门取自 AdminLTE 与 Start Bootstrap 的 24 个网页模板包，按 npm 周下载量选取前 7 名（2026.11.30 – 12.06）。' : '';
    for (const entry of entries) {
      if (filter === '下载热门' ? !entry.downloads : filter !== '全部' && entry.region !== filter) continue;
      if (!(entry.name+entry.author+entry.region+(entry.package || '')).toLowerCase().includes(query)) continue;
      const card = document.createElement('article');
      const cover = button('',()=>detail(entry));
      cover.className = 'design-cover';
      cover.setAttribute('aria-label','预览'+entry.name);
      const name = document.createElement('strong');
      name.textContent = entry.name;
      const source = document.createElement('small');
      source.textContent = entry.downloads ? entry.author+' · 周下载 '+entry.downloads.toLocaleString('zh-CN') : entry.author + (entry.license ? ' · MIT 改编' : ' · 交互插件');
      const add = button('插入',()=>insert(entry));
      card.append(cover,name,source,add);
      host.append(card);
      preview(cover,entry,true);
    }
    if (!host.children.length) host.textContent = '没有匹配的模板，请换个关键词。';
  }
  function detail(entry) {
    show('detail');
    by('detailTitle').textContent = entry.name;
    by('useDetail').onclick = ()=>insert(entry);
    const credit = by('attribution');
    credit.hidden = !entry.url;
    credit.open = false;
    credit.querySelector('a').textContent = entry.author+' · 原项目';
    credit.querySelector('a').href = entry.url || '';
    const data = by('dataSource');
    data.hidden = !entry.package;
    if (entry.package) {
      data.textContent = ' · npm 下载统计（'+entry.package+'）';
      data.href = 'https://api.npmjs.org/downloads/point/2026-11-30:2026-12-06/'+entry.package;
    }
    credit.querySelector('pre').textContent = licenses[entry.license] || '';
    preview(by('detailPreview'),entry);
  }
  by('lookUp').oninput = draw;
  by('openMarket').onclick = by('backMarket').onclick = ()=>show('market');
  by('exitCenter').onclick = ()=>dialog.close();
  dialog.onclose = ()=>{ release(by('marketGrid')); release(by('detailPreview')); };

})();
