// "Copy address" next to the mail link, for visitors whose computer has no mail program behind mailto: links.
// The button is hidden in the HTML and only appears here, because without JavaScript it could do nothing.
(function(){
 var link=document.querySelector('.mail'),btn=document.getElementById('copy'),said=document.getElementById('copied'),timer;
 if(!link||!btn||!said)return;
 btn.hidden=false;
 function say(t){clearTimeout(timer);said.textContent=t;timer=setTimeout(function(){said.textContent=''},5000)}
 function byHand(){getSelection().selectAllChildren(link);say('Copying is blocked here. The address is selected, copy it by hand.')}
 btn.addEventListener('click',function(){
  if(!navigator.clipboard)return byHand();
  navigator.clipboard.writeText(link.textContent.trim()).then(function(){say('Address copied.')},byHand)});
})();
