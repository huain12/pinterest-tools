(function(){
  var saved=localStorage.getItem('pt-theme');
  if(saved)document.documentElement.setAttribute('data-theme',saved);
  else if(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.setAttribute('data-theme','dark');
  document.addEventListener('DOMContentLoaded',function(){
    var btn=document.querySelector('.theme-btn');
    function paint(){if(btn)btn.textContent=document.documentElement.getAttribute('data-theme')==='dark'?'☀':'☾';}
    paint();
    if(btn)btn.addEventListener('click',function(){
      var next=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';
      document.documentElement.setAttribute('data-theme',next);
      localStorage.setItem('pt-theme',next);paint();
    });
    var burger=document.querySelector('.burger'),nav=document.querySelector('nav.main');
    if(burger&&nav)burger.addEventListener('click',function(){nav.classList.toggle('open');});
    var search=document.getElementById('tool-search');
    if(search)search.addEventListener('input',function(){
      var q=search.value.toLowerCase();
      document.querySelectorAll('[data-tool]').forEach(function(c){
        c.style.display=c.getAttribute('data-tool').toLowerCase().indexOf(q)>-1?'':'none';
      });
    });
  });
  window.ptToast=function(text){
    var t=document.querySelector('.toast');
    if(!t){t=document.createElement('div');t.className='toast';document.body.appendChild(t);}
    t.textContent=text;t.classList.add('show');
    clearTimeout(t._h);t._h=setTimeout(function(){t.classList.remove('show');},2200);
  };
  window.ptCopy=function(text){
    if(navigator.clipboard&&navigator.clipboard.writeText)
      return navigator.clipboard.writeText(text).then(function(){ptToast('Copied to clipboard');});
    var ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);
    ta.select();try{document.execCommand('copy');ptToast('Copied to clipboard');}catch(e){}
    ta.remove();return Promise.resolve();
  };
  window.ptDownload=function(blob,name){
    var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href);},4000);
  };
  window.ptMsg=function(id,text,ok){
    var el=document.getElementById(id);if(!el)return;
    el.className='msg '+(ok?'ok':'err');el.textContent=text;
  };
})();
