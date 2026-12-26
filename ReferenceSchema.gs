/* Shared, deterministic Reference media and Telegraph-style document schema.
   This file is also deployed as ReferenceSchema.gs (no browser APIs). */
const RefSchema = (() => {
  const cleanLink = raw => {
    if(typeof raw!=='string')return null;
    const u=raw.trim();
    if(u.length>2048||!/^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?#][^\s<>"'\u0000-\u001f]*)?$/i.test(u)||u.includes('\\'))return null;
    const host=u.match(/^https:\/\/([^/?#:]+)/i)?.[1]?.toLowerCase();
    if(!host||host==='localhost'||!host.includes('.')||/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host))return null;
    return u;
  };
  const decode=s=>{try{return decodeURIComponent(s.replace(/\+/g,' '))}catch(_){return ''}};
  function query(str,key){const q=(str.split('?')[1]||'').split('#')[0];const a=q.split('&').filter(Boolean).map(x=>x.split('='));const v=a.filter(([k])=>decode(k)===key);return v.length===1?decode(v[0].slice(1).join('=')):''}
  function resolve(raw) {
    const u=cleanLink(raw);if(!u)return null;
    const m=u.match(/^https:\/\/([^/?#:]+)(?::443)?([^?#]*)(?:[?#].*)?$/i);
    const host=m[1].toLowerCase(),path=m[2]||'/';
    if(['drive.google.com','youtube.com','youtu.be','youtube-nocookie.com','vimeo.com','rutube.ru','vk.com','vkvideo.ru'].some(d=>host.startsWith(d+'.')||host.includes('.'+d+'.')))return null;
    const iframe=(provider,src,href=src)=>({provider,kind:'iframe',src,href});
    let id;
    if(host==='drive.google.com'){
      const q=(u.split('?')[1]||'').split('#')[0];if(q.split('&').filter(Boolean).some(x=>!['usp','resourcekey','id'].includes(decode(x.split('=')[0]))))return null;
      id=path.match(/^\/file\/d\/([a-zA-Z0-9_-]{10,150})\/(?:view|preview|edit)\/?$/)?.[1];
      if(!id&&path==='/open')id=query(u,'id');
      if(!id||!/^[-\w]{10,150}$/.test(id))return null;
      const key=query(u,'resourcekey'),extra=/^[\w-]{4,150}$/.test(key)?'?resourcekey='+key:''; const link='https://drive.google.com/file/d/'+id+'/preview'+extra;return iframe('Google Drive',link);
    }
    if(['youtube.com','www.youtube.com','m.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com','youtu.be'].includes(host)){
      id=host==='youtu.be'?path.match(/^\/([\w-]{11})\/?$/)?.[1]:path==='/watch'?query(u,'v'):path.match(/^\/(?:shorts|embed|live)\/([\w-]{11})\/?$/)?.[1];
      if(!id||!/^[-\w]{11}$/.test(id))return null;
      return iframe('YouTube','https://www.youtube-nocookie.com/embed/'+id+'?playsinline=1','https://www.youtube.com/watch?v='+id);
    }
    if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(host)){
      const vm=path.match(/^\/(?:video\/)?(\d{5,15})(?:\/([0-9a-f]{6,32}))?\/?$/i);if(!vm)return null;
      const h=vm[2]||query(u,'h'),hash=/^[0-9a-f]{6,32}$/i.test(h)?h:'';
      return iframe('Vimeo','https://player.vimeo.com/video/'+vm[1]+(hash?'?h='+hash:''),'https://vimeo.com/'+vm[1]+(hash?'/'+hash:''));
    }
    if(['rutube.ru','www.rutube.ru'].includes(host)){
      id=path.match(/^\/(?:video|play\/embed)\/([a-f0-9]{32})\/?$/i)?.[1];if(!id)return null;
      const access=query(u,'p'),extra=/^[\w-]{8,128}$/.test(access)?'?p='+access:'';
      return iframe('Rutube','https://rutube.ru/play/embed/'+id+extra,'https://rutube.ru/video/'+id+'/'+extra);
    }
    if(['vk.com','www.vk.com','vkvideo.ru','www.vkvideo.ru','m.vk.com'].includes(host)){
      const match=path.match(/^\/video(-?\d{1,18})_(\d{1,18})\/?$/);
      const oid=match?.[1]||(path==='/video_ext.php'?query(u,'oid'):''),vid=match?.[2]||(path==='/video_ext.php'?query(u,'id'):'');
      if(!/^-?\d{1,18}$/.test(oid)||!/^\d{1,18}$/.test(vid))return null;
      const access=query(u,'hash'),extra=/^[\w-]{6,128}$/.test(access)?'&hash='+access:'';
      const embed='https://vkvideo.ru/video_ext.php?oid='+oid+'&id='+vid+extra;return iframe('VK Видео',embed,extra?embed:'https://vkvideo.ru/video'+oid+'_'+vid);
    }
    if(/\.(mp4|webm|mov|m4v)$/i.test(path))return {provider:'Видеофайл',kind:'video',src:u,href:u};
    return {provider:'Другой сайт',kind:'external',src:'',href:u};
  }
  const image = raw => {const u=cleanLink(raw);if(!u)return null;const p=resolve(u);if(p?.provider==='Google Drive')return p.href;return /\.(?:png|jpe?g|gif|webp|avif)(?:\?|#|$)/i.test(u)?u:null};
  const tags=new Set(['p','h3','h4','blockquote','aside','ul','ol','li','pre','code','b','strong','i','em','u','s','a','br','hr','figure','figcaption','img','video']);
  const blockRoot=new Set(['p','h3','h4','blockquote','aside','ul','ol','pre','hr','figure','img','video']);
  const emptyTags=new Set(['br','hr','img','video']);
  const normalizeTag=t=>({strong:'b',em:'i'})[t]||t;
  function normalize(nodes){
    if(!Array.isArray(nodes)||nodes.length>160)return null;
    let count=0,total=0;
    function node(v,depth,root){
      if(++count>650||depth>12)return null;
      if(typeof v==='string'){total+=v.length;if(total>12000||/[\u0000\u000b]/.test(v))return null;return root?{tag:'p',children:[v]}:v;}
      if(!v||typeof v!=='object'||Array.isArray(v)||!tags.has(v.tag)||root&&!blockRoot.has(v.tag))return null;
      const tag=normalizeTag(v.tag),a=v.attrs||{},out={tag};
      if(tag==='a'){const href=cleanLink(a.href);if(!href)return null;out.attrs={href}}
      if(tag==='img'){const src=image(a.src);if(!src)return null;out.attrs={src};if(typeof a.alt==='string')out.attrs.alt=a.alt.slice(0,200)}
      if(tag==='video'){const r=resolve(a.src);if(!r||r.kind==='external')return null;out.attrs={src:r.href}}
      if(emptyTags.has(tag)){if(v.children?.length)return null;return out}
      if(v.children!==undefined&&!Array.isArray(v.children))return null;
      out.children=[];
      for(const child of v.children||[]){const result=node(child,depth+1,false);if(result===null)return null;out.children.push(result)}
      if(tag==='ul'||tag==='ol'){out.children=out.children.filter(x=>typeof x!=='string'||x.trim());if(out.children.some(x=>typeof x==='string'||x.tag!=='li'))return null;}
      return out;
    }
    const result=[];for(const x of nodes){const n=node(x,0,true);if(n===null)return null;result.push(n)}
    return result;
  }
  const prefix='REFDOC1:';
  function unpack(body){if(typeof body!=='string')return null;if(!body.startsWith(prefix))return null;try{return normalize(JSON.parse(body.slice(prefix.length)))}catch(_){return null}}
  function pack(nodes){const n=normalize(nodes);if(!n)return null;const s=prefix+JSON.stringify(n);return s.length<=12000?s:null}
  const text=(nodes)=>Array.isArray(nodes)?nodes.map(n=>typeof n==='string'?n:text(n.children||[])).join(' '):'';
  return {resolve,cleanLink,image,normalize,pack,unpack,text,prefix};
})();
if(typeof globalThis!=='undefined')globalThis.ReferenceSchema=RefSchema;
if(typeof module!=='undefined'&&module.exports)module.exports=RefSchema;
