"use strict";
// A child iframe's visualViewport may not shrink with the top-level
// Android keyboard. Intersect both viewports in child CSS coordinates.
const MagDialogViewport = (() => {
  function visibleRect(local, parent, frame) {
    const own = {left:local.left, top:local.top, right:local.left+local.width, bottom:local.top+local.height};
    if (parent && frame) {
      own.left=Math.max(own.left,parent.left-frame.left);
      own.top=Math.max(own.top,parent.top-frame.top);
      own.right=Math.min(own.right,parent.left+parent.width-frame.left);
      own.bottom=Math.min(own.bottom,parent.top+parent.height-frame.top);
    }
    return {left:own.left,top:own.top,width:Math.max(0,own.right-own.left),height:Math.max(0,own.bottom-own.top)};
  }
  function placement(rect, dialogHeight) {
    const margin=8;
    return {
      center:rect.left+rect.width/2,
      top:rect.top+Math.max(margin,(rect.height-dialogHeight)/2),
      width:Math.max(1,rect.width-margin*2),
      height:Math.max(1,rect.height-margin*2),
      compact:rect.height<360,
    };
  }
  function scrollDelta(field, viewport, padding=8) {
    if(field.bottom>viewport.bottom-padding)return field.bottom-viewport.bottom+padding;
    if(field.top<viewport.top+padding)return field.top-viewport.top-padding;
    return 0;
  }
  function readViewport(win) {
    const vv=win.visualViewport;
    return {left:vv?.offsetLeft||0,top:vv?.offsetTop||0,width:vv?.width||win.innerWidth,height:vv?.height||win.innerHeight};
  }
  function attach(dialog,win) {
    let host=null, frame=null;
    try {
      if(win.parent!==win && win.frameElement) {
        frame=win.frameElement;
        host=win.parent;
        // Access may fail for an embedding document from another origin.
        void host.document;
      }
    } catch {host=null;frame=null;}
    let scheduled=false, followFocus=true;
    function fit(reveal=true) {
      if(!dialog.open)return;
      const rect=visibleRect(readViewport(win),host?readViewport(host):null,frame?frame.getBoundingClientRect():null);
      if(rect.height<=0 || rect.width<=0)return;
      const size=placement(rect,0);
      dialog.classList.add("mag-viewport-fitted");
      dialog.classList.toggle("mag-viewport-compact",size.compact);
      dialog.style.setProperty("--mag-dialog-width",size.width+"px");
      dialog.style.setProperty("--mag-dialog-height",size.height+"px");
      const pos=placement(rect,dialog.offsetHeight);
      dialog.style.setProperty("--mag-dialog-top",pos.top+"px");
      dialog.style.setProperty("--mag-dialog-center",pos.center+"px");
      const field=win.document.activeElement;
      if(reveal && field && dialog.contains(field) && field.matches("input, select, textarea")) {
        const container=dialog.getBoundingClientRect();
        // Keep only the modal scrolling; scrollIntoView can pan the whole iframe.
        dialog.scrollTop+=scrollDelta(field.getBoundingClientRect(),container);
      }
    }
    function schedule(reveal=true) {
      if(!dialog.open)return;
      followFocus=followFocus||reveal;
      if(scheduled)return;
      scheduled=true;
      win.requestAnimationFrame(()=>{
        scheduled=false;
        const revealField=followFocus;
        followFocus=false;
        fit(revealField);
      });
    }
    const resize=()=>schedule(true);
    for(const target of [win,win.visualViewport,host,host?.visualViewport]) {
      if(!target)continue;
      target.addEventListener("resize",resize);
      if(target===win.visualViewport || target===host?.visualViewport)target.addEventListener("scroll",resize);
    }
    dialog.addEventListener("focusin",resize);
    dialog.addEventListener("close",()=>{dialog.scrollTop=0;});
    win.addEventListener("pagehide",()=>{
      for(const target of [win,win.visualViewport,host,host?.visualViewport]) {
        if(!target)continue;
        target.removeEventListener("resize",resize);
        target.removeEventListener("scroll",resize);
      }
    },{once:true});
    return {fit};
  }
  return {visibleRect,placement,scrollDelta,attach};
})();
if(typeof module!=="undefined")module.exports=MagDialogViewport;
