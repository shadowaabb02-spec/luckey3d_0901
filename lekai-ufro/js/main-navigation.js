/* Keep reports in a subpage. AI uses its restored original full-page navigation. */
(() => {
  'use strict';
  if(!document.getElementById('main-3d-canvas'))return;
  const names={report:'数据报表'};
  const layer=document.createElement('dialog');layer.id='main-subpage-layer';
  layer.innerHTML='<div class="main-subpage-bar"><button type="button" id="main-subpage-back">← 返回厂区总览</button><span id="main-subpage-title"></span><span class="main-subpage-hint">总览视角已保留</span></div><iframe title="业务页面" id="main-subpage-frame"></iframe>';
  document.body.append(layer);
  const frame=layer.querySelector('iframe');
  let lastFocus=null,layerHistoryOwned=false;
  function setOpen(route) {
    if(!names[route])return hide();
    lastFocus=document.activeElement;
    layer.querySelector('#main-subpage-title').textContent=names[route];
    if(frame.dataset.route!==route){frame.dataset.route=route;frame.contentWindow.location.replace(route+'.html');}
    document.body.classList.add('main-subpage-open');
    if(!layer.open)layer.showModal();
    window.dispatchEvent(new CustomEvent('main-subpage-changed',{detail:{open:true,route}}));
  }
  function hide() {
    if(layer.open)layer.close();
    document.body.classList.remove('main-subpage-open');
    delete frame.dataset.route;frame.contentWindow.location.replace('about:blank');
    window.dispatchEvent(new CustomEvent('main-subpage-changed',{detail:{open:false}}));
    if(lastFocus?.isConnected)lastFocus.focus();
  }
  function navigate(route) {
    if(route==='ai'){location.href='ai.html';return;}
    if(route==='main')return back();
    const url=location.pathname+location.search+'#view='+route;
    if(history.state?.mainSubpage)history.replaceState({mainSubpage:route},'',url);
    else {history.pushState({mainSubpage:route},'',url);layerHistoryOwned=true;}
    setOpen(route);
  }
  function back(){if(layerHistoryOwned&&history.state?.mainSubpage)history.back();else{history.replaceState(null,'',location.pathname+location.search);hide();}}
  function intercept(event, fromFrame) {
    const el=event.target.closest?.('a,button');if(!el)return;
    const match=el.id==='ai-back'?['','main']:((el.getAttribute('href')||'')+' '+(el.getAttribute('onclick')||'')).match(/\b(main|ai|report|factory)\.html\b/);
    if(!match)return;
    const route=match[1];
    if(route==='factory'||route==='ai') {
      if(fromFrame){event.preventDefault();event.stopImmediatePropagation();location.href=route+'.html';}
      return;
    }
    if(!fromFrame&&route==='main')return;
    event.preventDefault();event.stopImmediatePropagation();navigate(route);
  }
  document.addEventListener('click',e=>intercept(e,false),true);
  frame.addEventListener('load',()=>{
    if(!frame.dataset.route)return;
    try {
      frame.contentDocument.addEventListener('click',e=>intercept(e,true),true);
      frame.contentDocument.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();back();}});
    }catch(_) {}
  });
  layer.querySelector('button').addEventListener('click',back);
  layer.addEventListener('cancel',e=>{e.preventDefault();back();});
  window.addEventListener('popstate',()=>setOpen(history.state?.mainSubpage));
  const initial=location.hash.match(/^#view=(ai|report)$/)?.[1];
  if(initial==='ai'){location.replace('ai.html');return;}
  if(initial){history.replaceState({mainSubpage:initial},'');setOpen(initial);}
  window.MainNavigation={open:navigate,close:back};
})();
