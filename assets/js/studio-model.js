/* Canvas materials are native project nodes. Only shipped catalog SVGs are rendered. */
(function(root){
  'use strict';
  const {esc,registerDesign}=root.UI;
  const clamp=(v,min,max,defaultValue)=>Number.isFinite(Number(v))?Math.min(max,Math.max(min,Number(v))):defaultValue;
  const color=v=>/^#[a-f0-9]{6}$/i.test(v)?v:'#496ab5';
  const range=(k,label,min,max)=>({k,label,type:'range',min,max,step:1});
  const pick=(k,label,options)=>({k,label,type:'select',options});
  const palette={k:'color',label:'颜色',type:'color'};
  const shapes={disc:'圆形',square:'圆角方块',star:'星形',ring:'圆环',wave:'波纹',leaf:'叶片',diamond:'菱形',sun:'放射纹',ink:'自由绘制'};
  const paths={star:'M50 4 62 35 96 37 70 59 78 94 50 75 21 94 29 59 3 37 38 35Z',diamond:'M50 3 97 50 50 97 3 50Z',leaf:'M9 87Q-3 8 92 7Q95 93 9 87Z',wave:'M1 54Q14 18 27 50T54 50T80 50T102 50'};
  const shape=(p)=>{
    const c=color(p.color);
    let body;
    if(p.shape==='ink'){
      const pts=String(p.points||'').split(' ').slice(0,512).filter(x=>/^\d{1,3}(?:\.\d{1,2})?,\d{1,3}(?:\.\d{1,2})?$/.test(x)).join(' ');
      body='<polyline points="'+pts+'" fill="none" stroke="'+c+'" stroke-width="'+clamp(p.stroke,1,20,5)+'" stroke-linecap="round" stroke-linejoin="round"/>';
    }else if(p.shape==='square')body='<rect x="5" y="5" width="90" height="90" rx="15"/>';
    else if(p.shape==='ring')body='<circle cx="50" cy="50" r="39" fill="none" stroke="'+c+'" stroke-width="12"/>';
    else if(p.shape==='sun')body=Array.from({length:16},(_,i)=>'<path d="M50 4v22" stroke="'+c+'" stroke-width="6" transform="rotate('+i*22.5+' 50 50)"/>').join('');
    else if(Object.hasOwn(paths,p.shape))body='<path d="'+paths[p.shape]+'" '+(p.shape==='wave'?'fill="none" stroke="'+c+'" stroke-width="6"':'')+'/>';
    else body='<circle cx="50" cy="50" r="46"/>';
    return '<svg aria-label="'+esc(shapes[p.shape]||'图形')+'" viewBox="0 0 100 100" width="'+clamp(p.size,16,720,96)+'" style="max-width:100%;display:block;transform:rotate('+clamp(p.angle,-180,180,0)+'deg)" fill="'+c+'">'+body+'</svg>';
  };
  registerDesign('studioShape','自定义图形','basic','image','预设图案或手绘线条。',{shape:'disc',color:'#496ab5',size:96,angle:0,stroke:5},[pick('shape','图案',Object.entries(shapes)),palette,range('size','尺寸',16,720),range('angle','旋转',-180,180),range('stroke','手绘线宽',1,20)],shape);
  const fonts=root.StudioFonts?.items||[];
  const artEffects={plain:'纯色',outline:'描边',shadow:'立体投影',gradient:'渐变'};
  registerDesign('studioLetter','艺术文字','basic','title','设置字体、色彩和字形效果。',{text:'Make it yours',color:'#496ab5',size:64,font:fonts[0]?.id||'',effect:'plain'},[
    {k:'text',label:'文字',type:'textarea'},pick('font','字体',fonts.map(f=>[f.id,f.name])),pick('effect','效果',Object.entries(artEffects)),palette,range('size','字号',12,180)
  ],p=>{
    const f=fonts.find(f=>f.id===p.font),c=color(p.color);
    const effect={outline:'-webkit-text-stroke:1.5px '+c+';color:transparent',shadow:'text-shadow:1px 1px #233042,2px 2px #233042,3px 3px #233042',gradient:'background:linear-gradient(105deg,'+c+',#bd5795);background-clip:text;color:transparent'};
    return '<div style="white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.15;font-size:'+clamp(p.size,12,180,64)+'px;color:'+c+';font-family:'+esc(f?.family||'system-ui')+',sans-serif;'+(Object.hasOwn(effect,p.effect)?effect[p.effect]:'')+'">'+esc(p.text)+'</div>';
  });
  const sources=root.StudioSources||[];
  registerDesign('studioAsset','开源装饰素材','basic','image','直接使用素材库中的矢量预设。',{source:sources[0]?.id||'',item:sources[0]?.items[0]?.name||'',color:'#34405a',size:64},[palette,range('size','尺寸',12,512)],p=>{
    const s=sources.find(x=>x.id===p.source),item=s?.items.find(i=>i.name===p.item);
    return item?'<div role="img" aria-label="'+esc(item.label||item.name)+'" style="display:grid;place-items:center;max-width:100%;width:'+clamp(p.size,12,512,64)+'px;aspect-ratio:1;color:'+color(p.color)+'">'+item.svg.replace('<svg ','<svg style="width:100%;height:100%" ')+'</div>':'';
  });
  registerDesign('studioEmoji','Emoji 字符','basic','badge','Unicode 标准表情，使用系统字形显示。',{glyph:'✨',size:64},[{k:'glyph',label:'字符',type:'text'},range('size','字号',12,256)],p=>'<span style="font: '+clamp(p.size,12,256,64)+'px/1.2 \'Segoe UI Emoji\',\'Apple Color Emoji\',sans-serif">'+esc(String(p.glyph).slice(0,128))+'</span>');
  const models={cube:'立方体',prism:'三棱柱',pyramid:'金字塔',cylinder:'圆柱体',gem:'双锥体'};
  function mesh(p){
    const sides=p.model==='cube'||p.model==='pyramid'||p.model==='gem'?4:p.model==='prism'?3:Math.round(clamp(p.sides,5,32,12));
    const verts=[],faces=[],h=clamp(p.depth,20,160,85)/80, angle=2*Math.PI/sides;
    for(let i=0;i<sides;i++)verts.push([Math.cos(angle*i+Math.PI/4),-h/2,Math.sin(angle*i+Math.PI/4)]);
    if(p.model==='pyramid'||p.model==='gem'){
      verts.push([0,h/2,0]);if(p.model==='gem')verts.push([0,-h*1.4,0]);else faces.push([...Array(sides).keys()]);
      for(let i=0;i<sides;i++){const j=(i+1)%sides;faces.push([i,sides,j]);if(p.model==='gem')faces.push([j,sides+1,i]);}
    }else{
      for(let i=0;i<sides;i++){const [x,,z]=verts[i];verts.push([x,h/2,z]);}
      faces.push([...Array(sides).keys()],[...Array(sides).keys()].map(i=>sides+i).reverse());
      for(let i=0;i<sides;i++)faces.push([i,sides+i,sides+(i+1)%sides,(i+1)%sides]);
    }
    const yaw=clamp(p.yaw,-180,180,28)*Math.PI/180,pitch=clamp(p.pitch,-80,80,20)*Math.PI/180;
    return {verts:verts.map(([x,y,z])=>{const u=x*Math.cos(yaw)+z*Math.sin(yaw),v=-x*Math.sin(yaw)+z*Math.cos(yaw);return [u,y*Math.cos(pitch)-v*Math.sin(pitch),y*Math.sin(pitch)+v*Math.cos(pitch)];}),faces};
  }
  function model(p){
    const m=mesh(p), c=color(p.color), rgb=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
    const faces=m.faces.map((f,i)=>({v:f.map(j=>m.verts[j]),i})).sort((a,b)=>a.v.reduce((s,v)=>s+v[2],0)/a.v.length-b.v.reduce((s,v)=>s+v[2],0)/b.v.length);
    return '<svg aria-label="三维几何体" viewBox="-110 -110 220 220" width="200" style="max-width:100%;display:block">'+faces.map(({v,i})=>'<polygon points="'+v.map(([x,y,z])=>[x*48/(1-z*.1),-y*48/(1-z*.1)].join(',')).join(' ')+'" fill="rgb('+rgb.map(x=>Math.round(x*(.68+.32*Math.abs(Math.cos(i*1.3))))).join(',')+')" stroke="'+c+'" stroke-width=".8"/>').join('')+'</svg>';
  }
  registerDesign('studioMesh','三维几何体','basic','image','旋转、调节深度与截面，支持 OBJ 导出。',{model:'cube',color:'#6988be',yaw:25,pitch:20,depth:85,sides:12},[pick('model','模型',Object.entries(models)),palette,range('yaw','水平旋转',-180,180),range('pitch','俯仰',-80,80),range('depth','深度',20,160),range('sides','圆柱截面边数',5,32)],model);
  root.StudioModel={shapes,shape,models,model,mesh,clamp,fonts,sources,artEffects};
})(window);
