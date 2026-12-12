(function(root){
  'use strict';
  const cache=new Map();
  let connection;
  const prefix=()=>document.documentElement.dataset.workspace||'local';
  function database(){
    if(!connection)connection=new Promise((resolve,reject)=>{
      const q=indexedDB.open('modui-background-v1',1);
      q.onupgradeneeded=()=>q.result.createObjectStore('media');
      q.onsuccess=()=>resolve(q.result);q.onerror=()=>{connection=null;reject(q.error)};
    });
    return connection;
  }
  async function access(key,data){
    const db=await database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('media',data?'readwrite':'readonly'),s=tx.objectStore('media');
      const req=data?s.put(data,prefix()+':'+key):s.get(prefix()+':'+key);
      tx.oncomplete=()=>resolve(req.result);tx.onerror=tx.onabort=()=>reject(tx.error||new Error('媒体存储不可用'));
    });
  }
  async function detect(file){
    const bytes=new Uint8Array(await file.slice(0,1024).arrayBuffer()), at=(n,s)=>[...s].every((c,i)=>bytes[n+i]===c.charCodeAt(0));
    if(at(0,'\x89PNG\r\n\x1a\n'))return 'image/png';
    if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
    if(at(0,'GIF89a')||at(0,'GIF87a'))return 'image/gif';
    if(at(0,'RIFF')&&at(8,'WEBP'))return 'image/webp';
    if(at(4,'ftyp')){
      if(at(8,'avif')||at(8,'avis'))return 'image/avif';
      if(['isom','iso2','mp41','mp42','M4V ','avc1','MSNV','dash'].some(s=>at(8,s)))return 'video/mp4';
      return 'ISO 媒体容器';
    }
    if(bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163)return new TextDecoder().decode(bytes).includes('webm')?'video/webm':'Matroska 视频';
    if(at(0,'PK\x03\x04'))return 'zip';
    if(at(0,'%PDF'))return 'PDF 文档';
    const sample=new TextDecoder().decode(bytes).trimStart();
    if(sample.startsWith('{')||sample.startsWith('['))return 'json';
    if(sample.startsWith('<svg')||sample.startsWith('<?xml'))return 'SVG / XML';
    if(at(0,'RIFF')&&at(8,'WAVE'))return 'WAV 音频';
    return '未知格式';
  }
  const mediaType=s=>/^(image\/(png|jpeg|gif|webp|avif)|video\/(mp4|webm))$/.test(s);
  async function saveBlob(blob,type){
    if(blob.size>6*1024*1024)throw new Error('单个背景上限为 6 MiB，请压缩文件后重试');
    const bytes=await blob.arrayBuffer();
    // LAN HTTP may not expose SubtleCrypto. This ID only indexes local media.
    const sha=crypto.subtle ? await crypto.subtle.digest('SHA-256',bytes) : crypto.getRandomValues(new Uint8Array(32));
    const id=Array.from(new Uint8Array(sha),x=>x.toString(16).padStart(2,'0')).join('');
    const data=await new Promise((res,rej)=>{const reader=new FileReader();reader.onload=()=>res(reader.result);reader.onerror=rej;reader.readAsDataURL(new Blob([bytes],{type}));});
    await access(id,data);cache.set(id,data);return id;
  }
  async function applyFile(file,known){
    const type=known||await detect(file);
    if(!mediaType(type))throw new Error('识别为 '+type+'。背景支持 PNG、JPEG、GIF、WebP、AVIF、MP4 和 WebM');
    if(type.startsWith('video')&&!document.createElement('video').canPlayType(type))throw new Error('当前浏览器无法解码这种视频');
    const id=await saveBlob(file,type);
    Store.commit(()=>{const old=Store.state.meta.background||{};Store.state.meta.background={...old,id,type,name:file.name};});
  }
  async function hydrate(bg){
    if(!bg?.id||cache.has(bg.id))return;
    const data=await access(bg.id);if(!data)throw new Error('此浏览器缺少背景文件，请重新导入');
    cache.set(bg.id,data);
  }
  function exportMeta(meta){
    if(!meta.background?.id)return meta;
    const data=cache.get(meta.background.id);if(!data)throw new Error('背景尚未就绪，请稍后导出或重新导入背景');
    return {...meta,background:{...meta.background,data}};
  }
  async function prepareProject(text){
    const doc=JSON.parse(text.replace(/^\uFEFF/,'')),bg=doc?.meta?.background;
    if(!bg?.data)return text;
    const m=typeof bg.data==='string'&&bg.data.match(/^data:(image\/(?:png|jpeg|webp|avif|gif)|video\/(?:mp4|webm));base64,([A-Za-z0-9+/=]+)$/);
    if(!m||m[2].length>9e6)throw new Error('工程中的背景格式无效');
    const raw=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0)),blob=new Blob([raw]);
    if(await detect(blob)!==m[1])throw new Error('背景内容与标记的格式不符');
    bg.id=await saveBlob(blob,m[1]);bg.type=m[1];delete bg.data;return JSON.stringify(doc);
  }
  function render(body,bg){
    if(!bg||(!bg.id&&!bg.effect))return body;
    const data=cache.get(bg.id),effect=['drift','pulse','wash'].includes(bg.effect)?bg.effect:'none';
    const seconds=Math.max(2,Math.min(90,Number(bg.seconds)||12));
    let media='';
    if(data&&mediaType(bg.type)){
      const fit=bg.fit==='contain'?'contain':'cover';
      media=bg.type.startsWith('video')?'<video autoplay muted loop playsinline preload="metadata" style="object-fit:'+fit+'" src="'+data+'"></video>':'<img alt="" style="object-fit:'+fit+'" src="'+data+'">';
    }
    return '<div class="studio-scene" style="--bg-period:'+seconds+'s"><div aria-hidden="true" class="studio-bg bg-'+effect+'">'+media+'</div>'+body+'</div>';
  }
  root.StudioMedia={detect,mediaType,applyFile,hydrate,exportMeta,prepareProject,render};
})(window);
