const $=s=>document.querySelector(s);
const HOUR=3600000,DAY=24*HOUR;
let offset=null,origin=null,preview=null,ctx,enabled=false,last='',syncing=false;
const now=()=>origin===null?Date.now():origin+performance.now();
function event(t){
 const year=new Date(t+8*HOUR).getUTCFullYear();
 const jan=y=>Date.UTC(y,0,1)-8*HOUR;
 const target=t-jan(year)<5*60000?jan(year):jan(year+1);
 return {target,year:new Date(target+8*HOUR).getUTCFullYear()};
}
async function sync(){
 if(syncing)return;syncing=true;
 try{
  let previous=null;
  for(let i=0;i<12;i++){
   const start=performance.now();
   const r=await fetch('./index.html?t='+Date.now(),{method:'HEAD',cache:'no-store',signal:AbortSignal.timeout(3000)});
   const end=performance.now(),ms=Date.parse(r.headers.get('date'));
   if(!r.ok||!Number.isFinite(ms))break;
   const midpoint=(start+end)/2;
   if(previous&&ms-previous.ms===1000&&midpoint-previous.midpoint<800){
    origin=ms-(midpoint+previous.midpoint)/2;offset=end-start;break;
   }
   previous={ms,midpoint};await new Promise(resolve=>setTimeout(resolve,105));
  }
 }catch{}finally{syncing=false;}
}
const interval=3000, sequence=12*interval;
const sample=fetch('./bell.m4a').then(r=>r.ok?r.arrayBuffer():null).catch(()=>null);
let decoded=null,voices=new Set(),audioFailed=false;
function silence(){for(const v of voices){try{v.stop()}catch{}}voices.clear();}
function bell(){
 if(!enabled||ctx?.state!=='running'||!decoded)return;
 const v=ctx.createBufferSource();v.buffer=decoded;v.connect(ctx.destination);voices.add(v);v.onended=()=>voices.delete(v);v.start();
}
async function unlock(){
 try{ctx??=new (window.AudioContext||window.webkitAudioContext)();await ctx.resume();
 if(!decoded){const data=await sample;if(!data)throw Error();decoded=await ctx.decodeAudioData(data.slice(0));}
 enabled=ctx.state==='running';audioFailed=!enabled;
 }catch{enabled=false;audioFailed=true;}
 $('#sound').textContent=enabled?'关闭钟声':'开启钟声';
}
$('#sound').onclick=async()=>{if(enabled){enabled=false;silence();$('#sound').textContent='开启钟声';}else await unlock();};
$('#demo').onclick=async()=>{if(preview!==null){preview=null;silence();return;}await unlock();const t=now(),age=t-event(t).target;if(age<0||age>=sequence)preview=performance.now();};
// The twelve masks follow the carved fruit in the 500-unit clock face.
const berries=[
 [145,172,31,37,17],[211,174,30,37,13],[281,173,30,38,-12],[348,173,30,37,-12],
 [173,242,30,36,13],[245,244,31,37,8],[317,244,31,36,12],
 [191,308,29,36,17],[249,314,26,32,10],[308,313,28,35,-15],
 [217,378,27,34,0],[275,383,26,33,14]
];
const ns='http://www.w3.org/2000/svg';
const grapes=berries.map(([x,y,rx,ry,angle],index)=>{
 const mask=document.createElementNS(ns,'clipPath'), shape=document.createElementNS(ns,'ellipse');
 mask.id='fruit-'+index;
 for(const [attr,value] of Object.entries({cx:x,cy:y,rx,ry,transform:'rotate('+angle+' '+x+' '+y+')'})) shape.setAttribute(attr,value);
 mask.append(shape);$('#masks').append(mask);
 const gold=document.createElementNS(ns,'use');
 gold.setAttribute('href','#carving');gold.setAttribute('clip-path','url(#'+mask.id+')');
 gold.setAttribute('filter','url(#gild)');gold.setAttribute('class','gold');$('#berries').append(gold);
 return gold;
});
const pad=n=>String(n).padStart(2,'0');
function draw(){
 const t=now(),{year,target}=event(t),age=t-target,live=age>=0&&age<sequence;
 if(live&&preview!==null){silence();preview=null;}
 if(preview!==null&&performance.now()-preview>=sequence)preview=null;
 const trial=preview!==null,elapsed=trial?performance.now()-preview:age;
 const n=Math.max(0,Math.min(12,1+Math.floor(elapsed/interval))),key=(trial?'p'+preview:target)+'/'+n;
 if(key!==last){if(n&&elapsed<sequence&&elapsed%interval<350&&!document.hidden)bell();last=key;grapes.forEach((g,i)=>g.classList.toggle('lit',i<n));}
 const sec=Math.ceil(-age/1000),clock=new Date(t+8*HOUR).toISOString().slice(11,19);
 $('.digit').textContent=trial||live?(trial?'试听 · ':'')+'第 '+n+' 响':age>=0?'新年快乐':[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(pad).join(':');
 $('.time').textContent='北京时间 '+clock;
 $('#demo').disabled=live;$('#demo').textContent=trial?'停止试听':'试听十二响';
 $('#error').textContent=audioFailed?'钟声未能加载，请刷新后重试':'';
 requestAnimationFrame(draw);
}
sync();setInterval(sync,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});draw();
