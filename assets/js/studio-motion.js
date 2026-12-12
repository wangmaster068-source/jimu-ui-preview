(function(root) {
  'use strict';
  const {data,licenses}=MotionData;
  const all=Object.keys(data);
  const clamp=(v,min,max,initial)=>Number.isFinite(+v)?Math.max(min,Math.min(max,Math.round(+v))):initial;
  function normalize(value) {
    if(!value || !all.includes(value.id)) return null;
    return {id:value.id,duration:clamp(value.duration,150,5000,data[value.id].duration),
      delay:clamp(value.delay,0,5000,0),trigger:['load','hover','loop'].includes(value.trigger)?value.trigger:'load'};
  }
  const token=v=>[v.id,v.duration,v.delay,v.trigger].join('-');
  function mark(html,node) {
    const v=normalize(node.params?.studioMotion);
    if(!v || !html) return html;
    return html.replace(/^(\s*<[a-z][\w-]*)\b/i,'$1 data-jm="'+token(v)+'"');
  }
  function frames(id) { return '@keyframes jm-'+id+'{'+data[id].body+'}'; }
  function animation(v,one=false) {
    const repeat=one?'1':v.trigger==='loop'?'infinite alternate':'1';
    return 'jm-'+v.id+' '+v.duration+'ms '+data[v.id].easing+' '+v.delay+'ms '+repeat+' backwards';
  }
  function css(state,board) {
    const effects=new Map();
    for(const n of state.nodes) {
      const v=normalize(n.params?.studioMotion);
      if(v) effects.set(token(v),v);
    }
    if(!effects.size) return '';
    const ids=new Set(),sources=new Set(),rules=[];
    for(const [key,v] of effects) {
      ids.add(v.id); sources.add(data[v.id].source);
      const selector='[data-jm="'+key+'"]';
      const trigger=board?'.jm-replay':v.trigger==='hover'?':is(:hover,:focus-visible,:focus-within)':'';
      rules.push(selector+trigger+'{animation:'+animation(v,board)+'!important}');
    }
    const notices=Array.from(sources,k=>k+'\n'+licenses[k]).join('\n').replace(/\*\//g,'* /');
    return '\n/* '+notices+' */\n'+Array.from(ids,frames).join('\n')+
      '@media screen and (prefers-reduced-motion:no-preference){'+rules.join('\n')+'}';
  }
  const sampleCSS=all.map(frames).join('\n')+
    '.jm-tile{display:grid;place-items:center;gap:8px;padding:10px 3px;overflow:hidden;min-width:0;background:#f6f8fc;color:#263850;border:1px solid #dde4ef;border-radius:10px;cursor:pointer;font:12px system-ui}'+
    '.jm-tile i,.jm-stage i{display:block;width:28px;height:28px;border-radius:9px;background:linear-gradient(145deg,#8398ff,#3555cb);box-shadow:inset 0 0 0 1px #334dc533;position:relative}'+
    '.jm-tile i:after,.jm-stage i:after{content:"";position:absolute;inset:6px 6px auto auto;border-radius:50%;width:7px;height:7px;background:white}'+
    '@media(prefers-reduced-motion:no-preference){.jm-tile:is(:hover,:focus-visible) i,.jm-stage.play i{animation:var(--jm-demo)}}';
  const demo=(id,v)=>'<i aria-hidden="true" style="--jm-demo:'+animation(v||{id,duration:data[id].duration,delay:0},true)+'"></i>';
  const tile=id=>'<button type="button" class="jm-tile" data-motion="'+id+'" title="'+data[id].name+' · '+(data[id].source==='motion'?'Motion':'Animate.css')+'">'+demo(id)+'<span>'+data[id].name+'</span></button>';
  function spec(showAll) {
    const ids=showAll?all:['spring0','spring4','spring10','spring20','bounce','rubberBand','heartBeat','rollIn'];
    return '<section class="spec-sec"><h2>开源动效 · '+all.length+' 款</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px">'+ids.map(tile).join('')+'</div></section>';
  }
  function targets() {
    return Store.selectedNodes().filter(n=>n.type!=='page' && UI.get(n.type) && !UI.get(n.type).styleSource);
  }
  let requested='';
  function show(id) {
    requested=all.includes(id)?id:'';
    StudioTools.open('motion');
  }
  function mount(host,insert,draggable) {
    const nodes=targets();
    const pending=host._motionDraft;
    host._motionDraft=null;
    const old=normalize(nodes[0]?.params?.studioMotion);
    let current=requested||pending?.id||old?.id||'spring0';
    let page=0;
    host.innerHTML='<div class="jm-tools"><div class="jm-target"></div><div class="jm-stage"></div>'+
      '<div class="jm-line"><label>触发<select id="jmTrigger"><option value="load">进入页面</option><option value="hover">鼠标悬停</option><option value="loop">循环往返</option></select></label>'+
      '<label>时长 ms<input id="jmDuration" type="number" min="150" max="5000" step="50"></label><label>延迟 ms<input id="jmDelay" type="number" min="0" max="5000" step="50"></label></div>'+
      '<div class="jm-actions"><button id="jmApply">应用到选中</button><button id="jmInsert">插入示例</button><button id="jmRemove">移除</button></div>'+
      '<div class="jm-line"><input id="jmFind" type="search" aria-label="搜索动效" placeholder="搜索动效"><select id="jmGroup" aria-label="动效分类"><option value="">全部分类</option>'+
      ['弹簧','交互','入场','强调'].map(g=>'<option>'+g+'</option>').join('')+'</select></div>'+
      '<div class="jm-grid"></div><div class="studio-pager"></div><p class="studio-note">悬停试播，点击选择。可拖入图板创建示例。</p>'+
      '<div class="jm-credits"><a target="_blank" rel="noopener" href="https://motion.dev/docs/spring">Motion 15.0.1</a> · MIT · 32 款<br>'+
      '<a target="_blank" rel="noopener" href="https://github.com/animate-css/animate.css/tree/v3.7.2">Animate.css 3.7.2</a> · MIT · 40 款</div></div>';
    requested='';
    const q=s=>host.querySelector(s);
    const duration=q('#jmDuration'),delay=q('#jmDelay'),trigger=q('#jmTrigger'),grid=q('.jm-grid'),stage=q('.jm-stage');
    duration.value=pending?.duration??(old?.id===current?old.duration:data[current].duration);
    delay.value=pending?.delay??old?.delay??0;
    trigger.value=pending?.trigger||old?.trigger||'load';
    const config=(id=current)=>normalize({id,duration:id===current?duration.value:data[id].duration,delay:delay.value,trigger:trigger.value});
    const params=id=>({shape:'star',color:'#4a62df',size:84,studioMotion:config(id)});
    q('.jm-target').textContent=nodes.length?'已选 '+(nodes.length===1?UI.get(nodes[0].type).label:nodes.length+' 个模块'):'选择图板模块，或插入动效示例';
    q('#jmApply').disabled=!nodes.length;
    q('#jmRemove').disabled=!nodes.some(n=>normalize(n.params.studioMotion));
    function play() {
      const v=config();
      duration.value=v.duration;delay.value=v.delay;
      stage.classList.remove('play');
      stage.innerHTML='<div>'+demo(current,v)+'</div><strong>'+data[current].name+'</strong><button type="button">重播</button>';
      stage.querySelector('button').onclick=play;
      void stage.offsetWidth;
      stage.classList.add('play');
    }
    function update() { play(); host._motionDraft=config(); }
    for(const control of [duration,delay,trigger]) control.onchange=update;
    function apply(remove) {
      const live=targets();
      if(!live.length) return;
      const v=config();
      host._motionDraft=null;
      Store.commit(()=>{for(const node of live) {
        if(remove) delete node.params.studioMotion;
        else node.params.studioMotion={...v};
      }});
      if(document.querySelector('.app').dataset.mode==='graph') Workspace.setMode('board');
      Board.setView('design');
      Board.render();
      if(!remove) Board.replayMotion(live.map(n=>n.id));
      q('#jmRemove').disabled=remove;
      App.toast(remove?'已移除动效':'已应用「'+data[current].name+'」');
    }
    q('#jmApply').onclick=()=>apply(false);
    q('#jmRemove').onclick=()=>apply(true);
    q('#jmInsert').onclick=()=>insert('studioShape',params(current));
    const search=q('#jmFind'),group=q('#jmGroup'),pager=q('.studio-pager');
    function draw() {
      const term=search.value.trim().toLowerCase();
      const ids=all.filter(id=>(!group.value||data[id].category===group.value)&&
        (id+' '+data[id].name+' '+data[id].source).toLowerCase().includes(term));
      const count=Math.max(1,Math.ceil(ids.length/12));
      page=Math.max(0,Math.min(count-1,page));
      grid.innerHTML=ids.slice(page*12,page*12+12).map(tile).join('')||'暂无匹配动效';
      for(const b of grid.children) {
        const id=b.dataset.motion;
        b.setAttribute('aria-pressed',String(id===current));
        b.onclick=()=>{
          current=id; duration.value=data[id].duration;
          for(const other of grid.children) other.setAttribute('aria-pressed',String(other===b));
          update();
        };
        draggable(b,'studioShape',()=>params(id));
      }
      pager.innerHTML='<button>上一页</button><span>'+ids.length+' 项 · '+(page+1)+' / '+count+'</span><button>下一页</button>';
      pager.firstChild.disabled=!page;pager.lastChild.disabled=page+1===count;
      pager.firstChild.onclick=()=>{page--;draw();};
      pager.lastChild.onclick=()=>{page++;draw();};
    }
    search.oninput=group.onchange=()=>{page=0;draw();};
    page=Math.floor(all.indexOf(current)/12);
    draw();play();
    WheelPages.bind(host,pager);
  }
  root.StudioMotion={mark,css,spec,show,mount,sampleCSS};
})(window);
