// Marks the top bar link of the section in view. A section without its own link counts to the last one before it:
// netscan to Projects, Serve, Watch and Break it to Infrastructure, skills to Experience.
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
