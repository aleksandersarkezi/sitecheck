// The boot screen from the current site: a deploy log and a counter, then the screen splits and the rack powers on.
// Runs in <head> before first paint. Once per browser tab, never with reduced motion.
(function(){
 document.documentElement.classList.add('js'); // the phone menu needs JavaScript, without it the links stay in the bar
 var root=document.documentElement,isReady=false,isOpen=true,waiting=[];
 var TIME=1700,LIMIT=6000;
 var STEPS=['git push origin main','ci: lint, tests, docker smoke test',function(){var a=document.querySelector('#stamp a');return 'image: ghcr.io/aleksandersarkezi/sitecheck:'+(a?'sha-'+a.textContent.trim():'latest')},'deploy: health check passed','caddy: serving aleksandersarkezi.com','rack: power on'];
 var api=self.rackBoot={ready:function(){isReady=true},opened:function(f){isOpen?f():waiting.push(f)},play:play};
 function play(){
  if(!isOpen)return;isOpen=false;
  var t0=0,shown=0,leaving=false,seen=!('IntersectionObserver' in self),log,count;
  root.classList.add('booting');
  function leave(){if(leaving)return;leaving=true;
   removeEventListener('pointerdown',leave);removeEventListener('keydown',key);removeEventListener('wheel',still);removeEventListener('touchmove',still);
   root.classList.add('opening');
   setTimeout(function(){isOpen=true;waiting.splice(0).forEach(function(f){f()})},500);
   setTimeout(function(){root.classList.remove('booting','opening');log.textContent='';count.textContent='000'},1050)}
  // only a deliberate key skips: a held Ctrl+R or F5 still repeats into the fresh page
  function key(e){if(!e.repeat&&/^(Escape|Enter| )$/.test(e.key))leave()}
  function still(e){e.preventDefault()}
  function frame(now){if(leaving)return;
   if(!log){log=document.getElementById('bootlog');count=document.getElementById('bootcount');
    if(count){addEventListener('pointerdown',leave);addEventListener('keydown',key);
     var el=log.closest('.boot');el.style.animation='none';log.textContent='';
     if(!seen)new IntersectionObserver(function(x,o){if(x[0].isIntersecting){seen=true;o.disconnect()}}).observe(el)}}
   // the clock starts when the screen is really in view, not when the page starts loading
   if(count&&seen){
    if(!t0)t0=now;
    var t=now-t0,k=Math.min(1,Math.max(0,t/TIME)),p=k<.5?2*k*k:1-2*(1-k)*(1-k);
    // the last line and the last percent belong to the 3D scene being ready
    if(!isReady)p=Math.min(p,.94);
    while(t>=0&&shown<STEPS.length&&(shown===STEPS.length-1?isReady&&k>=.88:k>=shown*.17)){var li=document.createElement('li'),x=STEPS[shown++];li.textContent=typeof x==='function'?x():x;log.appendChild(li)}
    count.textContent=('00'+Math.round(p*100)).slice(-3);
    if(p>=1&&t>TIME+180||t>LIMIT)return leave()}
   requestAnimationFrame(frame)}
  addEventListener('wheel',still,{passive:false});addEventListener('touchmove',still,{passive:false});
  requestAnimationFrame(frame)}
 var before=false;
 try{before=sessionStorage.getItem('booted')==='1';sessionStorage.setItem('booted','1')}catch(e){}
 if(!before&&!matchMedia('(prefers-reduced-motion: reduce)').matches)play()})();
