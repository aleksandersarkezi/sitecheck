import * as THREE from 'three';
import {RoundedBoxGeometry as RB} from 'three/addons/geometries/RoundedBoxGeometry.js';

const $=i=>document.getElementById(i), rb=self.rackBoot||{ready(){},opened(f){f()}}, reduce=matchMedia('(prefers-reduced-motion: reduce)');
const LANES=[
 [['git push','to main on GitHub',0],['GitHub Actions','lint, tests, Docker smoke test',0],['Container image','ghcr.io, tagged by commit',0],['deploy.sh','health check, rolls back on failure',1]],
 [['Visitor','any browser',0],['Caddy','HTTPS, security headers',1],['sitecheck app','FastAPI in Docker',1],['SQLite','check history',1]],
 [['Monitor','re-checks sites every 6 hours',1],['Discord','alert on a grade drop or expiring certificate',0],['UptimeRobot','pings the server every 5 minutes',0],['Status page','public uptime history',0]]];
LANES.forEach((l,i)=>$('f'+i).innerHTML=l.map(([a,b,s])=>`<li class="${s?'srv':''}"><b>${a}</b><span>${b}</span></li>`).join(''));
const tick=()=>$('clock').textContent=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Ljubljana'}).format(new Date())+' local time';
tick();setInterval(tick,20000);

// ---- the last real deploy: deploy.sh writes commit and time into the footer, the rack and the Ship section read it there
const real=(()=>{const a=$('stamp').querySelector('a'),m=/on (\d{1,2} [A-Z][a-z]{2} \d{4}), (\d\d:\d\d) UTC/.exec($('stamp').textContent),t=m?Date.parse(`${m[1]} ${m[2]} UTC`):NaN;
 return a&&!isNaN(t)?{sha:a.textContent.trim(),href:a.href,day:m[1],t}:null})();
if(real){const mins=Math.max(0,(Date.now()-real.t)/6e4),[n,un]=mins<60?[mins,'minute']:mins<2880?[mins/60,'hour']:[mins/1440,'day'],a=document.createElement('a');
 a.href=real.href;a.textContent=real.sha;$('real').append('For real, right now: commit ',a,', deployed '+new Intl.RelativeTimeFormat('en').format(-Math.floor(n),un)+'.');$('real').hidden=false}

// ---- live check: the visitor's domain goes to the sitecheck API, the answer goes to the text and to the screen on the unit
const API='https://sitecheck.aleksandersarkezi.com';
const OWN={host:'aleksandersarkezi.com',grade:'A',score:100}, chk={shown:OWN,busy:false,fresh:false};
$('chk').onsubmit=async e=>{e.preventDefault();if(chk.busy)return;
 const typed=$('host').value.trim();if(!typed)return;
 const say=(t,more)=>{$('res').textContent=t;if(more){const a=document.createElement('a');a.href=API+'/?host='+encodeURIComponent(more);a.textContent='Full report';$('res').append(' ',a)}};
 const end=(o,t,more)=>{chk.shown=o;chk.busy=false;chk.fresh=true;$('go').disabled=false;say(t,more)};
 const tidy=typed.replace(/^https?:\/\//i,'').replace(/[/?#].*$/,'').toLowerCase();
 chk.shown={host:tidy};chk.busy=true;chk.fresh=true;$('go').disabled=true;say('Checking '+tidy+'…');
 const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),40000);
 try{const q=await fetch(API+'/api/check?host='+encodeURIComponent(typed),{signal:stop.signal,credentials:'omit'}),d=await q.json();
  if(!q.ok)end({host:tidy,none:q.status===429?'too many checks':q.status===503?'server is busy':'not checked'},q.status===400?'Not checked: '+d.error+'.':d.error||'That does not look like a website address.');
  else if(d.grade==null)end({host:d.host,none:'did not answer'},d.host+' did not answer, so there is no grade.',d.host);
  else{const n=[...d.header_checks,...d.info_leaks,...d.cookie_checks].filter(c=>c.severity==='fail'||c.severity==='warn').length;
   end(d,`${d.host} got ${/[AF]/.test(d.grade)?'an':'a'} ${d.grade}, ${d.score} out of 100. ${n?n+(n===1?' thing':' things')+' to improve.':'Nothing to improve in its headers and cookies.'}`,d.host)}
 }catch{end({host:tidy,none:'no connection'},'sitecheck could not be reached. Try again in a moment.')}
 finally{clearTimeout(timer)}};

const secs=[...document.querySelectorAll('section')];

const tone=()=>{const s=secs.find(s=>{const r=s.getBoundingClientRect();return r.top<=26&&r.bottom>26});if(s)document.documentElement.style.setProperty('--top',getComputedStyle(s).getPropertyValue('--bg'))};
addEventListener('scroll',tone,{passive:true});tone();

// ---- deploy simulation: works on the HTML list even without WebGL
const run={lane:-1,p:0,mode:'loop',wait:0,back:false,flash:0};
const light=(lane,p,bad)=>LANES.forEach((l,i)=>[...$('f'+i).children].forEach((li,j)=>{const on=i===lane&&(i===2?(p<=1.2?j<2&&p>=j-.05:j>1&&p>=j-.05):p>=j-.05);li.classList.toggle('lit',on&&!(bad&&j===3));li.classList.toggle('bad',on&&bad&&j===3)}));
const push=bad=>{Object.assign(run,{lane:0,p:0,mode:bad?'bad':'ok',wait:0,back:false});$('push').disabled=$('broken').disabled=true;$('say').textContent=bad?'Pushing a build that will fail its health check…':'Pushing to main…'};
$('push').onclick=()=>push(false);$('broken').onclick=()=>push(true);
const done=t=>{$('say').textContent=t;$('push').disabled=$('broken').disabled=false;run.wait=3;run.mode='rest'};
function step(dt,lane){
 if(run.mode==='ok'||run.mode==='bad'){
  if(run.back){run.p-=dt*1.1;if(run.p<=2){run.p=2;done('Health check failed. deploy.sh rolled back to the previous image, so visitors never saw the broken build.')}}
  else if(run.p<3)run.p=Math.min(3,run.p+dt*.95);
  else if((run.wait+=dt)>1.1){if(run.mode==='bad'){run.wait=0;run.back=true}else{run.flash=1;done('Health check passed. The new version is live.')}}
  light(0,run.p,run.mode==='bad'&&run.p>2.9);return}
 if(run.mode==='rest'){if((run.wait-=dt)<0)run.mode='loop';return}
 if(lane!==run.lane){run.lane=lane;run.p=0;run.wait=0}
 if(lane<0)return;
 if(reduce.matches)run.p=3;
 else if(run.p<3)run.p=Math.min(3,run.p+dt*.8);else if((run.wait+=dt)>1.4){run.p=0;run.wait=0}
 light(lane,run.p,false)}

// ---- crash simulation: a container dies, Docker brings it back. Facts from deploy/docker-compose.yml and deploy/Caddyfile
const FAILS={
 app:{unit:'sitecheck',steps:[['app crashes','the process is gone, exit code 137'],['What visitors notice','sitecheck answers with an error, this page stays up because Caddy serves it on its own'],['Docker starts it again','restart: unless-stopped, nobody has to log in'],['Health check passes','/healthz answers and Caddy sends visitors back to it']],end:'app is back. The check history survived, because the database lives on a volume and not in the container.'},
 monitor:{unit:'monitor',steps:[['monitor crashes','the process is gone, exit code 137'],['What visitors notice','nothing, no page depends on it',1],['Docker starts it again','restart: unless-stopped, nobody has to log in'],['Back to work','it re-checks the sites one minute after starting']],end:'monitor is back, and no visitor could tell it was gone.'},
 caddy:{unit:'caddy',steps:[['caddy crashes','the process is gone, exit code 137'],['What visitors notice','everything is offline, because all traffic goes through it'],['Docker starts it again','restart: unless-stopped, nobody has to log in'],['Back online','certificates live on a volume, so nothing has to be reissued']],end:'caddy is back. This is the one that hurts, so UptimeRobot also checks the server from outside every 5 minutes.'}};
// seconds at which each step lights up, UP is when the machine gets its power back
const WHEN=[0,1.1,3,4.4],UP=3,fail={on:null,t:0,fresh:false};
const failList=k=>{$('f3').innerHTML=FAILS[k].steps.map(([a,b])=>`<li class="srv"><b>${a}</b><span>${b}</span></li>`).join('')};failList('app');
const kill=k=>{if(fail.on)return;Object.assign(fail,{on:k,t:0,fresh:true});failList(k);$('kill').querySelectorAll('button').forEach(b=>{b.setAttribute('aria-disabled','true');b.classList.toggle('alt',b.dataset.c!==k)});$('fell').textContent=k+' is down.'};
$('kill').onclick=e=>{const b=e.target.closest('button');if(b)kill(b.dataset.c)};
function crash(dt){if(!fail.on)return;fail.t+=dt;[...$('f3').children].forEach((li,i)=>{const on=fail.t>=WHEN[i];const ok=i>1||FAILS[fail.on].steps[i][2];li.classList.toggle('bad',on&&!ok);li.classList.toggle('lit',on&&!!ok)});
 if(fail.t>5){$('fell').textContent=FAILS[fail.on].end;fail.on=null;$('kill').querySelectorAll('button').forEach(b=>b.removeAttribute('aria-disabled'))}}

// .has3d makes room for the rack between the text on phones, see rack.css
const root=document.documentElement.classList;root.add('has3d');
(async()=>{try{
await Promise.race([Promise.all([document.fonts.load('850 90px Archivo','aŠ'),document.fonts.load('600 40px Archivo','aŠ')]),new Promise(r=>setTimeout(r,2500))]);

const cv=$('c'), R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true});
R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.05;
R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;
const S=new THREE.Scene(), cam=new THREE.PerspectiveCamera(28,1,.1,200);
// reflections: a dark studio with soft boxes, that is what makes metal look like metal
const studio=()=>{const e=new THREE.Scene(),b=(w,h,x,y,z,k,c=0xffffff)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);e.add(m)};
 e.add(new THREE.Mesh(new THREE.BoxGeometry(24,16,24),new THREE.MeshBasicMaterial({color:0x1c2023,side:THREE.BackSide})));
 b(9,5,0,7.5,3,5);b(2.2,11,-10,1,6,9);b(1.2,11,-7,1,10,3);b(3,9,10,2,5,3.2,0xdfe8ff);b(10,3,2,-1,11,.9);b(3,10,8,2,-9,5,0xdfe8ff);b(3,10,-9,2,-8,5);b(8,1.2,0,5,-11,4);b(14,14,0,-7.8,0,.12);return e};
const pm=new THREE.PMREMGenerator(R);S.environment=pm.fromScene(studio(),.025).texture;S.environmentIntensity=1.05;
const sun=new THREE.DirectionalLight(0xffffff,2.9);sun.position.set(-7,13,11);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;
Object.assign(sun.shadow.camera,{left:-8,right:8,top:9,bottom:-7,near:1,far:40});S.add(sun,sun.target);sun.target.position.y=4;
// two lights from behind the camera's far side, they move with the view so the cabinet always has a bright edge
const rim=new THREE.DirectionalLight(0xc9dcf0,3.2),rim2=new THREE.DirectionalLight(0xc9dcf0,2.2);S.add(rim,rim2);

const M=(c,m=.1,r=.55,o={})=>new THREE.MeshStandardMaterial({color:c,metalness:m,roughness:r,...o});
// ---- surfaces: small tiling textures that keep metal and paint from looking like plastic
const tile=(n,f,srgb)=>{const c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d'),im=x.createImageData(n,n);f(im.data,n);x.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;t.userData={keep:true};return t};
const seed=(s=>()=>(s=s*16807%2147483647)/2147483647)(77);
const coatT=tile(256,(d,n)=>{for(let i=0;i<n*n;i++){const v=120+seed()*30;d[i*4]=d[i*4+1]=d[i*4+2]=v;d[i*4+3]=255}});
const brushT=tile(256,(d,n)=>{for(let y=0;y<n;y++){let v=128;const b=seed()*70-35;for(let x=0;x<n;x++){v+=(128+b-v)*.05+(seed()-.5)*9;const i=(y*n+x)*4;d[i]=d[i+1]=d[i+2]=v;d[i+3]=255}}});
const wearT=tile(256,(d,n)=>{const w=[...Array(12)].map(()=>[Math.round(seed()*5),Math.round(seed()*5),seed()*6.28,seed()]);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let v=0;for(const[a,b,p,k]of w)v+=Math.sin((x*a+(k>.5?1:-1)*y*b)/n*6.2832+p);const i=(y*n+x)*4;d[i]=d[i+1]=d[i+2]=218+v*4+seed()*10;d[i+3]=255}});wearT.repeat.set(.17,.17);
const metal=(c,m,r,brush,o={})=>new THREE.MeshStandardMaterial({color:c,metalness:m,roughness:r,roughnessMap:wearT,bumpMap:brush?brushT:coatT,bumpScale:brush?.35:.12,...o});
// texture size follows the real size of the part, whatever its shape
const fitUV=g=>{const p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv;for(let i=0;i<p.count;i++){const a=Math.abs(n.getX(i)),b=Math.abs(n.getY(i)),c=Math.abs(n.getZ(i));const[s,t]=a>b&&a>c?[p.getZ(i),p.getY(i)]:b>c?[p.getX(i),p.getZ(i)]:[p.getX(i),p.getY(i)];u.setXY(i,s*.9,t*.9)}return g};
const box=(w,h,d,mat,x=0,y=0,z=0,p=S,r=.02)=>{const m=new THREE.Mesh(fitUV(r?new RB(w,h,d,2,Math.min(r,w/2.1,h/2.1,d/2.1)):new THREE.BoxGeometry(w,h,d)),mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;p.add(m);return m};
const inst=(g,mat,list,p,shadow)=>{const m=new THREE.InstancedMesh(g,mat,list.length),q=new THREE.Matrix4();list.forEach((a,i)=>m.setMatrixAt(i,q.makeTranslation(...a)));m.castShadow=!!shadow;m.receiveShadow=true;p.add(m);return m};
const tex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');draw(x,w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=R.capabilities.getMaxAnisotropy();t.ctx=x;return t};
const F=(x,wt,px,font='Archivo, system-ui, sans-serif')=>x.font=`${wt} ${px}px ${font}`, MONO='ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace';

const sh=new THREE.Mesh(new THREE.PlaneGeometry(15,14),new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,map:tex(256,256,(x)=>{const g=x.createRadialGradient(128,128,20,128,128,126);g.addColorStop(0,'rgba(0,0,0,.8)');g.addColorStop(.42,'rgba(0,0,0,.4)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,256,256)})}));
sh.rotation.x=-Math.PI/2;sh.position.y=-.33;S.add(sh);
const glow=tex(64,64,x=>{const g=x.createRadialGradient(32,32,1,32,32,32);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.16,'rgba(255,255,255,.4)');g.addColorStop(.5,'rgba(255,255,255,.08)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64)});glow.userData={keep:true};
const haze=tex(64,8,x=>{const g=x.createLinearGradient(0,0,64,0);g.addColorStop(0,'#000');g.addColorStop(.5,'#fff');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(0,0,64,8)});haze.userData={keep:true};
const graze=tex(256,64,x=>{const g=x.createLinearGradient(0,0,256,0);g.addColorStop(0,'#fff');g.addColorStop(.12,'#7a7a7a');g.addColorStop(.35,'#1c1c1c');g.addColorStop(.65,'#1c1c1c');g.addColorStop(.88,'#7a7a7a');g.addColorStop(1,'#fff');x.fillStyle=g;x.fillRect(0,0,256,64);const v=x.createLinearGradient(0,0,0,64);v.addColorStop(0,'rgba(0,0,0,.75)');v.addColorStop(.2,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.35)');x.fillStyle=v;x.fillRect(0,0,256,64)});graze.userData={keep:true};
const strips=[];

// ---- drawing on a front panel: c is colour, b is depth. Both use hundredths of a scene unit
const hex=(c,b,x,y,w,h,s=2.5)=>{const H=s*1.732;const cell=(k,X,Y,r)=>{k.beginPath();for(let i=0;i<6;i++)k.lineTo(X+Math.sin(i*Math.PI/3)*r,Y+Math.cos(i*Math.PI/3)*r);k.closePath();k.fill()};
 for(let j=0,Y=y+s*.7;Y<y+h-s*.4;Y+=H,j++)for(let X=x+s*(j%2?1.5:.8);X<x+w-s*.5;X+=s*2){c.fillStyle='rgba(255,255,255,.16)';cell(c,X,Y+.28,s*.93);c.fillStyle='#030405';cell(c,X,Y,s*.9);b.fillStyle='#000';cell(b,X,Y,s*.9)}};
const slots=(c,b,x,y,w,h,s=5,l=20)=>{for(let Y=y;Y<y+h-1.5;Y+=s)for(let X=x;X<x+w-l*.6;X+=l+3){const L=Math.min(l,x+w-X);c.fillStyle='rgba(255,255,255,.2)';c.beginPath();c.roundRect(X,Y+.35,L,s*.5,s*.25);c.fill();c.fillStyle='#030405';c.beginPath();c.roundRect(X,Y,L,s*.5,s*.25);c.fill();b.fillStyle='#000';b.fillRect(X,Y,L,s*.5)}};
const well=(c,b,x,y,w,h,r=1.5,f='#050607')=>{c.fillStyle='rgba(255,255,255,.18)';c.beginPath();c.roundRect(x-.2,y-.1,w+.4,h+.7,r);c.fill();c.fillStyle=f;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();b.fillStyle='#000';b.fillRect(x,y,w,h)};
const silk=(c,s,x,y,px,col,wt=800,font)=>{c.fillStyle=col;c.textBaseline='middle';c.textAlign='left';F(c,wt,px,font);c.fillText(s,x,y+px*.05)};
const usb=(c,b,x,y)=>{well(c,b,x,y,11,4.6,.6,'#0b0d0f');c.fillStyle='#2457b8';c.fillRect(x+1.2,y+2.4,8.6,1.2)};
const button=(c,x,y,r,col)=>{const g=c.createLinearGradient(0,y-r,0,y+r);g.addColorStop(0,'#5a6265');g.addColorStop(1,'#15181a');c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,7);c.fill();c.strokeStyle=col;c.lineWidth=.7;c.beginPath();c.arc(x,y,r*.62,0,7);c.stroke()};
const rj=(c,b,x,y,up)=>{well(c,b,x,y,10.6,10,.5,'#060708');c.fillStyle='#17191a';c.fillRect(x+3,up?y+7.6:y,4.6,2.4);for(let i=0;i<8;i++){c.fillStyle='#b08a3a';c.fillRect(x+1.9+i*.9,up?y+.6:y+7.4,.4,2)}};

// ---- three servers. Same units in the same places, different hardware
const STY={
 graphite:{frame:0x3a4144,fm:.75,fr:.42,face:'#2a2f32',fmet:.55,frough:.5,ear:0x30363a,name:'#e6eaea',sub:'#9aa5a8',light:'#b9c0c2',lname:'#14181a',lsub:'#475155',bar:0xaeb6b9,side:'panel',cable:[0x3f5fc4,0xaab2b5,0x3f5fc4,0x59636a],led2:0x5b8cff,caddy:'#15181a',tab:'#3f66d8'},
 silver:{frame:0x868f93,fm:.9,fr:.34,face:'#a9b0b3',brush:1,fmet:.85,frough:.36,ear:0xaab1b4,name:'#101416',sub:'#39434a',light:'#c6cccd',lname:'#101416',lsub:'#39434a',bar:0xd4d9da,side:'mesh',cable:[0x2c3134,0x2f55c8,0x2c3134,0x8c979b],led2:0x5b8cff,caddy:'#8f979a',tab:'#23282b'},
 midnight:{frame:0x24292c,fm:.75,fr:.34,face:'#15191c',fmet:.5,frough:.42,ear:0x15191b,name:'#eef1f1',sub:'#8b969a',light:'#22282c',lname:'#eef1f1',lsub:'#8b969a',bar:0x3b4246,side:'glass',cable:[0x24292c,0x24292c,0x3f5fc4,0x24292c],led2:0x7fd8ff,caddy:'#0b0d0e',tab:'#4fbf88'}};

const rack=new THREE.Group(),all=rack,wall={'-1':new THREE.Group(),1:new THREE.Group()},roof=new THREE.Group();S.add(rack);
const U=.42, units={}, bodies=[], leds=[], banks=[], KW=4.34;let tScan,tTerm,order=[],style='';
const scan=(x,w,h,p,o)=>{x.fillStyle='#0f1416';x.fillRect(0,0,w,h);const ok=p>=1,g=ok&&o.grade,room=w-412-30;
 x.fillStyle=!g?'#2b3639':'AB'.includes(g)?'#1f8a55':'CD'.includes(g)?'#9a6a14':'#a63d2f';x.beginPath();x.roundRect(48,h/2-160,320,320,36);x.fill();
 x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';F(x,900,g?250:120);x.fillText(g||(ok?'?':Math.round(p*100)+'%'),208,h/2+12);x.textAlign='left';
 // the name breaks before its ending, then shrinks, then gets cut
 const line=(t,y)=>{let k=52;F(x,750,k);while(k>34&&x.measureText(t).width>room)F(x,750,k-=2);if(x.measureText(t).width>room){while(x.measureText(t+'…').width>room)t=t.slice(0,-1);t+='…'}x.fillText(t,412,y)};
 F(x,750,52);const dot=o.host.lastIndexOf('.');if(dot<1||x.measureText(o.host).width<=room)line(o.host,h/2-77);else{line(o.host.slice(0,dot),h/2-108);line(o.host.slice(dot),h/2-46)}
 x.fillStyle='#9caaad';F(x,600,46);x.fillText(g?o.score+'/100':ok?o.none:'checking headers…',412,h/2+30);
 const lit=g?o.score/5:ok?0:p*20;for(let i=0;i<20;i++){x.fillStyle=i<lit?'#4fbf88':'#2b3639';x.fillRect(412+i*28,h/2+92,20,44)}};
const TERM=['$ netscan 127.0.0.1 -p 22,8022,8765 --no-discovery','','╭─ 127.0.0.1  UP  3.0s ─────────────────────╮','│  Port  Proto  Service   Version / Banner  │','│  8022  tcp    unknown                     │','│  8765  tcp    unknown                     │','╰───────────────────────────────────────────╯','Hosts up 1 / 1 · Total open ports 2'],TL=TERM.join('\n').length;
const term=(x,w,h,n)=>{x.fillStyle='#070909';x.fillRect(0,0,w,h);x.textBaseline='top';x.textAlign='left';F(x,600,32,MONO);const k=Math.min(32,32*(w-60)/x.measureText(TERM[0]).width);F(x,600,k,MONO);const lh=(h-50)/8;TERM.forEach((s,i)=>{if(n<=0)return;x.fillStyle=i&&i<7?'#e3e8e5':'#4fbf88';x.fillText(s.slice(0,n),30,26+i*lh);n-=s.length+1})};
const led=(p,x,y,z,c=0x4fbf88,rate=1)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(.018,10,8),new THREE.MeshBasicMaterial({color:c,toneMapped:false}));m.material.userData.live=true;m.position.set(x,y,z);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:c,transparent:true,depthWrite:false,toneMapped:false}));s.material.userData.live=true;s.scale.setScalar(.3);m.add(s);p.add(m);leds.push({m,s,c:new THREE.Color(c),rate,ph:seed()*9,u:p.userData.u});return m};
// many small lights in one draw call
const bank=(u,list,c,rate,quiet)=>{const m=inst(new THREE.BoxGeometry(.022,.022,.012),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),list,u.g);m.material.userData.live=true;m.receiveShadow=false;banks.push({m,u,n:list.length,c:new THREE.Color(c),rate,quiet});m.setColorAt(0,new THREE.Color(0));return m};

function build(k){
 style=k;const s=STY[k];
 rack.traverse(o=>{if(o.geometry)o.geometry.dispose();for(const m of[].concat(o.material||[])){for(const t of[m.map,m.bumpMap])if(t&&!t.userData.keep)t.dispose();m.dispose()}});rack.clear();
 bodies.length=leds.length=banks.length=strips.length=0;for(const i in units)delete units[i];
 let top=7.86;const frame=metal(s.frame,s.fm,s.fr,s.brush), dark=metal(0x101315,.4,.6), steel=metal(0xc4cacc,.95,.25,1), shared=new Set([frame,dark,steel]);

 // cabinet: corner posts with square holes and unit numbers, sills, panels, fans on top
 for(const x of[-2.5,2.5])for(const z of[-2.3,2.3])box(.26,8.1,.26,frame,x,4.15,z,rack,.025);
 for(const y of[.14,8.14]){for(const z of[-2.3,2.3])box(5.26,.26,.26,frame,0,y,z,rack,.025);for(const x of[-2.5,2.5])box(.26,.26,4.7,frame,x,y,0,rack,.025)}
 const rail=tex(64,2048,(x,w,h)=>{x.clearRect(0,0,w,h);const u=h/7.6;for(let i=0;i<54;i++){const y=i*.1395*u+12;x.fillStyle='rgba(255,255,255,.22)';x.fillRect(21,y+1.5,23,21);x.fillStyle='#030405';x.fillRect(21,y,22,20)}x.fillStyle=k==='silver'?'#14181a':'#aab3b6';F(x,600,13);x.textAlign='center';for(let i=0;i<18;i++)x.fillText(18-i,53,i*.42*u+50)});
 for(const x of[-2.5,2.5]){const m=new THREE.Mesh(new THREE.PlaneGeometry(.24,7.6),new THREE.MeshStandardMaterial({map:rail,transparent:true,roughness:.6}));m.position.set(x,4.12,2.4325);m.receiveShadow=true;rack.add(m)}
 const topT=tex(1024,1024,(x,w)=>{x.fillStyle='#'+new THREE.Color(s.frame).lerp(new THREE.Color(0x000000),.25).getHexString();x.fillRect(0,0,w,w);for(const[a,b]of[[300,330],[724,330],[300,724],[724,724]]){x.fillStyle='#040506';x.beginPath();x.arc(a,b,165,0,7);x.fill();x.strokeStyle='#2a3033';x.lineWidth=26;for(let i=0;i<7;i++){x.beginPath();x.moveTo(a,b);x.quadraticCurveTo(a+Math.cos(i*.9)*90,b+Math.sin(i*.9)*90,a+Math.cos(i*.9+.6)*158,b+Math.sin(i*.9+.6)*158);x.stroke()}x.strokeStyle='#8d979a';x.lineWidth=5;for(const r of[40,80,120,160]){x.beginPath();x.arc(a,b,r,0,7);x.stroke()}x.beginPath();x.moveTo(a-165,b);x.lineTo(a+165,b);x.moveTo(a,b-165);x.lineTo(a,b+165);x.stroke();x.fillStyle='#23292b';x.beginPath();x.arc(a,b,38,0,7);x.fill()}});
 {const rack=roof;rack.clear();all.add(rack);box(5,.06,4.6,frame,0,8.2,0,rack);const m=new THREE.Mesh(new THREE.PlaneGeometry(4.7,4.3),new THREE.MeshStandardMaterial({map:topT,metalness:.5,roughness:.5}));m.rotation.x=-Math.PI/2;m.position.y=8.236;rack.add(m)}
 for(const x of[-2.3,2.3])for(const z of[-2.1,2.1]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.15,28),dark);w.rotation.z=Math.PI/2;w.position.set(x,-.12,z);rack.add(w);box(.3,.05,.34,steel,x,.02,z,rack)}
 for(const e of[-1,1]){const x=e*2.5,rack=wall[e];rack.clear();all.add(rack);
  if(s.side==='glass'){const g=new THREE.Mesh(new THREE.BoxGeometry(.05,7.72,4.34),new THREE.MeshPhysicalMaterial({color:0x0b1013,transparent:true,opacity:.3,roughness:.06,metalness:0,clearcoat:1,clearcoatRoughness:.03}));g.position.set(x,4.14,0);rack.add(g);
   for(const z of[1.9,-1.9]){const b=new THREE.Mesh(new THREE.BoxGeometry(.035,7.4,.035),new THREE.MeshBasicMaterial({color:0xd6efff,toneMapped:false}));b.position.set(e*2.42,4.14,z);rack.add(b);
    for(const w of[.5,1.6]){const h=new THREE.Mesh(new THREE.PlaneGeometry(w,7.9),new THREE.MeshBasicMaterial({map:haze,color:0x6fc0ff,transparent:true,opacity:w<1?.55:.22,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}));h.rotation.y=Math.PI/2;h.position.set(e*2.41,4.14,z);rack.add(h);strips.push([h.material,h.material.opacity])}strips.push([b.material,1,b.material.color.clone()])}}
  else{box(.05,7.8,4.4,frame,x,4.14,0,rack,0);const l=[];
   if(s.side==='mesh'){const t=tex(1024,1820,(c,w,h)=>{c.fillStyle='#fff';c.fillRect(0,0,w,h);c.fillStyle='#050607';for(let j=0;j<86;j++)for(let i=0;i<41;i++){c.beginPath();c.arc(36+i*23.4+(j%2)*11.7,34+j*20.4,7.6,0,7);c.fill()}});const m=new THREE.Mesh(new THREE.PlaneGeometry(4.1,7.3),new THREE.MeshStandardMaterial({color:s.frame,map:t,metalness:.85,roughness:.42}));m.rotation.y=e*Math.PI/2;m.position.set(x+e*.028,4.14,0);m.receiveShadow=true;rack.add(m)}
   else{for(const y of[2.3,6])box(.04,3.45,4,frame,x+e*.03,y,0,rack,.02);for(let i=0;i<9;i++)for(const y of[.95,7.1])l.push([x+e*.055,y+i*.07,0]);inst(new THREE.BoxGeometry(.012,.032,3),dark,l,rack);box(.05,.5,.16,dark,x+e*.055,4.14,1.72,rack,.02);box(.05,.3,.05,steel,x+e*.085,4.14,1.72,rack,.02)}}}
 {const back=new THREE.Mesh(new THREE.PlaneGeometry(4.74,7.8),new THREE.MeshBasicMaterial({color:0x020303}));back.position.set(0,4.1,-1.75);rack.add(back)}

 const nuts=[];
 function unit(id,n,go,tipText,o,draw){
  const h=n*U-.022,y=top-n*U/2;top-=n*U;const g=new THREE.Group(),u=units[id]={g,h,y,go,tip:tipText,out:0,want:0,id,pw:1};g.position.y=y;g.userData.u=u;rack.add(g);
  const face=o.face||s.face,body=metal(k==='silver'?0x9aa2a5:0x23282a,.8,.4,1),plate=metal(face,s.fmet,s.frough,s.brush);
  bodies.push(box(4.36,h-.03,4.2,body,0,0,.1,g,.01),box(KW,h,.09,plate,0,0,2.235,g,.018));
  // rack ears with screws
  const ear=metal(o.ear||s.ear,s.fmet,s.frough,s.brush);for(const e of[-1,1]){bodies.push(box(.2,h,.05,ear,e*2.27,0,2.245,g,.012));for(const v of n===1?[0]:[-1,1])nuts.push([g,e*2.28,v*(h/2-.12)])}
  const px=2048/KW,H=Math.round(h*px),cc=document.createElement('canvas'),bc=document.createElement('canvas');cc.width=2048;cc.height=H;bc.width=1024;bc.height=H>>1;const c=cc.getContext('2d'),b=bc.getContext('2d');
  c.scale(px/100,px/100);b.scale(px/200,px/200);const hh=h*100;c.fillStyle=face;c.fillRect(0,0,434,hh);b.fillStyle='#999';b.fillRect(0,0,434,hh);
  if(s.brush)for(let i=0;i<hh*5;i++){c.fillStyle=`rgba(${seed()>.5?'255,255,255':'0,0,0'},${seed()*.07})`;c.fillRect(0,i/5,434,.2)}
  draw(c,b,hh,o);
  const a=c.createLinearGradient(0,0,0,7);a.addColorStop(0,'rgba(0,0,0,.55)');a.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=a;c.fillRect(0,0,434,7);c.fillStyle='rgba(255,255,255,.16)';c.fillRect(0,.5,434,.35);
  const map=new THREE.CanvasTexture(cc);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=16;const bump=new THREE.CanvasTexture(bc);bump.anisotropy=8;
  const f=new THREE.Mesh(new THREE.PlaneGeometry(KW-.02,h-.02),new THREE.MeshStandardMaterial({map,bumpMap:bump,bumpScale:2.2,metalness:s.fmet*.8,roughness:s.frough+.06}));f.position.z=2.2815;f.receiveShadow=true;g.add(f);
  // rear: two power supplies, fans, ports
  const rear=tex(1024,Math.round(1024*h/4.3),(x,w,H2)=>{x.fillStyle=k==='midnight'?'#15191b':'#596266';x.fillRect(0,0,w,H2);const q=H2/h/100;x.scale(q,q);const hh=h*100,z=c;for(let i=0;i<2;i++){const X=8+i*46;x.fillStyle='#2b3134';x.fillRect(X,3,42,Math.min(hh-6,34));x.fillStyle='#070809';x.beginPath();x.arc(X+27,3+Math.min(hh-6,34)/2,12,0,7);x.fill();x.strokeStyle='#7c878b';x.lineWidth=1;for(const r of[4,8,12]){x.beginPath();x.arc(X+27,3+Math.min(hh-6,34)/2,r,0,7);x.stroke()}x.fillStyle='#0a0b0c';x.fillRect(X+3,8,9,12)}
   for(let X=112;X<300;X+=hh>60?56:34){const r=Math.min(hh/2-4,hh>60?25:15);x.fillStyle='#050607';x.beginPath();x.arc(X+r,hh/2,r,0,7);x.fill();x.strokeStyle='#6d787c';x.lineWidth=.9;for(let e=r;e>2;e-=4.5){x.beginPath();x.arc(X+r,hh/2,e,0,7);x.stroke()}}
   for(let i=0;i<6;i++){x.fillStyle='#050607';x.fillRect(318+i*15,hh/2-6,11.5,10)}});
  const rm=new THREE.Mesh(new THREE.PlaneGeometry(4.3,h-.04),new THREE.MeshStandardMaterial({map:rear,metalness:.6,roughness:.45}));rm.rotation.y=Math.PI;rm.position.z=-2.004;g.add(rm);led(g,1.7,h/2-.08,-2.02);
  u.X=X=>X/100-KW/2;u.Y=Y=>h/2-Y/100;return u}
 const grip=u=>{for(const e of[-1,1]){const x=e*2.27,a=u.h*.36,c=new THREE.CatmullRomCurve3([[x,a,2.26],[x,a,2.42],[x,a-.05,2.5],[x,0,2.5],[x,-a+.05,2.5],[x,-a,2.42],[x,-a,2.26]].map(v=>new THREE.Vector3(...v)),false,'catmullrom',.15);const m=new THREE.Mesh(new THREE.TubeGeometry(c,40,.032,10),metal(s.bar,.95,.24));m.castShadow=true;u.g.add(m);for(const v of[a,-a]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.03,18),steel);w.rotation.x=Math.PI/2;w.position.set(x,v,2.28);u.g.add(w)}}};
 const oled=(u,X,Y,w,h,draw)=>{const t=tex(Math.round(w*8),Math.round(h*8),(x,W,H)=>{x.fillStyle='#04070a';x.fillRect(0,0,W,H);x.scale(8,8);draw(x,w,h)});const m=new THREE.Mesh(new THREE.PlaneGeometry(w/100,h/100),new THREE.MeshBasicMaterial({map:t,toneMapped:false}));m.position.set(u.X(X+w/2),u.Y(Y+h/2),2.284);u.g.add(m)};
 // glass adds only its reflection
 const glass=(u,w,h,x)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshPhysicalMaterial({color:0,roughness:.05,metalness:0,clearcoat:1,clearcoatRoughness:.04,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));m.material.userData.live=true;m.position.set(x,0,2.352);u.g.add(m)};
 const screen=(u,w,h,x,draw)=>{for(const[a,b,X,Y]of[[w+.12,.05,x,h/2+.03],[w+.12,.05,x,-h/2-.03],[.05,h+.1,x-w/2-.035,0],[.05,h+.1,x+w/2+.035,0]])box(a,b,.12,metal(0x0c0e10,.3,.35),X,Y,2.3,u.g,.02);const t=tex(1024,Math.round(1024*h/w),draw);const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:t,toneMapped:false}));m.position.set(x,0,2.322);u.g.add(m);glass(u,w,h,x);return t};

 // drive carriers: one drawing on many boxes
 const carriers=(u,list,w,h,W,H,front,deep=.1)=>{const t=tex(W,H,(x)=>{x.scale(W/w/100,H/h/100);front(x,w*100,h*100)}),sideM=metal(s.caddy,.5,.5),fm=new THREE.MeshStandardMaterial({map:t,metalness:k==='silver'?.8:.45,roughness:k==='silver'?.36:.45});const m=new THREE.InstancedMesh(new THREE.BoxGeometry(w,h,deep),[sideM,sideM,sideM,sideM,fm,sideM],list.length),q=new THREE.Matrix4();list.forEach((a,i)=>m.setMatrixAt(i,q.makeTranslation(a[0],a[1],2.24+deep/2)));m.castShadow=m.receiveShadow=true;u.g.add(m)};
 const cg=(x,w,h)=>{const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,k==='silver'?'#c3c9cb':'#3a4145');g.addColorStop(.08,s.caddy);g.addColorStop(1,k==='silver'?'#7a8286':'#0a0c0d');x.fillStyle=g;x.fillRect(0,0,w,h)};
 const sff=(u,x0,cols,rows,Y0,pitch,h)=>{const l=[],a=[],b=[];for(let r=0;r<rows;r++)for(let i=0;i<cols;i++){const x=u.X(x0+i*pitch+pitch/2),y=u.Y(Y0+r*(h+4)+h/2);l.push([x,y]);a.push([x-.035,y+h/200-.05,2.345]);b.push([x+.035,y+h/200-.05,2.345])}
  carriers(u,l,pitch/100-.012,h/100,96,Math.round(96*h/(pitch-1.2)),(x,w,H)=>{cg(x,w,H);x.fillStyle='#050607';for(let j=0;j<Math.floor((H-34)/3.6);j++)for(let i=0;i<3;i++){x.beginPath();x.arc(w/2-3.6+i*3.6+(j%2)*1.2-.6,13+j*3.6,1.25,0,7);x.fill()}
   const g=x.createLinearGradient(0,0,w,0);g.addColorStop(0,'#7d8689');g.addColorStop(.4,'#dfe3e4');g.addColorStop(1,'#6a7376');x.fillStyle=k==='midnight'?'#22282b':g;x.beginPath();x.roundRect(w*.22,H-19,w*.56,13,1);x.fill();x.fillStyle=s.tab;x.fillRect(w*.22,H-5,w*.56,3);x.strokeStyle='#000';x.lineWidth=.7;x.strokeRect(0,0,w,H)});
  bank(u,a,0x4fd08c,5);bank(u,b,s.led2,.6,true)};
 const lff=(u,x0,cols,rows,Y0,w,h)=>{const l=[],a=[],b=[];for(let r=0;r<rows;r++)for(let i=0;i<cols;i++){const x=u.X(x0+i*w+w/2),y=u.Y(Y0+r*h+h/2);l.push([x,y]);a.push([x+w/200-.06,y+.035,2.345]);b.push([x+w/200-.06,y-.035,2.345])}
  carriers(u,l,w/100-.016,h/100-.016,512,Math.round(512*(h-1.6)/(w-1.6)),(x,W,H)=>{cg(x,W,H);x.fillStyle='#050607';for(let j=0;j<Math.floor((H-5)/3.4);j++)for(let i=0;i<Math.floor(W*.55/3.6);i++){x.beginPath();x.arc(5+i*3.6+(j%2)*1.8,4.5+j*3.4,1.25,0,7);x.fill()}
   const g=x.createLinearGradient(0,4,0,H-4);g.addColorStop(0,'#eef0f0');g.addColorStop(.5,'#a7afb2');g.addColorStop(1,'#666f72');x.fillStyle=k==='midnight'?'#23292c':g;x.beginPath();x.roundRect(W*.64,4,W*.2,H-8,1.5);x.fill();x.fillStyle=s.tab;x.fillRect(W*.85,4,3,H-8);x.strokeStyle='#000';x.lineWidth=.8;x.strokeRect(0,0,W,H)});
  bank(u,a,0x4fd08c,5);bank(u,b,s.led2,.6,true)};

 // 1 network switch
 let u=unit('network',1,'experience','Network, see my experience',{},(c,b,h)=>{silk(c,'network',19,h/2,17,s.name);for(let i=0;i<16;i++)for(let r=0;r<2;r++)rj(c,b,128+i*12.3+Math.floor(i/4)*2,r?20.5:7,!r);for(let i=0;i<4;i++)for(let r=0;r<2;r++)well(c,b,342+i*17,r?20.5:7.5,14,8.5,.5,'#0a0c0d')});
 {const at=(i,r)=>[u.X(128+i*12.3+Math.floor(i/4)*2+5.3),u.Y(r?25.5:12)],l=[];for(let i=0;i<16;i++)for(let r=0;r<2;r++){const[x,y]=at(i,r);l.push([x-.035,y+(r?-.075:.075),2.286])}bank(u,l,0x5fe0a0,8);
  const list=[];for(let i=0;i<16;i++)for(let r=0;r<2;r++)if(![3,10,14].includes(i)||r===0&&i!==10)list.push([i,r]);
  const plugG=fitUV(new RB(.092,.08,.13,2,.012)),bootG=fitUV(new RB(.07,.062,.12,2,.02)),n=list.length;
  list.forEach(([i,r],j)=>{const[a,b]=at(i,r),q=j/n,col=s.cable[(i+r)%4],lane=(15-i)*.021;
   const c=new THREE.CatmullRomCurve3([[a,b,2.3],[a,b,2.5],[a+.04,b-.03,2.62+r*.05+lane*.3],[a+.22,b-.1-lane*.25-r*.03,2.72+r*.05],[(a+2.3)/2+.1,-.17-lane*.35-r*.06,2.74+r*.05],[2.26,-.2-lane*.6-r*.05,2.7+r*.05],[2.46+(i%4)*.045,-.62-lane,2.6+r*.06],[2.44+(i%4)*.045,-2.2,2.52+r*.05],[2.44+(i%4)*.045,-4.4,2.52+r*.05],[2.5+(i%4)*.04,-6.1,2.5+r*.04],[2.6,-6.9,2.25]].map(v=>new THREE.Vector3(...v)));
   const m=new THREE.Mesh(new THREE.TubeGeometry(c,72,.021,7),metal(col,0,.42));m.castShadow=true;m.receiveShadow=true;u.g.add(m);
   const p=new THREE.Mesh(plugG,metal(0xb9c2c4,.1,.25));p.position.set(a,b,2.32);u.g.add(p);const o=new THREE.Mesh(bootG,metal(col,0,.5));o.position.set(a,b,2.43);o.castShadow=true;u.g.add(o)});
  for(const y of[-1.5,-3,-4.5])box(.27,.1,.17,dark,2.51,y,2.55,u.g,.03)}

 // 2 caddy
 u=unit('caddy',1,'serve','Caddy, HTTPS',{},(c,b,h)=>{silk(c,'caddy',19,h/2,17,s.name);if(k==='silver')slots(c,b,196,8,176,24,5.2,26);else hex(c,b,196,6,176,27,k==='graphite'?2.6:2);usb(c,b,381,9);usb(c,b,381,20);button(c,408,h/2,6,'#7fe0ad')});
 oled(u,92,9,92,20,(x,w,h)=>{F(x,650,13);x.fillStyle='#7fe8b4';x.textBaseline='middle';x.fillText('https  :443',7,h/2+.8)});led(u.g,u.X(425),0,2.29,0x4fd08c,5);

 // 3 sitecheck
 u=unit('sitecheck',3,'sitecheck','sitecheck',{face:s.light,ear:s.light},(c,b,h)=>{silk(c,'sitecheck',14,30,31,s.lname,850);silk(c,'fastapi, docker',26,57,11.5,s.lsub,600);c.fillStyle='#1f9d62';c.beginPath();c.arc(19,57,2.6,0,7);c.fill();if(k==='silver')slots(c,b,15,76,176,34,6.5,40);else hex(c,b,14,74,178,38,3)});grip(u);
 tScan=screen(u,2.05,.98,.99,(x,w,h)=>scan(x,w,h,1,chk.shown));
 // 4 netscan
 u=unit('netscan',3,'netscan','netscan',{},(c,b,h)=>{silk(c,'netscan',14,30,25,s.name,850);silk(c,'python, asyncio',15,54,11.5,s.sub,600);if(k==='silver')slots(c,b,15,74,128,34,6.5,28);else hex(c,b,14,72,130,40,3)});grip(u);
 tTerm=screen(u,2.5,1.04,.77,(x,w,h)=>term(x,w,h,TL));

 // 5 docker: small disks, large disks or blades
 u=unit('docker',4,'ship','Docker, see how it ships',{},(c,b,h)=>{well(c,b,136,5,290,h-10,1);silk(c,'docker',14,34,27,s.name,850);silk(c,'containers',15,60,11.5,s.sub,600);if(real){silk(c,real.sha,15,82,11.5,k==='silver'?'#0f6b41':'#7fe0ad',650,MONO);silk(c,real.day,15,98,11.5,s.sub,600)}usb(c,b,15,136);usb(c,b,32,136);button(c,62,138,7,'#7fe0ad')});grip(u);
 if(k==='graphite')sff(u,137,17,2,8,17,72);else if(k==='silver')lff(u,137,3,6,7,96,25.2);
 else{const l=[],a=[],b=[];for(let i=0;i<8;i++){const x=u.X(137+i*36+18);l.push([x,0]);for(let j=0;j<4;j++)a.push([x-.09+j*.06,.36,2.385]);b.push([x,.27,2.385])}
  carriers(u,l,.345,1.52,256,1128,(x,w,H)=>{cg(x,w,H);x.fillStyle='#050607';x.beginPath();x.roundRect(5,29,w-10,14,1);x.fill();for(let j=0;j<17;j++)for(let i=0;i<7;i++){x.beginPath();x.arc(6+i*3.8+(j%2)*1.4,60+j*3.6,1.35,0,7);x.fill()}x.fillStyle='#1b2023';x.fillRect(5,46,w-10,8);x.fillStyle='#050607';x.fillRect(7,125,9,6);x.fillRect(18,125,9,6);x.strokeStyle='#000';x.lineWidth=1.2;x.strokeRect(0,0,w,H)},.14);
  for(const y of[.63,-.63])for(let i=0;i<8;i++)box(.24,.16,.08,metal(0x59636a,.9,.3),l[i][0],y,2.4,u.g,.025);bank(u,a,0x4fd08c,6);bank(u,b,s.led2,.5,true)}

 // 6 sqlite
 u=unit('sqlite',2,'serve','SQLite, check history',{},(c,b,h)=>{well(c,b,136,4,276,h-8,1);silk(c,'sqlite',14,32,24,s.name,850);if(k==='silver')slots(c,b,15,54,108,20,6,24);else hex(c,b,14,52,110,22,2.6)});
 if(k==='graphite')lff(u,137,3,3,5,91,23.4);else sff(u,137,k==='silver'?16:22,1,6,k==='silver'?17:12.4,68);led(u.g,u.X(424),0,2.29,0x4fd08c,2);

 // 7 monitor
 u=unit('monitor',1,'watch','Monitor',{},(c,b,h)=>{silk(c,'monitor',19,h/2,17,s.name);usb(c,b,372,9);usb(c,b,372,20);button(c,402,h/2,7,'#7fe0ad')});
 oled(u,112,6,248,27,(x,w,h)=>{x.strokeStyle='#123d2b';x.lineWidth=.3;for(let i=0;i<w;i+=8){x.beginPath();x.moveTo(i,0);x.lineTo(i,h);x.stroke()}x.strokeStyle='#6ff0b0';x.lineWidth=1.5;x.lineJoin='round';x.beginPath();x.moveTo(4,h/2);for(let i=0;i<5;i++){const a=22+i*46;x.lineTo(a,h/2);x.lineTo(a+4,h/2-9);x.lineTo(a+9,h/2+8);x.lineTo(a+13,h/2)}x.lineTo(w-4,h/2);x.stroke()});led(u.g,u.X(421),0,2.29,0x4fd08c,1);

 // 8 battery backup
 u=unit('power',2,'skills','Power',{},(c,b,h)=>{if(k==='silver'){slots(c,b,14,10,150,60,6.5,34);slots(c,b,272,10,150,60,6.5,34)}else{hex(c,b,12,8,152,64,3.2);hex(c,b,270,8,152,64,3.2)}button(c,254,h/2,8,'#7fe0ad');well(c,b,176,14,64,h-28,2)});
 oled(u,179,17,58,h2(u)-34,(x,w,h)=>{x.strokeStyle='#cfe8ff';x.lineWidth=1.6;x.strokeRect(10,h/2-9,34,18);x.fillStyle='#cfe8ff';x.fillRect(45,h/2-4,3,8);for(let i=0;i<4;i++)x.fillRect(13+i*7.6,h/2-6,5.4,12)});

 // screws on every ear
 {const by=new Map();nuts.forEach(([g,x,y])=>by.set(g,[...(by.get(g)||[]),[x,y,2.284]]));const head=new THREE.CylinderGeometry(.05,.054,.028,20).rotateX(Math.PI/2);for(const[g,l]of by){inst(head,metal(0xb4bbbd,.95,.3),l,g,true);inst(new THREE.BoxGeometry(.055,.012,.004),dark,l.map(([x,y,z])=>[x,y,z+.0145]),g);inst(new THREE.BoxGeometry(.012,.055,.004),dark,l.map(([x,y,z])=>[x,y,z+.0145]),g)}}
 // rear cable bundle
 for(let i=0;i<9;i++){const o=(i%3)*.07,z=Math.floor(i/3)*.06;const c=new THREE.CatmullRomCurve3([[1.5+o*2,7.6-i*.6,-2.02],[1.75+o,7.3-i*.6,-2.35-z],[1.95+o,6.6-i*.5,-2.42-z],[1.95+o,3,-2.42-z],[1.9+o,1,-2.36-z],[1.6+o,.6,-2.1]].map(v=>new THREE.Vector3(...v)));const m=new THREE.Mesh(new THREE.TubeGeometry(c,50,.03,7),metal(s.cable[i%4],0,.45));m.castShadow=true;rack.add(m)}

 order=Object.values(units);
 // the light strips falling on the sides of the machines, and light that leaks around a machine that is pulled out
 order.forEach(u=>{const add=(g,o,p)=>{const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,...o}));m.material.userData.live=true;p.add(m);return m};
  if(s.side==='glass')for(const e of[-1,1]){const m=add(new THREE.PlaneGeometry(4.1,u.h-.04),{map:graze,color:0x7fbfff,opacity:.34},u.g);m.rotation.y=e*Math.PI/2;m.position.set(e*2.186,0,.1);strips.push([m.material,.34])}
  const W=5.9,H=u.h+1.2,t=tex(384,Math.round(384*H/W),(x,w,h)=>{const q=w/W;x.fillStyle='#000';x.fillRect(0,0,w,h);for(const[b,a]of[[.5,.5],[.22,.7],[.06,1]]){x.shadowColor=`rgba(255,255,255,${a})`;x.shadowBlur=b*q;x.fillStyle='#fff';x.fillRect(w/2-2.2*q,h/2-u.h/2*q,4.4*q,u.h*q)}});
  u.edge=add(new THREE.PlaneGeometry(W,H),{map:t,color:0x9fd6ff,opacity:0},all);u.edge.position.set(0,u.y,2.2);u.edge.visible=false});
 order.forEach((u,i)=>{const set=new Set();u.g.traverse(o=>{for(const m of[].concat(o.material||[]))if(!m.userData.live&&!shared.has(m))set.add(m);if(o.isMesh)o.userData.id=u.id});u.mats=[...set].map(m=>[m,m.color.clone()]);u.at=.45+i*.17})
}
const h2=u=>u.h*100;

// ---- power-on: units light up from the top down when the visit starts at the top of the page
build('midnight');
let boot=reduce.matches||location.hash||scrollY>40?-1:0, curtain=true;rb.opened(()=>curtain=false);
const SUN=sun.intensity,RIM=rim.intensity,ENV=S.environmentIntensity;
const power=(u,p)=>{u.pw=p;u.mats.forEach(([m,c])=>m.color.copy(c).multiplyScalar(m.isMeshBasicMaterial?p:.25+.75*p))};
const room=k=>{sun.intensity=SUN*(.22+.78*k);rim.intensity=RIM*(1.5-.5*k);rim2.intensity=RIM*.7*(1.6-.6*k);S.environmentIntensity=ENV*(.42+.58*k);strips.forEach(([m,v,c])=>c?m.color.copy(c).multiplyScalar(.04+.96*k):m.isLight?m.intensity=v*k:m.opacity=v*k)};
const smooth=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
// where each machine waits before it flies in: x, y, z, two turns
const FAR=[[-1.6,1.9,2.6,.5,-.5],[2.2,1.3,1.8,-.4,.45],[-2.1,.9,3,.3,-.6],[1.7,.1,2.2,-.35,.5],[-1.2,-.5,3.4,.25,-.4],[2.2,-1.1,2.4,.4,.55],[-2,-1.5,2.2,-.5,-.5],[1.4,-1.7,2.8,.35,.45]];
// how far each one slides out when the whole rack comes apart
const STAG=[0,.75,1.9,1.05,2.1,.7,1.45,.3];
let open=0,shell=0,fly=0;
const dim=()=>{order.forEach(u=>{power(u,0);u.fly=1;u.in=false});room(0);fly=1;shell=1};if(boot===0)dim();
function booting(dt){boot+=dt;let all=true;
 // scrolling away finishes the start at once, so no section is ever shown half lit
 if(pos>.2)boot=9;
 order.forEach((u,i)=>{const k=Math.min(1,Math.max(0,(boot-.3-i*.13)/.85));u.fly=1-(k<.5?4*k*k*k:1-Math.pow(2-2*k,3)/2);
  if(k>.93&&!u.in){u.in=true;if(boot<8)burst(u)}
  const t=(boot-.95-i*.13)/.32,p=t<=0?0:t>=1?1:t<.3?t/.3*.7:t<.5?.35:.35+(t-.5)*1.3;
  if(p>0&&u.pw===0){if(u===units.sitecheck)scanP=0;if(u===units.netscan)termN=0}
  if(p!==u.pw)power(u,p);if(p<1||k<1)all=false});
 fly=1-smooth(1.5,2.4,boot);room(smooth(.6,2.2,boot));
 if(all&&boot>2.4){boot=-1;fly=0}}

// ---- air: fine dust, a few soft lights out of focus, sparks when metal meets metal
const air=(n,size,opacity,spread)=>{const p=new Float32Array(n*3);for(let i=0;i<n;i++){p[i*3]=(seed()-.5)*spread[0];p[i*3+1]=seed()*spread[1]-1;p[i*3+2]=(seed()-.5)*spread[2]}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));const m=new THREE.Points(g,new THREE.PointsMaterial({map:glow,color:0xcfe6ff,size,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending}));m.frustumCulled=false;m.userData={spread,vy:.12+seed()*.05};S.add(m);return m};
const dust=reduce.matches?[]:[air(innerWidth<820?160:420,.1,.85,[20,12,18]),air(innerWidth<820?6:16,1.2,.11,[18,11,14])];
const SP=reduce.matches?0:320,sparkP=new Float32Array(SP*3),sparkV=new Float32Array(SP*3),sparkL=new Float32Array(SP),sparkC=new Float32Array(SP*3);let sparkI=0,hot=0;
const sparks=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({map:glow,size:.16,transparent:true,vertexColors:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
sparks.geometry.setAttribute('position',new THREE.BufferAttribute(sparkP,3));sparks.geometry.setAttribute('color',new THREE.BufferAttribute(sparkC,3));sparks.frustumCulled=false;S.add(sparks);
function burst(u,n=34){for(let j=0;j<n&&SP;j++){const i=sparkI++%SP,e=j%2?1:-1;sparkP[i*3]=e*(2.2+seed()*.2);sparkP[i*3+1]=u.y+(seed()-.5)*u.h;sparkP[i*3+2]=2.4;sparkV[i*3]=e*(.6+seed()*2.6);sparkV[i*3+1]=seed()*2.6-.6;sparkV[i*3+2]=.8+seed()*3;sparkL[i]=.5+seed()*.5}}
function airing(dt,push){
 dust.forEach((m,k)=>{const p=m.geometry.attributes.position,a=p.array,[w,h]=m.userData.spread;for(let i=0;i<a.length;i+=3){a[i]+=Math.sin(clock*.3+i)*.0025;a[i+1]+=dt*(m.userData.vy*(1+(i%5)*.3)+push*(k?3:6));if(a[i+1]>h-1)a[i+1]-=h;else if(a[i+1]<-1)a[i+1]+=h}p.needsUpdate=true});
 let live=false;for(let i=0;i<SP;i++){if(sparkL[i]>0){live=true;sparkL[i]-=dt;sparkV[i*3+1]-=dt*5;for(let k=0;k<3;k++)sparkP[i*3+k]+=sparkV[i*3+k]*dt}const l=Math.max(0,sparkL[i])*2;sparkC[i*3]=l*(hot?1.5:.75);sparkC[i*3+1]=l*(hot?.55:.92);sparkC[i*3+2]=l*(hot?.2:1.1)}
 sparks.visible=live;if(live){sparks.geometry.attributes.position.needsUpdate=true;sparks.geometry.attributes.color.needsUpdate=true}}

// ---- pipeline lanes on three sides of the rack
const lanes=LANES.map((l,i)=>{const g=new THREE.Group();g.rotation.y=[Math.PI/2,Math.PI,-Math.PI/2][i];S.add(g);
 const pts=[],slabs=l.map(([a,b,s],j)=>{const x=(j%2?.55:-.55),y=7-j*1.95,z=3.9;pts.push(new THREE.Vector3(x,y,z+.55));
  const m=box(4,1.2,.24,M(s?0x2f5a47:0x3a4347,.2,.45,{emissive:0x4fbf88,emissiveIntensity:0}),x,y,z,g,.08);
  const t=tex(1200,360,(c,w,h)=>{c.textBaseline='middle';c.fillStyle='#f1f5f3';F(c,850,118);c.fillText(a,70,h*.38);c.fillStyle=s?'#a9e6c6':'#b4c0c3';F(c,600,60);let q=b;while(c.measureText(q).width>1070)q=q.replace(/ [^ ]+$/,'');c.fillText(s&&i===0?'health check':q.replace(/ (or|on|to|a)$/,''),72,h*.74);if(!s){c.strokeStyle='#8b999c';c.setLineDash([26,18]);c.lineWidth=6;c.beginPath();c.roundRect(10,10,w-20,h-20,26);c.stroke()}});
  const f=new THREE.Mesh(new THREE.PlaneGeometry(3.96,1.17),new THREE.MeshBasicMaterial({map:t,transparent:true}));f.position.z=.125;m.add(f);return m});
 for(let j=0;j<3;j++){if(i===2&&j===1)continue;const a=pts[j],b=pts[j+1],x=(a.x+b.x)/2;const m=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.75,10),M(0x9caaad,.6,.3));m.position.set(x,(a.y+b.y)/2,3.9);g.add(m)}
 const pk=new THREE.Mesh(new RB(.3,.3,.3,3,.06),new THREE.MeshBasicMaterial({color:0x4fbf88}));const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0x4fbf88,transparent:true,depthWrite:false}));sp.scale.setScalar(2);pk.add(sp);g.add(pk);
 return{g,pts,slabs,pk,sp,k:0}});

// F0 is the width of the centred frame, --w in rack.css: the rack's place and size follow it, not the window
// ---- camera keyframes, one per section: target, yaw, pitch, box that must fit
const uy=id=>units[id].y, T=Math.PI*2;
const KEY={top:[[-.45,4,0],-.5,.13,8.6,9.4],about:[[.4,4.5,.6],-.62,.2,11.4,11.6],sitecheck:[[-.1,uy('sitecheck'),3.4],.3,.2,6.3,3.4],netscan:[[-.1,uy('netscan'),3.4],.12,.3,6.3,3.4],ship:[[0,4.1,0],Math.PI/2+.16,.06,8.3,9],serve:[[0,4.1,0],Math.PI+.16,.06,8.3,9],watch:[[0,4.1,0],Math.PI*1.5-.16,.06,8.3,9],break:[[0,4.1,0],T-.42,.1,8.3,9.4],experience:[[.2,7.1,2.4],.42,.34,6.4,3.8],skills:[[0,4.2,0],-.55,.55,8.6,9.6],contact:[[0,4.1,0],T-.5,.02,7.8,9.4]};
// on phones the whole cabinet stays in the picture, with the machine of the section pulled out
const PHONE={sitecheck:[[0,4.2,.4],.3,.14,8.8,9.6],netscan:[[0,4.2,.4],.14,.16,8.8,9.6]};
const wideKeys=secs.map(s=>KEY[s.id]),phoneKeys=secs.map(s=>PHONE[s.id]||KEY[s.id]);let keys=wideKeys,W,H,F0,narrow,anch=[];
// ---- phones: the rack stands in the text, once per section. Each place has its own 2D canvas that scrolls with the page like a picture,
// so it can't lag behind the text. The one WebGL canvas draws out of sight and is copied into the places on screen.
const places=[...document.querySelectorAll('.slot')].map(box=>{const el=box.appendChild(document.createElement('canvas')),id=box.closest('section').id;return{el,id,i:secs.findIndex(s=>s.id===id),x:el.getContext('2d'),top:0,out:[],open:0,shell:0,step2:0,drawn:false}});
let slot=places[0],asked=null;
let quality=1;const measure=()=>{W=innerWidth;narrow=W<=820;keys=narrow?phoneKeys:wideKeys;H=narrow?places[0].el.clientHeight:cv.clientHeight;{const c=getComputedStyle(document.documentElement);F0=Math.min(W,parseFloat(c.getPropertyValue('--w'))*parseFloat(c.fontSize))}R.setPixelRatio(Math.min(devicePixelRatio,narrow?1.75:2)*quality);R.setSize(W,H,false);cam.aspect=W/H;
 places.forEach(s=>s.top=s.el.getBoundingClientRect().top+scrollY);
 if(narrow)cam.clearViewOffset();else cam.setViewOffset(W,H,-F0*.235,-24,W,H);
 anch=secs.map(s=>{const r=s.getBoundingClientRect(),t=r.top+scrollY;return narrow?t:Math.min(t+(r.height-H)/2,s.querySelector('.pad').getBoundingClientRect().top+scrollY-76)});anch[0]=0;const mxs=document.documentElement.scrollHeight-innerHeight;anch=anch.map(a=>Math.min(a,mxs))};
const fit=(w,h)=>{const t=Math.tan(cam.fov*Math.PI/360);return Math.max(h/2/t/(narrow?.9:.85),w/2/(t*cam.aspect)/(narrow?.92:.47*F0/W))};
const ro=new ResizeObserver(measure);ro.observe(document.body);addEventListener('resize',measure);measure();
const where=()=>{const y=scrollY;let i=0;while(i<anch.length-2&&y>=anch[i+1])i++;let t=Math.min(1,Math.max(0,(y-anch[i])/Math.max(1,anch[i+1]-anch[i])));t=Math.min(1,Math.max(0,(t-.12)/.76));return i+t*t*(3-2*t)};
let step2=0,want2=false,alarm=0,roll=0,held=0,px=-9,py=-9;let pos=where(),mx=0,my=0,sx=0,sy=0,yawOff=0,vel=0,drag=null,hover=null;
const mix=(a,b,t)=>a+(b-a)*t;
function camera(){const i=Math.min(keys.length-2,Math.floor(pos)),t=pos-i,a=keys[i],b=keys[i+1];
 const A=KEY.about,w=step2,c=[0,1,2].map(k=>mix(mix(a[0][k],b[0][k],t),A[0][k],w)),yaw=mix(mix(a[1],b[1],t),a[1]>3?T+A[1]:A[1],w)+yawOff+sx*.07+(reduce.matches?0:Math.sin(clock*.22)*.022),pit=Math.max(-.03,mix(mix(a[2],b[2],t),A[2],w)-sy*.05);
 const arc=Math.sin(t*Math.PI)*(Math.abs(a[1]-b[1])>.9?5:1.5),d=mix(mix(fit(a[3],a[4]),fit(b[3],b[4]),t)+arc,fit(A[3],A[4]),w);
 cam.position.set(c[0]+Math.sin(yaw)*Math.cos(pit)*d,c[1]+Math.sin(pit)*d,c[2]+Math.cos(yaw)*Math.cos(pit)*d);cam.lookAt(...c);cam.rotateZ(roll);rim.position.set(Math.sin(yaw+2.25)*10,7,Math.cos(yaw+2.25)*10);rim2.position.set(Math.sin(yaw-2.1)*10,4,Math.cos(yaw-2.1)*10)}

// ---- pointer
const ray=new THREE.Raycaster(),v2=new THREE.Vector2(),tip=$('tip');
const pick=e=>{const r=e.currentTarget.getBoundingClientRect();v2.set((e.clientX-r.left)/W*2-1,1-(e.clientY-r.top)/H*2);ray.setFromCamera(v2,cam);const h=ray.intersectObjects(bodies,false)[0];return h?h.object.userData.id:null};
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){px=e.clientX;py=e.clientY;mx=e.clientX/W*2-1;my=e.clientY/H*2-1}},{passive:true});
const surfaces=[cv,...places.map(s=>s.el)],on=(n,f)=>surfaces.forEach(c=>c.addEventListener(n,f));
// the rack under the finger is the one that moves, until the page scrolls on
const ask=e=>asked=places.find(s=>s.el===e.currentTarget)||null;addEventListener('scroll',()=>asked=null,{passive:true});
on('pointerdown',e=>{ask(e);drag={x:e.clientX,y0:yawOff,m:0,t:performance.now()};e.currentTarget.setPointerCapture(e.pointerId)});
on('pointermove',e=>{if(!drag)ask(e);if(drag){const d=e.clientX-drag.x;drag.m=Math.max(drag.m,Math.abs(d));yawOff=drag.y0-d*.006;hover=null}else if(e.pointerType==='mouse')hover=pick(e);
 e.currentTarget.style.cursor=drag?'grabbing':hover?'pointer':'grab';tip.style.opacity=hover?1:0;if(hover){const v=victim(hover);tip.textContent=v?'Kill '+v:units[hover].tip;tip.style.transform=`translate(${Math.min(W-190,e.clientX+16)}px,${e.clientY+16}px)`}});
const victim=id=>secs[Math.round(pos)].id==='break'&&Object.keys(FAILS).find(k=>FAILS[k].unit===id);
const up=e=>{if(drag&&drag.m<6&&performance.now()-drag.t<280&&e.type==='pointerup'){const id=pick(e),v=victim(id);if(v)kill(v);else if(id){const s=$(units[id].go);scrollTo({top:anch[secs.indexOf(s)],behavior:reduce.matches?'auto':'smooth'})}}drag=null};
addEventListener('scroll',()=>{if(hover){hover=null;tip.style.opacity=0}},{passive:true});
on('pointerup',up);on('pointercancel',up);on('pointerleave',()=>{hover=null;tip.style.opacity=0});
// in-page links land on the camera's anchor, not on the section edge
// the name in the top bar links to "/", on this page that is a scroll to the top and not a reload
document.addEventListener('click',e=>{if(e.target.closest('.mark')&&!(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)){e.preventDefault();scrollTo({top:0,behavior:reduce.matches?'auto':'smooth'});history.replaceState(null,'','/');return}
 const a=e.target.closest('a[href^="#"]');if(!a)return;const s=$(a.hash.slice(1));if(!s)return;e.preventDefault();scrollTo({top:anch[secs.indexOf(s)],behavior:reduce.matches?'auto':'smooth'});history.replaceState(null,'',a.hash)});
if(location.hash){const s=$(location.hash.slice(1));if(s&&secs.includes(s))scrollTo({top:anch[secs.indexOf(s)],behavior:'instant'})}

// ---- the same thing as holding the rack, but with a button everyone can see and reach with the keyboard
const pull=on=>{want2=on;$('apart').setAttribute('aria-pressed',on);$('apart').textContent=on?'Put it back together':'Take the rack apart'};
$('apart').onclick=()=>pull(!want2);

// ---- a hint that the machines can be clicked: a few seconds after the start one slides out a little and back.
// Once per tab, only in the first section, never with reduced motion. Any interaction ends it.
let nudge=0;try{if(sessionStorage.getItem('nudged'))nudge=-1}catch{}
const calmDown=()=>{nudge=-1;['pointerdown','wheel','keydown','scroll'].forEach(n=>removeEventListener(n,calmDown))};
['pointerdown','wheel','keydown','scroll'].forEach(n=>addEventListener(n,calmDown,{passive:true}));
function nudging(dt,id){if(nudge<0)return 0;if(hover||reduce.matches){calmDown();return 0}if(boot>=0||curtain||id!=='top')return 0;
 const was=nudge;nudge+=dt;if(nudge<2.5)return 0;if(was<2.5)try{sessionStorage.setItem('nudged','1')}catch{}
 if(nudge>3.3){calmDown();return 0}return .7}

// ---- text effects: titles decode when their section arrives, the About text lights up word by word
const GL='ABCDEF0123456789/<>_#=+';
const decode=(el,text,ms=620)=>{if(reduce.matches){el.textContent=text;return}const t0=performance.now(),id=el.run=(el.run||0)+1,f=()=>{if(el.run!==id)return;const k=(performance.now()-t0)/ms;if(k>=1){el.textContent=text;return}const n=Math.floor(k*text.length);el.textContent=text.slice(0,n)+[...text.slice(n,n+6)].map(c=>c===' '?' ':GL[Math.random()*GL.length|0]).join('');requestAnimationFrame(f)};f()};
const heads=new Map();
if(!reduce.matches){document.querySelectorAll('section h2').forEach(h=>{const t=h.textContent,a=document.createElement('span'),b=document.createElement('span');a.className='sr';a.textContent=t;b.setAttribute('aria-hidden','true');b.textContent=t;h.replaceChildren(a,b);heads.set(h.closest('section'),()=>{h.style.minHeight=h.offsetHeight+'px';decode(b,t)})})}
const seenHead=new IntersectionObserver(x=>x.forEach(e=>{if(e.isIntersecting)heads.get(e.target)?.()}),{rootMargin:'-45% 0px -45% 0px'});heads.forEach((f,s)=>seenHead.observe(s));
const aboutP=document.querySelector('#about p'),words=[];
if(!reduce.matches){const t=aboutP.textContent;aboutP.setAttribute('aria-label',t);aboutP.setAttribute('role','paragraph');aboutP.replaceChildren(...t.split(' ').flatMap(w=>{const b=document.createElement('span');b.setAttribute('aria-hidden','true');b.textContent=w;words.push(b);return[b,' ']}));
 const lightUp=()=>{const r=aboutP.getBoundingClientRect(),k=(innerHeight*.92-r.top)/(innerHeight*.42+r.height*.6);words.forEach((w,i)=>w.style.opacity=Math.min(1,Math.max(.16,(k*1.15-i/words.length)*6)))};addEventListener('scroll',lightUp,{passive:true});lightUp()}

// ---- labels drawn over the rack: true facts about each machine, tied to it with a line
const NS='http://www.w3.org/2000/svg',svg=$('hud'),mk=(n,p=svg)=>p.appendChild(document.createElementNS(NS,n)),v3=new THREE.Vector3();
const FACT={network:'cables, switches, hardware',caddy:'HTTPS and security headers',sitecheck:'FastAPI, open to everyone',netscan:'asyncio, command line',docker:real?'live: '+real.sha:'every service in a container',sqlite:'history of every check',monitor:'re-checks every 6 hours'};
const mesh=mk('path');mesh.setAttribute('class','mesh');
const tags=Object.keys(FACT).map(id=>{const g=mk('g'),l=mk('path',g),c=mk('circle',g),a=mk('text',g),b=mk('text',g);c.setAttribute('r',3);a.setAttribute('class','n');return{id,g,l,c,a,b,on:false,y:0}});
const dots=[0,1,2,3].map(()=>{const g=mk('g'),c=mk('circle',g),t=mk('text',g);c.setAttribute('r',2.5);return{g,c,t}});
const at=(x,y,z)=>{v3.set(x,y,z).project(cam);return[(v3.x+1)*W/2,(1-v3.y)*H/2]};
function hud(id){
 const full=!narrow&&W>1080,show=full&&open>.6&&(id==='about'||step2>.6);let last=70;
 tags.forEach((t,i)=>{const u=units[t.id];if(show!==t.on){t.on=show;t.g.style.opacity=show?1:0;if(show)setTimeout(()=>{decode(t.a,t.id,380);decode(t.b,FACT[t.id],700)},i*70)}
  if(!show&&open<.05)return;const[x,y]=at(2.3,u.y+u.g.position.y-u.y,2.3+u.out),ty=Math.max(y-10,last+40),tx=Math.min((W+F0)/2-196,x+58);last=ty;
  t.c.setAttribute('cx',x);t.c.setAttribute('cy',y);t.l.setAttribute('d',`M${x} ${y}L${tx-26} ${ty}H${tx-8}`);t.a.setAttribute('x',tx);t.a.setAttribute('y',ty);t.b.setAttribute('x',tx);t.b.setAttribute('y',ty+16)});
 // near the pointer: the closest machines get numbered points joined by lines
 const k=full&&open<.05?lean:0;mesh.style.opacity=k*.75;const list=k>.02?[...order].sort((a,b)=>Math.abs(a.y-leanY)-Math.abs(b.y-leanY)).slice(0,4).sort((a,b)=>b.y-a.y):[];
 const pts=list.map(u=>{const i=order.indexOf(u);return at([1.9,-.2,1.5,-1.7,1.1,-.5,1.8,-1.4][i],u.g.position.y+u.h*.18,2.42+u.out)});
 dots.forEach((d,i)=>{d.g.style.opacity=pts[i]?k:0;if(!pts[i])return;const[x,y]=pts[i];d.c.setAttribute('cx',x);d.c.setAttribute('cy',y);d.t.setAttribute('x',x+7);d.t.setAttribute('y',y-6);d.t.textContent='U'+String(order.indexOf(list[i])+1).padStart(2,'0')});
 if(pts.length)mesh.setAttribute('d','M'+pts.map(p=>p.map(n=>n.toFixed(1)).join(' ')).join('L')+(pts.length>3?`M${pts[0].join(' ')}L${pts[2].join(' ')}M${pts[1].join(' ')}L${pts[3].join(' ')}`:''))}

// ---- frame
let lean=0,leanY=4;const k0=(id,u)=>u.id===id;let scanP=1,termN=TL,lastId='',clock=0;const CT=new THREE.Color(),C1=new THREE.Color(0x4fbf88),C2=new THREE.Color(0xff7a45),RED=new THREE.Color(0xff3a1c);
// extra: a second rack on the same phone screen, it is drawn but moves no clocks and no simulation
function frameAt(dt,extra=false,draw=true){if(!extra){clock+=dt;if(boot>=0&&!curtain)booting(dt)}const still=reduce.matches,ease=k=>still?1:1-Math.exp(-dt*k);
 if(narrow)pos=slot.i;else{pos+=(where()-pos)*ease(7);if(still)pos=Math.round(where())}
 if(!still){sx+=(mx-sx)*ease(3);sy+=(my-sy)*ease(3)}
 if(!drag)yawOff+=(0-yawOff)*ease(2.2);
 const id=secs[Math.round(pos)].id;
 if(id!==lastId&&!extra){if(!still){if(id==='sitecheck')scanP=0;if(id==='netscan')termN=0}lastId=id}
 // a running check climbs towards 90 % and waits there for the server
 if(chk.fresh){chk.fresh=false;if(chk.busy)scanP=0;else scanP=Math.max(scanP,.9)}
 if(scanP<1){scanP=chk.busy?(still?.5:scanP+(.9-scanP)*ease(1.1)):still?1:Math.min(1,scanP+dt*.6);const c=tScan.image;scan(tScan.ctx,c.width,c.height,scanP,chk.shown);tScan.needsUpdate=true}
 if(termN<TL){termN=Math.min(TL,termN+dt*150);const c=tTerm.image;term(tTerm.ctx,c.width,c.height,Math.floor(termN));tTerm.needsUpdate=true}
 const calm=id==='top'||id==='contact'||id==='skills';
 // the rack comes apart in About and while the mouse is held down, machines near the pointer lean out
 held=drag&&performance.now()-drag.t>280?1:0;if(held&&tip.style.opacity!=='0')tip.style.opacity=0;
 const ai=secs.findIndex(x=>x.id==='about'),apart=Math.max(held,want2?1:0,still?0:1-smooth(.12,.85,Math.abs(pos-ai)));
 if(want2&&pos>.6)pull(false);step2+=((want2||held&&calm?1:0)-step2)*ease(3.5);
 open+=(apart-open)*ease(apart>open?3.2:5);shell+=(Math.max(open,fly)-shell)*ease(6);
 for(const e of[-1,1]){wall[e].position.x=e*shell*1.55;wall[e].rotation.y=e*shell*-.1}roof.position.y=shell*1.15;roof.rotation.z=shell*.05;
 let near=null;const peek=extra?0:nudging(dt,id);
 if(!narrow&&!still&&!drag&&boot<0&&calm&&px>=0){v2.set(px/W*2-1,1-py/H*2);ray.setFromCamera(v2,cam);const o=ray.ray,k=(2.4-o.origin.z)/o.direction.z,x=o.origin.x+o.direction.x*k,y=o.origin.y+o.direction.y*k;if(k>0&&Math.abs(x)<3.1&&y>-.3&&y<8.8)near=y}
 lean+=((near==null?0:1)-lean)*ease(4);if(near!=null)leanY+=(near-leanY)*ease(9);
 order.forEach((u,i)=>{const breath=still||boot>=0?0:calm?.05*Math.max(0,Math.sin(clock*.7-i*.75)):0;
  u.want=Math.max(k0(id,u)?1.55:fail.on&&u.id===FAILS[fail.on].unit?1.1:u.id===hover?.6:0,u===units.sitecheck?peek:0,open*STAG[i],lean*.62*Math.exp(-Math.pow((u.y-leanY)/.72,2)),breath);u.out+=(u.want-u.out)*ease(5);
  const f=u.fly||0,q=FAR[i],bob=Math.sin(clock*.9+i*1.3);
  u.g.position.set(q[0]*f,u.y+(q[1]+bob*.18)*f+bob*.035*open,u.out+q[2]*f);u.g.rotation.set(q[3]*f,(q[4]+bob*.08)*f+Math.sin(clock*.6+i)*.018*open,0);
  const g=Math.min(1,u.out*1.5)*(1-f)*u.pw*(.86+.14*Math.sin(clock*2+i));u.edge.visible=g>.01;u.edge.material.opacity=g*.85});
 if(!narrow){const o=-F0*(.235-.065*open*(calm&&step2>.01?step2:1-held));if(Math.abs(cam.view.offsetX-o)>.2){cam.view.offsetX=o;cam.updateProjectionMatrix()}}
 const v=still||narrow?0:Math.max(-1,Math.min(1,(where()-pos)*1.2));roll+=(v*.028-roll)*ease(5);if(!still&&!extra)airing(dt,v*.5);
 if(!extra)run.flash=Math.max(0,run.flash-dt*.7);
 const dead=fail.on&&boot<0?units[FAILS[fail.on].unit]:null,ft=fail.t,down=dead&&ft<UP;
 if(dead){const q=(ft-UP)/.7,p=q<=0?0:q>=1||still?1:q<.3?q/.3*.7:q<.5?.3:.3+(q-.5)*1.4;
  if(fail.fresh){fail.fresh=false;hot=1;if(!still)burst(dead,60)}
  if(p!==dead.pw){if(dead.pw===0&&p>0){hot=0;if(!still)burst(dead,30);if(dead===units.sitecheck)scanP=0}power(dead,p)}
  if(ft>=WHEN[3]&&ft-dt<WHEN[3])run.flash=1;
  if(!still){const j=Math.exp(-ft*5);dead.g.position.x+=Math.sin(ft*70)*.07*j;dead.g.rotation.z+=(down?-.022*(1-j):0)+Math.sin(ft*60)*.02*j;dead.g.position.y-=down?.03*(1-j):0}
  if(down){dead.edge.visible=true;dead.edge.material.opacity=still?.8:.62+.3*Math.cos(ft*6)}}
 const al=(down?1:0);if(al||alarm>.002){alarm+=(al-alarm)*ease(al?9:4);if(alarm<.002)alarm=0;const k=alarm*(still?.85:.8+.2*Math.cos(ft*6));
  strips.forEach(([m,,c])=>m.color.copy(c||(m.userData.base??=m.color.clone())).lerp(RED,k));rim.color.set(0xc9dcf0).lerp(RED,k);rim2.color.copy(rim.color);sun.intensity=SUN*(1-.62*alarm);S.environmentIntensity=ENV*(1-.6*alarm);rim.intensity=RIM*(1+1.1*k);rim2.intensity=RIM*.7*(1+1.6*k);order.forEach(u=>u.edge.material.color.set(0x9fd6ff).lerp(RED,u===dead?k:0))}
 leds.forEach(l=>{const on=still||run.flash>0||Math.sin(clock*l.rate*2+l.ph)>-.4,w=l.u?l.u.pw:1;const x=down&&l.u===dead;l.m.material.color.copy(x?RED:l.c).multiplyScalar(x?1:.12+.88*w*(on?1:.35));l.s.material.color.copy(x?RED:l.c);l.s.material.opacity=x?.9:(on?.8:.1)*w;l.s.scale.setScalar(.3+run.flash*.7)});
 banks.forEach(b=>{for(let i=0;i<b.n;i++){const on=b.quiet||still||run.flash>0||Math.sin(clock*b.rate*(1+(i*7%5)*.21)+i*2.4)>(i*3%4)*.3-.5;b.m.setColorAt(i,CT.copy(b.c).multiplyScalar((on?1:.1)*(.06+.94*b.u.pw)))}b.m.instanceColor.needsUpdate=true});
 const li=['ship','serve','watch'].indexOf(id);if(!extra){step(dt,li);crash(dt)}
 lanes.forEach((l,i)=>{const want=Math.max(0,1-Math.abs(pos-secs.findIndex(s=>s.id===['ship','serve','watch'][i]))*1.7);l.g.visible=want>.01;if(!l.g.visible)return;
  l.g.position.y=(1-want)*-1.2;l.slabs.forEach((m,j)=>{const e=Math.min(1,Math.max(0,want*2-j*.22));m.scale.setScalar(Math.max(.001,e*e*(3-2*e)));
   const lit=run.lane===i&&(i===2?(run.p<=1.2?j<2&&run.p>=j-.05:j>1&&run.p>=j-.05):run.p>=j-.05),bad=run.mode==='bad'&&j===3&&lit;m.material.emissive.copy(bad?C2:C1);m.material.color.set(bad?0x7a3f28:LANES[i][j][2]?0x2f5a47:0x3a4347);m.material.emissiveIntensity+=((lit?.09:0)-m.material.emissiveIntensity)*ease(8)});
  const p=run.lane===i?run.p:0,s=Math.min(2,Math.floor(p)),f=p-s,e=f*f*(3-2*f),a=l.pts[s],b=l.pts[s+1];
  l.pk.visible=want>.8&&!(i===2&&s===1&&f>.02);l.pk.position.set(mix(a.x,b.x,e)+1.75*(1-Math.sin(f*Math.PI)*.6),mix(a.y,b.y,e),mix(a.z,b.z,e)+Math.sin(f*Math.PI)*.35);l.pk.rotation.set(clock*1.3,clock*1.7,0);
  const col=run.mode==='bad'&&run.p>2.9||run.back&&run.mode==='bad'?C2:C1;l.pk.material.color.copy(col);l.sp.material.color.copy(col)});

 if(!draw)return;
 camera();if(!narrow)hud(id);R.render(S,cam)}
// which places are on screen: the one nearest to the middle, or the one being touched, gets every frame, a second one every third
const load=s=>{slot=s;order.forEach((u,i)=>u.out=s.out[i]||0);open=s.open;shell=s.shell;step2=s.step2};
const keep=()=>{slot.out=order.map(u=>u.out);slot.open=open;slot.shell=shell;slot.step2=step2};
const copy=()=>{const{el,x}=slot;if(el.width!==cv.width||el.height!==cv.height){el.width=cv.width;el.height=cv.height}else x.clearRect(0,0,el.width,el.height);x.drawImage(cv,0,0);slot.drawn=true};
let turnNo=0;
function phoneFrame(dt){turnNo++;
 const mid=scrollY+innerHeight/2,off=s=>Math.abs(s.top+H/2-mid),seen=places.filter(s=>off(s)<(innerHeight+H)/2+40);
 places.forEach(s=>{if(s.drawn&&!seen.includes(s))Object.assign(s,{drawn:false,out:[],open:0,shell:0,step2:0})});
 const main=seen.includes(asked)?asked:seen.reduce((a,b)=>!a||off(b)<off(a)?b:a,null);
 const mine=[drag,hover,want2,yawOff];
 for(const s of seen)if(s!==main&&(!s.drawn||turnNo%3===0)){drag=hover=null;want2=false;yawOff=0;load(s);frameAt(dt*(s.drawn?3:1),true);copy();keep()}
 [drag,hover,want2,yawOff]=mine;
 // with no rack on screen the simulations still run, only nothing is drawn
 load(main||slot);frameAt(dt,false,!!main);if(main)copy();keep()}
// slow graphics card: first fewer pixels, then shadows on every fourth frame
let slow=0,seen=0;const watch=ms=>{if(ms>250||quality<.6)return;seen++;if(ms>27)slow++;if(seen<90)return;if(slow>55){quality=quality===1?.75:.55;if(quality<.6)R.shadowMap.autoUpdate=false;measure()}seen=slow=0};
let last=0,count=0,stop=false;const loop=n=>{if(stop)return;const dt=Math.min(.05,(n-last)/1000||.016);if(!document.hidden)watch(n-last);last=n;if(!R.shadowMap.autoUpdate&&count++%4===0)R.shadowMap.needsUpdate=true;if(!document.hidden)(narrow?phoneFrame:frameAt)(dt);requestAnimationFrame(loop)};
requestAnimationFrame(n=>{loop(n);rb.ready()});$('load').remove();
}catch(err){console.error(err);root.remove('has3d');rb.ready();$('load').textContent='The 3D rack could not load here. Everything else on the page still works.';$('c').remove();
 let l=performance.now();setInterval(()=>{const n=performance.now();const d=Math.min(.1,(n-l)/1000);step(d,-1);crash(d);l=n},50)}})();
