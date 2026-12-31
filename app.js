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
const berries=[[90,73],[115,72],[140,79],[77,94],[128,101],[147,105],[90,123],[130,130],[110,98],[110,141],[118,161],[108,181]];
const grapes=berries.map(([x,y],i)=>{
 const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.setAttribute('transform','translate('+x+' '+y+') rotate('+(i%3-1)*9+')');
 g.innerHTML='<ellipse class="berry" rx="16.3" ry="18.6"/><path d="M-11 -4Q-10 -12 -4 -13" fill="none" stroke="#fff1dd" stroke-opacity=".4" stroke-width="1.5" stroke-linecap="round"/><path d="M3 15q4 -1 7 -5" fill="none" stroke="#e7d9c9" stroke-opacity=".24"/>';$('#berries').append(g);return g;
});
['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'].forEach((roman,i)=>{const s=document.createElement('span'),a=i*Math.PI/6;s.textContent=roman;s.style.left=(50+42*Math.sin(a))+'%';s.style.top=(50-42*Math.cos(a))+'%';$('.marks').append(s);});
const pad=n=>String(n).padStart(2,'0');
function draw(){
 const t=now(),{year,target}=event(t),age=t-target,live=age>=0&&age<sequence;
 if(live&&preview!==null){silence();preview=null;}
 if(preview!==null&&performance.now()-preview>=sequence)preview=null;
 const trial=preview!==null,elapsed=trial?performance.now()-preview:age;
 const n=Math.max(0,Math.min(12,1+Math.floor(elapsed/interval))),key=(trial?'p'+preview:target)+'/'+n;
 if(key!==last){if(n&&elapsed<sequence&&elapsed%interval<350&&!document.hidden)bell();last=key;grapes.forEach((g,i)=>g.classList.toggle('lit',i<n));}
 const sec=Math.ceil(-age/1000),clock=new Date(t+8*HOUR).toISOString().slice(11,19);
 $('.digit').textContent=trial||live?'第 '+n+' 响':age>=0?'新年快乐':[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(pad).join(':');
 $('.caption').textContent=trial?'十二响试听':live?'新年快乐':age>=0?'愿你的心愿都成真':'距离北京零点';
 $('.count').textContent=pad(n)+' / 12';$('#year').textContent=(year-1)+' — '+year;
 $('.time').textContent='北京时间 '+clock+' · '+(offset===null?'设备时钟':'已网络校时');
 $('#demo').disabled=live;$('#demo').textContent=trial?'停止试听':'试听十二响';
 $('footer').textContent=audioFailed?'钟声未能加载，请刷新后重试':trial?'试听中 · 零点自动切换正式钟声':'零点前开启钟声，并保持页面亮屏';
 requestAnimationFrame(draw);
}
sync();setInterval(sync,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});draw();
