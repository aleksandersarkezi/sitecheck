// The menu button on phones, and the bar that steps aside on wide screens.
(function(){
 var bar=document.getElementById('bar'),btn=document.getElementById('burger'),nav=document.getElementById('menu'),wide=matchMedia('(min-width:821px)'),y=scrollY;
 function set(on){btn.setAttribute('aria-expanded',on);nav.classList.toggle('open',on)}
 function isOpen(){return nav.classList.contains('open')}
 btn.addEventListener('click',function(){set(!isOpen())});
 nav.addEventListener('click',function(e){if(e.target.closest('a'))set(false)});
 document.addEventListener('pointerdown',function(e){if(isOpen()&&!bar.contains(e.target))set(false)});
 document.addEventListener('keydown',function(e){if(e.key==='Escape'&&isOpen()){set(false);btn.focus()}});
 // tabbing past the last link closes the menu, so it never covers what has the focus
 bar.addEventListener('focusout',function(e){if(e.relatedTarget&&!bar.contains(e.relatedTarget))set(false)});
 wide.addEventListener('change',function(){set(false);bar.classList.remove('away')});
 // small moves are ignored, so a trembling wheel or trackpad does not make the bar flicker
 addEventListener('scroll',function(){var d=scrollY-y;if(scrollY<80){y=scrollY;bar.classList.remove('away');return}if(Math.abs(d)<8)return;y=scrollY;bar.classList.toggle('away',wide.matches&&d>0)},{passive:true});
})();
// Marks the top bar link of the section in view. A section without its own link counts to the last one before it:
// netscan to Projects, skills to Experience, Serve, Watch and Break it to Server.
(function(){
 if(!('IntersectionObserver' in self))return;
 var secs=[].slice.call(document.querySelectorAll('main section')),links=[].slice.call(document.querySelectorAll('#bar nav a')),inView=new Set(),last=null;
 var owner=secs.map(function(s){return last=links.find(function(a){return a.hash==='#'+s.id})||last});
 // a thin line just above the middle of the screen, so only one section, or two at an edge, can touch it
 var io=new IntersectionObserver(function(entries){
  entries.forEach(function(e){inView[e.isIntersecting?'add':'delete'](e.target)});
  var i=secs.length-1;while(i>=0&&!inView.has(secs[i]))i--;
  if(i<0)return;
  links.forEach(function(a){if(a===owner[i])a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')});
 },{rootMargin:'-45% 0px -54% 0px'});
 secs.forEach(function(s){io.observe(s)});
})();
