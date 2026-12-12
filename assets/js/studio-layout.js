(function(root){
  'use strict';
  const num=(n,max)=>Math.max(0,Math.min(max,Math.round(Number(n)||0)));
  function sized(html,node){
    const l=node.params?.studioLayout;if(!l||!html)return html;
    const w=num(l.width,4000),h=num(l.height,4000);
    if (l.placed && l.free && node.type !== 'page') {
      const basis = num(l.basis, 4000) || 1440;
      const x = num(l.x, basis);
      const y = num(l.y, 100000);
      const width = w || 280;
      const left = l.adaptive ? (100 * x / basis) + '%' : x + 'px';
      const size = l.adaptive ? 'min(' + width + 'px,' + (100 * Math.min(width, basis - x) / basis) + '%)' : width + 'px';
      const height = h ? 'height:' + h + 'px;overflow:auto;' : '';
      const style = 'grid-area:1/1;place-self:start;z-index:1;min-width:0;margin-top:' + y +
        'px;margin-left:' + left + ';width:' + size + ';' + height;
      return '<div class="studio-size studio-placed" style="' + style + '">' + html + '</div>';
    }
    if(!w&&!h&&l.adaptive!==false&&!l.free)return html;
    const width=w?(l.adaptive===false?w+'px':'min(100%, '+w+'px)'):'auto';
    const offset=v=>Math.max(-4000,Math.min(4000,Number(v)||0));
    const shift=l.free?'position:relative;left:'+offset(l.dx)+'px;top:'+offset(l.dy)+'px;':'';
    return '<div class="studio-size" style="width:'+width+';'+shift+(h?'height:'+h+'px;overflow:auto;':'')+(l.adaptive===false?'flex:none;':'min-width:0;max-width:100%;')+'">'+html+'</div>';
  }
  function children(html,node){
    const l=node.params?.studioLayout;
    if(!html||!['row','column','grid'].includes(l?.direction))return html;
    const style=l.direction==='grid'?'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,'+Math.max(120,num(l.track||240,800))+'px),1fr))':'display:flex;flex-direction:'+l.direction+';flex-wrap:wrap';
    return '<div class="studio-flow" style="width:100%;align-items:flex-start;gap:'+num(l.gap??16,96)+'px;'+style+'">'+html+'</div>';
  }
  // A nearest-neighbour classifier over labelled example layouts. Features are the
  // proportions of controls, cards and prose, plus a normalised child count.
  const examples=[
    [[1,0,0,.4],'row'],[[.7,.1,.2,.6],'row'],[[.6,0,.4,.2],'row'],
    [[0,1,0,.5],'grid'],[[.1,.7,.2,.9],'grid'],[[.3,.6,.1,.6],'grid'],
    [[0,0,1,.4],'column'],[[.1,.1,.8,.9],'column'],[[.2,.3,.5,.3],'column']];
  function recommend(nodes){
    const n=nodes.length||1;let controls=0,cards=0;
    for(const x of nodes){
      const def=root.UI.get(x.type);
      if(def?.cat==='form'||['button','badge','studioEmoji','studioAsset','studioShape'].includes(x.type))controls++;
      else if(def?.cat==='group'||['image','studioMesh'].includes(x.type))cards++;
    }
    const f=[controls/n,cards/n,1-(controls+cards)/n,Math.min(n/10,1)];
    const ranked=examples.map(([a,label])=>({label,d:a.reduce((s,v,i)=>s+(v-f[i])**2,0)})).sort((a,b)=>a.d-b.d);
    const votes={};for(const {label,d} of ranked.slice(0,3))votes[label]=(votes[label]||0)+1/(.02+d);
    const direction=Object.keys(votes).sort((a,b)=>votes[b]-votes[a])[0];
    return {direction,gap:direction==='row'?12:direction==='grid'?18:24,track:240};
  }
  function patch(node,values){
    const old = node.params.studioLayout || {};
    const current = root.Board.placement(node.id);
    if (current && values.free === true && !old.free) {
      values = {...current, ...values, placed:true};
    }
    if (old.placed && old.free && current && old.adaptive && (values.adaptive === false || values.width !== undefined)) {
      values = {...current, ...values};
    }
    root.Store.setParams(node.id,{studioLayout:{...old,...values}});
  }
  function toggle(node){
    const old=node.params.studioLayout||{},size=root.Board?.blockSize(node.id);
    patch(node,old.adaptive===false?{adaptive:true}:{adaptive:false,width:old.placed ? Math.round(size?.width||old.width||320) : old.width||Math.round(size?.width||320)});
  }
  function grip(box,id,getScale,inner){
    const button=document.createElement('button');button.className='studio-grip';button.title='拖动调整宽高；也可在右键菜单输入尺寸';button.setAttribute('aria-label','调整模块宽高');
    box.appendChild(button);button.addEventListener('mousedown',e=>e.stopPropagation());
    button.addEventListener('click',e=>{e.stopPropagation();if(e.detail===0)root.StudioTools.open('layout',id)});
    button.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      e.preventDefault();e.stopPropagation();root.Store.select([id]);button.setPointerCapture(e.pointerId);
      const scale=getScale();
      const x=e.clientX,y=e.clientY,w=parseFloat(box.style.width),h=parseFloat(box.style.height);
      const left = parseFloat(box.style.left), top = parseFloat(box.style.top);
      root.Board.beginAim(id);
      function measure(event, ctrl) {
        const width = Math.max(16,num(w+(event.clientX-x)/scale,4000));
        const height = Math.max(16,num(h+(event.clientY-y)/scale,4000));
        const end = root.Board.aim(left+width,top+height,0,0,ctrl,left+16,top+16,left+4000);
        return {width:num(end.x-left,4000), height:num(end.y-top,4000)};
      }
      const move=root.Board.trackAim((event,ctrl)=>{
        const v=measure(event,ctrl);
        box.style.width=v.width+'px';
        box.style.height=v.height+'px';
        if (inner.classList.contains('studio-placed')) {
          inner.style.width=box.style.width;
          inner.style.height=box.style.height;
          inner.style.overflow='hidden';
        }
      });
      const cancel=()=>{move.cancel();button.onpointermove=button.onpointerup=button.onpointercancel=null;root.Board.render()};
      button.onpointermove=move;button.onpointercancel=cancel;
      button.onpointerup=event=>{const v=measure(event,event.ctrlKey);if(Math.abs(event.clientX-x)+Math.abs(event.clientY-y)>2)patch(root.Store.node(id),v);cancel()};
    });
  }
  root.StudioLayout={sized,children,recommend,patch,toggle,grip};
})(window);
