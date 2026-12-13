(function(root){
  'use strict';
  const {sources,shape,shapes,fonts,models,model,mesh}=StudioModel;
  const esc=UI.esc, by=id=>document.getElementById(id);
  const names={shape:'图形',asset:'素材',motion:'动效',type:'艺术字',model:'三维',emoji:'Emoji',layout:'排版'};
  let active='',host,search='',filter='',page=0,selectedId='',drawPoints=[];
  const button=(text,click,cls='')=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;b.onclick=click;return b};
  const selected=()=>Store.node(selectedId)||Store.selectedNodes()[0];
  const options=arr=>arr.map(([v,n])=>'<option value="'+esc(String(v))+'">'+esc(String(n))+'</option>').join('');
  function message(t){root.App.toast(t)}
  let dragged = null;
  function draggable(button, type, params) {
    button.draggable = true;
    button.ondragstart = event => {
      dragged = {type, params:params()};
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData('text/jimu-studio', type);
    };
    button.ondragend = () => { dragged = null; };
  }
  function insert(type,params){
    const node=Board.insertModule(type,params);
    if(!node)return;
    selectedId=node.id;Board.setView('design');
    if(matchMedia('(max-width:900px)').matches){Workspace.panel('library',false);close();}

  }
  function open(k,id){
    if(!names[k])return;
    if(matchMedia('(max-width:900px)').matches) Workspace.panel('library',false);
    const changed=active!==k;
    if(changed) by('studioContent')._motionDraft=null;
    active=k;selectedId=id||Store.selectedNodes()[0]?.id||'';
    if(changed){search='';filter='';page=0}
    by('studioDrawer').hidden=false;by('studioTitle').textContent=names[k];
    document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===k)));
    render();by('studioClose').focus();
  }
  function close(){const prior=active;active='';by('studioDrawer').hidden=true;const btn=document.querySelector('[data-tool="'+prior+'"]');if(btn){btn.setAttribute('aria-pressed','false');btn.focus()}}
  function catalogue(emoji){
    const E=root.StudioEmoji;
    const groups=emoji?E.groups.map((g,i)=>[String(i),g]):sources.map(s=>[s.id,s.name]);
    host.innerHTML='<div class="studio-find"><input type="search" aria-label="搜索素材" placeholder="'+(emoji?'中文、英文或 Emoji':'搜索项目或图样')+'"><select aria-label="素材分类"><option value="">全部'+(emoji?'分类':'项目')+'</option>'+options(groups)+'</select></div><p class="studio-count"></p><div class="studio-cards"></div><div class="studio-pager"></div>';
    const input=host.querySelector('input'),sel=host.querySelector('select');input.value=search;sel.value=filter;
    if(!emoji) host.prepend(button('▷ 开源动效 · '+Object.keys(MotionData.data).length+' 款',()=>open('motion'),'studio-link'));
    const rows=emoji?E.items.map(([g,zh,en,i])=>({name:zh,sub:en,id:String(i),symbol:g})):
      sources.flatMap(s=>s.items.map(it=>({id:s.id,name:it.label||it.name,sub:s.name+' '+it.name,asset:it,source:s})));
    function draw(){
      const q=search.trim().toLowerCase();
      const list=rows.filter(v=>(!filter||v.id===filter)&&(!q||(v.name+' '+v.sub+' '+(v.symbol||'')).toLowerCase().includes(q)));
      const size=emoji?48:12,count=Math.max(1,Math.ceil(list.length/size));page=Math.min(page,count-1);
      const grid=host.querySelector('.studio-cards');grid.replaceChildren();grid.classList.toggle('emoji',emoji);
      host.querySelector('.studio-count').textContent=(emoji?'Unicode '+E.version+' · ':'')+list.length+' 项';
      for(const row of list.slice(page*size,(page+1)*size)){
        const wrap=document.createElement('div');wrap.className='studio-item';
        const type = emoji ? 'studioEmoji' : 'studioAsset';
        const params = () => emoji ? {glyph:row.symbol} : {source:row.id,item:row.asset.name};
        const b = button('', () => insert(type,params()));
        b.title = '点击或拖入图板 · ' + row.name;
        draggable(b, type, params);
        if(emoji)b.textContent=row.symbol;else b.innerHTML=row.asset.svg+'<span>'+esc(row.name)+'</span>';
        b.setAttribute('aria-label',b.title);wrap.append(b);
        if(!emoji){const s=row.source,l=document.createElement('a');l.href=s.url;l.target='_blank';l.rel='noopener';l.textContent=s.name;const lic=l.cloneNode();lic.href=s.licenseUrl;lic.textContent=s.license;wrap.append(l,lic)}
        grid.append(wrap);
      }
      const pager=host.querySelector('.studio-pager'),prev=button('上一页',()=>{page--;draw()}),next=button('下一页',()=>{page++;draw()});prev.disabled=page===0;next.disabled=page+1>=count;
      pager.replaceChildren(prev,document.createTextNode((page+1)+' / '+count),next);
    }
    input.oninput=()=>{search=input.value;page=0;draw()};sel.onchange=()=>{filter=sel.value;page=0;draw()};draw();
    root.WheelPages.bind(host,host.querySelector('.studio-pager'));
  }
  function shapesPanel(){
    host.innerHTML='<div class="studio-presets"></div><label>填充或线条颜色<input id="studioColor" type="color" value="#496ab5"></label><label>自由绘制<canvas id="studioDraw" width="220" height="160" aria-label="自由绘制单条路径"></canvas></label>';
    const color=by('studioColor'),grid=host.firstElementChild;
    for(const [k,v] of Object.entries(shapes).filter(([k])=>k!=='ink')){
      const b=button('',()=>insert('studioShape',{shape:k,color:color.value}));b.setAttribute('aria-label',v);b.innerHTML=shape({shape:k,size:32,color:'#496ab5'})+'<span>'+v+'</span>';grid.append(b);
      draggable(b, 'studioShape', () => ({shape:k,color:color.value}));
    }
    const c = by('studioDraw'), ctx = c.getContext('2d');
    drawPoints = [];
    function point(event) {
      const rect = c.getBoundingClientRect();
      const coord = n => Math.round(Math.max(0, Math.min(1, n)) * 10000) / 100;
      return [coord((event.clientX - rect.left) / rect.width), coord((event.clientY - rect.top) / rect.height)];
    }
    function stroke(points) {
      if (!points.length) return;
      ctx.beginPath();
      ctx.moveTo(points[0][0] * 2.2, points[0][1] * 1.6);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0] * 2.2, points[i][1] * 1.6);
      ctx.stroke();
    }
    function resizeDrawing() {
      const width = Math.round(c.clientWidth * devicePixelRatio);
      const height = Math.round(c.clientHeight * devicePixelRatio);
      if (!width || !height || (width === c.width && height === c.height)) return;
      const ink = ctx.strokeStyle;
      c.width = width;
      c.height = height;
      ctx.setTransform(width / 220, 0, 0, height / 160, 0, 0);
      ctx.lineWidth = 3;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.strokeStyle = ink;
      stroke(drawPoints);
    }
    c.style.aspectRatio = '220 / 160';
    resizeDrawing();
    const observer = new ResizeObserver(() => {
      if (!c.isConnected) observer.disconnect();
      else resizeDrawing();
    });
    observer.observe(c, {box:'device-pixel-content-box'});
    c.onpointerdown = event => {
      resizeDrawing();
      c.setPointerCapture(event.pointerId);
      drawPoints = [point(event)];
      ctx.clearRect(0, 0, 220, 160);
      ctx.strokeStyle = color.value;
      ctx.lineWidth = 3;
      ctx.lineJoin = ctx.lineCap = 'round';
    };
    c.onpointermove = event => {
      if (!c.hasPointerCapture(event.pointerId) || drawPoints.length >= 512) return;
      drawPoints.push(point(event));
      stroke(drawPoints.slice(-2));
    };
    host.append(button('插入手绘线条',()=>{if(drawPoints.length<2)return message('先在上方画一条线');insert('studioShape',{shape:'ink',points:drawPoints.map(p=>p.join(',')).join(' '),color:color.value})},'studio-primary'));
  }
  function lettering(){
    host.innerHTML='<label>文字<textarea id="artText" maxlength="300">设计从这里开始</textarea></label><label>字体<select id="artFont">'+options(fonts.map(f=>[f.id,f.name]))+'</select></label><label>效果<select id="artFx">'+options(Object.entries(StudioModel.artEffects))+'</select></label><label>颜色<input id="artColor" type="color" value="#496ab5"></label><div class="studio-example"></div><p class="studio-note"></p>';
    const ge=()=>({text:by('artText').value,font:by('artFont').value,effect:by('artFx').value,color:by('artColor').value});
    function preview(){host.querySelector('.studio-example').innerHTML=UI.get('studioLetter').render({...ge(),size:32});const f=fonts.find(x=>x.id===ge().font);host.querySelector('.studio-note').textContent=f?f.coverage+' · '+f.license:''}
    host.oninput=preview;preview();host.append(button('插入艺术字',()=>insert('studioLetter',ge()),'studio-primary'));
  }
  function modelling(){
    host.innerHTML='<label>基础几何体<select id="meshType">'+options(Object.entries(models))+'</select></label><div class="studio-example"></div><label>水平旋转<input id="meshYaw" type="range" min="-180" max="180" value="28"></label><label>深度<input id="meshDepth" type="range" min="20" max="160" value="85"></label><label>颜色<input id="meshColor" type="color" value="#6988be"></label>';
    const p=()=>({model:by('meshType').value,yaw:Number(by('meshYaw').value),depth:Number(by('meshDepth').value),color:by('meshColor').value});
    const draw=()=>{host.querySelector('.studio-example').innerHTML=model(p())};host.oninput=draw;draw();
    host.append(button('插入模型',()=>insert('studioMesh',p()),'studio-primary'),button('导出当前模型 OBJ',()=>{const m=mesh(p());root.Export.saveBlob(new Blob([['# Jimu UI OBJ',...m.verts.map(v=>'v '+v.join(' ')),...m.faces.map(f=>'f '+f.map(i=>i+1).join(' '))].join('\n')]),'geometry.obj')}));
  }
  function layout(){
    const n=selected();if(!n){host.textContent='请先点选一个模块，再调整尺寸与排版。';return}
    const l=n.params.studioLayout||{},isParent=UI.get(n.type)?.ports.out.some(p=>p.kind==='mount');
    host.innerHTML='<strong>'+esc(UI.get(n.type)?.label||n.type)+'</strong><label>宽度（px，留空随内容）<input id="nodeWidth" type="number" min="16" max="4000"></label><label>高度（px，留空随内容）<input id="nodeHeight" type="number" min="16" max="4000"></label><label class="studio-check"><input id="nodeAdaptive" type="checkbox"> 按图板宽度自适应</label>';
    host.insertAdjacentHTML('beforeend','<label class="studio-check"><input id="nodeFree" type="checkbox"> 在图板自由拖动位置</label>');
    by('nodeFree').checked=n.type !== 'page' && l.free !== false;
    by('nodeFree').closest('label').hidden=n.type==='page';
    by('nodeWidth').value=(l.placed && l.adaptive && Board.placement(n.id)?.width)||l.width||'';by('nodeHeight').value=l.height||'';by('nodeAdaptive').checked=l.adaptive!==false;
    if(isParent){
      host.insertAdjacentHTML('beforeend','<label>子元素排列<select id="nodeDir">'+options([['','沿用模块布局'],['row','横向换行'],['column','纵向'],['grid','自适应网格']])+'</select></label><label>子元素间距（px）<input type="number" min="0" max="96" id="nodeGap"></label>');
      by('nodeDir').value=l.direction||'';by('nodeGap').value=l.gap??16;
      
      host.append(button('快速排版建议',()=>{const list=Store.childrenOf(n.id);if(!list.length)return message('该容器还没有子元素');const p=StudioLayout.recommend(list);by('nodeDir').value=p.direction;by('nodeGap').value=p.gap;message('已按 '+list.length+' 个子元素生成建议，点击应用即可保存')}));
    }
    host.append(button('应用到选中模块',()=>{
      for(const field of host.querySelectorAll('input[type=number]'))if(!field.reportValidity())return;
      const adaptive=by('nodeAdaptive').checked;
      const width=Number(by('nodeWidth').value)||(!adaptive?Math.round(Board.blockSize(n.id)?.width||320):0);
      StudioLayout.patch(n,{width,height:Number(by('nodeHeight').value),adaptive,free:by('nodeFree').checked,...(isParent?{direction:by('nodeDir').value,gap:Number(by('nodeGap').value)}:{})});message('模块布局已更新');
    },'studio-primary'));
  }
  function render(){host=by('studioContent');host.oninput=null;host.replaceChildren();if(active==='motion')StudioMotion.mount(host,insert,draggable);else if(active==='asset'||active==='emoji')catalogue(active==='emoji');else if(active==='shape')shapesPanel();else if(active==='type')lettering();else if(active==='model')modelling();else if(active==='layout')layout()}
  function background(){
    const bg=Store.state.meta.background||{},el=by('bgPanel');
    el.querySelector('[data-bg-name]').textContent=bg.name||'尚未导入背景文件';
    by('bgEffect').value=bg.effect||'none';by('bgFit').value=bg.fit||'cover';by('bgDuration').value=bg.seconds||12;
  }
  function init(){
    for(const [k,v] of Object.entries(names)){const b=button('',()=>active===k?close():open(k));b.dataset.tool=k;b.title=v;b.innerHTML=root.JimuIcon(k,21)+'<span>'+v+'</span>';by('studioRail').append(b)}
    by('studioClose').innerHTML=root.JimuIcon('close');by('studioClose').onclick=close;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active)close()});
    document.querySelectorAll('[data-open-studio]').forEach(b=>b.onclick=()=>open(b.dataset.openStudio));
    by('bgFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f)try{await StudioMedia.applyFile(f);message('背景已导入')}catch(err){message(err.message)}};
    for(const [id,key] of [['bgFit','fit'],['bgEffect','effect'],['bgDuration','seconds']])by(id).onchange=()=>Store.commit(()=>{Store.state.meta.background={...Store.state.meta.background,[key]:by(id).value}});
    by('bgRemove').onclick=()=>Store.commit(()=>{delete Store.state.meta.background});
    Store.on('select',()=>{selectedId=Store.selectedNodes()[0]?.id||'';if(active==='layout'||active==='motion')render()});Store.on('change',background);background();
    const motionStyle=document.createElement('style');motionStyle.textContent=StudioMotion.sampleCSS;document.head.append(motionStyle);
    const style=document.createElement('style');style.textContent=root.StudioFonts?.css||'';document.head.append(style);
    let loadedId;
    function loadBackground(){
      const bg=Store.state.meta.background;
      if(loadedId===bg?.id)return;
      loadedId=bg?.id;
      StudioMedia.hydrate(bg).then(()=>{Board.schedule();root.Panels.Preview.schedule()}).catch(e=>message(e.message));
    }
    Store.on('change',loadBackground);loadBackground();
  }
  root.StudioTools={init,open,draggedItem:()=>dragged};
})(window);
