const $=s=>document.querySelector(s);

let offset=null,origin=null,preview=null,ctx,enabled=false,last='',syncing=false;
const now=()=>origin===null?Date.now():origin+performance.now();
function event(t){
 const year=new Date(t).getFullYear();
 const first=new Date(year,0,1).getTime();
 return {target:t-first<300000?first:new Date(year+1,0,1).getTime()};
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
const centers=[[145,172],[211,174],[281,173],[348,173],[173,242],[245,244],
 [317,244],[191,308],[249,314],[308,313],[217,378],[275,383]];
const grapes=centers.map(()=>document.createElement('canvas'));
grapes.forEach(layer=>{layer.className='gold';$('#berries').append(layer);});
function prepareGilding(){
 const image=$('#carving'), scale=image.naturalWidth/500;
 const source=document.createElement('canvas');source.width=image.naturalWidth;source.height=image.naturalHeight;
 const context=source.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);
 centers.forEach(([cx,cy],index)=>{
  const left=Math.floor((cx-42)*scale),top=Math.floor((cy-45)*scale);
  const layer=grapes[index];layer.width=Math.ceil(84*scale);layer.height=Math.ceil(90*scale);
  const pixels=context.getImageData(left,top,layer.width,layer.height);
  for(let y=0;y<layer.height;y++)for(let x=0;x<layer.width;x++){
   const i=4*(y*layer.width+x),p=pixels.data,r=p[i],g=p[i+1],b=p[i+2];
   const px=(left+x)/scale,py=(top+y)/scale;
   const distance=([a,h])=>(px-a)**2+((py-h)*.88)**2;
   const d=distance(centers[index]);
   // Only jade pixels change hue. Native texture, specular highlights and shadows are retained.
   const green=g-r, strength=Math.min(1,Math.max(0,(green+1)/5));
   if(!strength||centers.some((point,j)=>j!==index&&(distance(point)<d||(distance(point)===d&&j<index)))){
    p[i+3]=0;continue;
   }
   const light=.25*r+.65*g+.10*b,chroma=Math.max(0,g-Math.min(r,b));
   p[i]=light+chroma*.96;p[i+1]=light+chroma*.32;p[i+2]=Math.max(0,light-chroma*.65);p[i+3]=255*strength;
  }
  layer.getContext('2d').putImageData(pixels,0,0);
  Object.assign(layer.style,{left:left/source.width*100+'%',top:top/source.height*100+'%',width:layer.width/source.width*100+'%',height:layer.height/source.height*100+'%'});
 });
}
if($('#carving').complete&&$('#carving').naturalWidth)prepareGilding();else $('#carving').addEventListener('load',prepareGilding,{once:true});
const pad=n=>String(n).padStart(2,'0');
function zoneOffset(date){
 const minutes=-date.getTimezoneOffset();
 return 'UTC'+(minutes<0?'-':'+')+pad(Math.floor(Math.abs(minutes)/60))+':'+pad(Math.abs(minutes)%60);
}
function draw(){
 const t=now(),{target}=event(t),age=t-target,live=age>=0&&age<sequence;
 if(live&&preview!==null){silence();preview=null;}
 if(preview!==null&&performance.now()-preview>=sequence)preview=null;
 const trial=preview!==null,elapsed=trial?performance.now()-preview:age;
 const n=Math.max(0,Math.min(12,1+Math.floor(elapsed/interval))),key=(trial?'p'+preview:target)+'/'+n;
 if(key!==last){if(n&&elapsed<sequence&&elapsed%interval<350&&!document.hidden)bell();last=key;grapes.forEach((g,i)=>g.classList.toggle('lit',i<n));}
 const sec=Math.ceil(-age/1000),local=new Date(t),clock=[local.getHours(),local.getMinutes(),local.getSeconds()].map(pad).join(':');
 $('.digit').textContent=trial||live?(trial?'试听 · ':'')+'第 '+n+' 响':age>=0?'新年快乐':[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(pad).join(':');
 $('.time').textContent='当地时间 '+clock+' · '+zoneOffset(local);
 $('#demo').disabled=live;$('#demo').textContent=trial?'停止试听':'试听十二响';
 $('#error').textContent=audioFailed?'钟声未能加载，请刷新后重试':'';
 requestAnimationFrame(draw);
}
sync();setInterval(sync,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});draw();
