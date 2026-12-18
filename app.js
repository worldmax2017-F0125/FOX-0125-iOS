'use strict';
const $=id=>document.getElementById(id);
const presets=[
  {name:'Automatic Portal',address:''},
  {name:'FC 1111',address:'http://mag.dndnscloud.ru/c/'},
  {name:'FC 1112',address:'http://barely51108.wd.business-cloud-8.ru/c/'},
  {name:'FC 1113',address:'http://tv.business-cloud-8.ru/c/'},
  {name:'FC 1114',address:'http://pro.business-cloud-8.ru/c/'},
  {name:'FC 1115',address:'http://cf.business-cloud-8.ru/c/'},
  {name:'Default 6',address:'http://cf.max9t9.live/c/'},
  {name:'FLY Portal 1',address:'http://cdn4k.co/c/'},
  {name:'FLY Portal 2',address:'http://satin.live/c/'},
  {name:'FLY Portal 3',address:'http://starmaxx.live/c/'}
];
let items=[],kind='ALL',limit=100,playing=null,touch=null,quickSeq=0,quickAbort=null;
const status=t=>$('status').textContent=t;
const qstatus=t=>$('quickStatus').textContent=t;
const idstatus=t=>$('idStatus').textContent=t;

function setLocal(k,v){try{localStorage.setItem(k,v);return true}catch{return false}}
function getLocal(k){try{return localStorage.getItem(k)||''}catch{return ''}}
function valid(s,base){try{const u=base?new URL(s,base):new URL(s);return ['http:','https:'].includes(u.protocol)?u.href:null}catch{return null}}
function httpsUrl(s){const u=valid((s||'').trim());return u&&u.startsWith('https:')?u:''}
function normalizeMac(v){const h=(v||'').toUpperCase().replace(/[^0-9A-F]/g,'').slice(0,12);return h.match(/.{1,2}/g)?.join(':')||''}
function makeDeviceId(){
  let id=getLocal('fox-device-id-r08');
  if(!id){
    const bytes=crypto.getRandomValues(new Uint8Array(8));
    id='FOX-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
    setLocal('fox-device-id-r08',id);
  }
  return id;
}
function parse(text,base){
  const out=[]; let pending=null;
  for(const raw of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
    const line=raw.trim();
    if(!line) continue;
    if(line.startsWith('#EXTINF:')){
      let idx=-1,q=false;
      for(let i=8;i<line.length;i++){ if(line[i]==='"') q=!q; if(line[i]===','&&!q){idx=i;break;} }
      const attrs=idx<0?line:line.slice(0,idx);
      const group=(attrs.match(/group-title="([^"]*)"/i)||[])[1]||'Other';
      const name=(idx<0?'Stream':line.slice(idx+1).trim())||'Stream';
      const label=(group+' '+name);
      const type=/\b(series|season|episode)\b|سریال/i.test(label)?'SERIES':/\b(movie|film|vod)\b|فیلم/i.test(label)?'VOD':'LIVE';
      pending={name,group,type};
    }else if(!line.startsWith('#')){
      const url=valid(line,base);
      if(url){ const p=pending||{name:url.split('/').pop()||'Stream',group:'Other',type:'LIVE'}; out.push({...p,url}); }
      pending=null;
    }
  }
  return out;
}
function groups(){
  const sel=$('groups');
  sel.replaceChildren(new Option('All groups',''));
  const vals=[...new Set(items.map(x=>x.group))].sort((a,b)=>a.localeCompare(b));
  vals.forEach(g=>sel.add(new Option(g,g)));
}
function render(){
  const q=$('search').value.toLowerCase();
  const g=$('groups').value;
  const list=items.filter(x=>(kind==='ALL'||x.type===kind)&&(!g||x.group===g)&&((x.name+' '+x.group).toLowerCase().includes(q)));
  $('count').textContent=list.length+' / '+items.length;
  $('channels').replaceChildren();
  list.slice(0,limit).forEach(x=>{
    const b=document.createElement('button');
    b.className='channel'+(x===playing?' playing':'');
    b.innerHTML='<span>'+escapeHtml(x.name)+'</span><small>'+escapeHtml(x.group)+'</small>';
    b.onclick=()=>play(x);
    $('channels').appendChild(b);
  });
  $('more').hidden=list.length<=limit;
}
function escapeHtml(s){return s.replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function play(x){
  playing=x;
  $('now').textContent=x.name;
  const v=$('player');
  v.pause();
  v.src=x.url;
  v.load();
  status('Opening stream…');
  v.play().catch(()=>status('Tap Play. Check stream, codec, HTTPS.'));
  render(); refreshLive();
}
function liveItems(){return items.filter(x=>x.type==='LIVE')}
function refreshLive(){
  const list=liveItems();
  $('zap').hidden=!list.length;
  if($('livePanel').hidden) return;
  const q=$('liveSearch').value.toLowerCase();
  $('liveRows').replaceChildren();
  list.filter(x=>(x.name+' '+x.group).toLowerCase().includes(q)).slice(0,1000).forEach((x,i)=>{
    const b=document.createElement('button');
    b.className='channel'+(x===playing?' playing':'');
    b.innerHTML='<span>'+(i+1)+' · '+escapeHtml(x.name)+'</span><small>'+escapeHtml(x.group)+'</small>';
    b.onclick=()=>play(x);
    $('liveRows').appendChild(b);
  });
}
function zap(step){
  const list=liveItems(); if(!list.length) return;
  const i=Math.max(0,list.indexOf(playing));
  play(list[(i+step+list.length)%list.length]);
}
function quickModeHint(){
  $('quickHint').textContent=$('quickMode').value==='api'
    ? 'Only use a provider-documented HTTPS API that accepts POST JSON {mac} and returns an authorized M3U playlist.'
    : 'Use the exact HTTPS M3U URL issued by your provider.';
}
function loadPresetUI(){
  const pick=$('preset');
  pick.replaceChildren();
  presets.forEach((p,i)=>pick.add(new Option(p.name,String(i))));
  const saved=getLocal('fox-r08-preset')||'0';
  pick.value=saved;
}
async function quickConnect(){
  const mac=normalizeMac($('quickMac').value||$('deviceId').value);
  $('quickMac').value=mac;
  if(!mac){ qstatus('Enter MAC / ID'); return; }
  setLocal('fox-r08-mac',mac);
  $('deviceId').value=mac.startsWith('FOX-')?mac:makeDeviceId();
  setLocal('fox-r08-auto',$('quickAuto').checked?'1':'0');
  setLocal('fox-r08-preset',$('preset').value);
  idstatus('Saved');

  const preset=presets[Number($('preset').value)]||presets[0];
  const mode=$('quickMode').value;
  let url=httpsUrl($('quickUrl').value);
  if(!url){
    const pName=preset?.name||'portal';
    qstatus(pName+' selected. This legacy portal needs a provider-approved HTTPS endpoint or M3U URL for browser playback. MAC / ID saved.');
    return;
  }
  const seq=++quickSeq;
  quickAbort?.abort();
  const c=quickAbort=new AbortController();
  const timer=setTimeout(()=>c.abort(),25000);
  qstatus('Connecting…');
  try{
    const opts={signal:c.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'};
    if(mode==='api'){
      opts.method='POST';
      opts.headers={'Content-Type':'application/json'};
      opts.body=JSON.stringify({mac});
    }
    const r=await fetch(url,opts);
    if(!r.ok) throw Error('HTTP '+r.status);
    const body=await r.text();
    if(seq!==quickSeq) return;
    if(!/^\s*#EXTM3U(?:\s|$)/.test(body.replace(/^\uFEFF/,''))) throw Error('Provider did not return M3U');
    if(/#EXT-X-(TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE)/i.test(body)) throw Error('Single HLS stream: use direct Play URL');
    const list=parse(body,r.url||url).filter(x=>x.url.startsWith('https:'));
    if(!list.length) throw Error('No HTTPS playable entries returned');
    items=list; playing=null; kind='ALL'; limit=100;
    [...$('tabs').children].forEach(b=>b.classList.toggle('active',b.dataset.kind==='ALL'));
    groups(); render(); refreshLive();
    qstatus('Connected • '+list.length+' streams');
    status('Playlist loaded');
    $('library').scrollIntoView({block:'start'});
  }catch(e){
    const msg=e.name==='AbortError'?'Connection timeout':e instanceof TypeError?'Network / TLS / CORS blocked by provider':e.message;
    qstatus(msg);
  }finally{ clearTimeout(timer); }
}

$('quickConnect').onclick=quickConnect;
$('quickMode').onchange=quickModeHint;
$('quickMac').onblur=()=>{$('quickMac').value=normalizeMac($('quickMac').value)};
$('saveMac').onclick=()=>{
  const mac=normalizeMac($('quickMac').value||$('deviceId').value);
  if(!mac){idstatus('Enter MAC / ID first');return}
  $('quickMac').value=mac; setLocal('fox-r08-mac',mac); idstatus('Saved locally');
};
$('copyId').onclick=async()=>{
  try{await navigator.clipboard.writeText($('deviceId').value); idstatus('Copied')}catch{ idstatus('Copy failed') }
};
$('player').onerror=()=>status('Playback error');
$('player').onplaying=()=>status('Playing');
$('tabs').onclick=e=>{ if(!e.target.dataset.kind) return; kind=e.target.dataset.kind; [...$('tabs').children].forEach(b=>b.classList.toggle('active',b===e.target)); limit=100; render(); };
$('search').oninput=()=>{limit=100; render()};
$('groups').onchange=()=>{limit=100; render()};
$('more').onclick=()=>{limit+=100; render()};
$('prev').onclick=()=>zap(-1); $('next').onclick=()=>zap(1); $('liveList').onclick=()=>{ $('livePanel').hidden=!$('livePanel').hidden; refreshLive(); };
$('liveSearch').oninput=refreshLive;
['player','zap'].forEach(id=>{
  const el=$(id); if(!el) return;
  el.addEventListener('touchstart',e=>{touch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null},{passive:true});
  el.addEventListener('touchend',e=>{
    if(!touch||!e.changedTouches.length) return;
    const p=e.changedTouches[0],dy=p.clientY-touch.y,dx=p.clientX-touch.x; touch=null;
    if(Math.abs(dy)>55&&Math.abs(dy)>Math.abs(dx)*1.5) zap(dy<0?1:-1);
  },{passive:true});
});

(function init(){
  loadPresetUI();
  quickModeHint();
  const savedMac=getLocal('fox-r08-mac')||getLocal('fox-portal-mac')||'';
  $('quickMac').value=savedMac;
  $('quickAuto').checked=getLocal('fox-r08-auto')==='1';
  $('deviceId').value=makeDeviceId();
  const legacyQuick=getLocal('fox-quick-v6');
  if(legacyQuick){
    try{ const x=JSON.parse(legacyQuick); $('quickUrl').value=x.url||''; $('quickMode').value=x.mode==='api'?'api':'m3u'; quickModeHint(); }catch{}
  }
  $('groups').replaceChildren(new Option('All groups',''));
  render(); refreshLive();
  if($('quickAuto').checked && $('quickMac').value){ quickConnect(); }
})();
