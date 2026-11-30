"use strict";
const MagScanner = (() => {
  function create(video, { onCode, onStatus, allowed }) {
    let generation=0, stream=null, timer=null, active=false, starting=false;
    const canvas=document.createElement("canvas");
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    // Retain presentation gate over temporary interruptions (dialogs).
    const gate=MagBarcode.gate();
    const formats=["ean_13","ean_8","upc_a","upc_e"];
    function stop() {
      generation++; active=false; starting=false; clearTimeout(timer);
      if(stream) stream.getTracks().forEach(t=>t.stop());
      stream=null; video.srcObject=null;
    }
    async function start() {
      if(active||starting||!allowed())return;
      if(!navigator.mediaDevices?.getUserMedia){onStatus("Caméra indisponible : utilise la saisie du code.");return;}
      const token=++generation; starting=true; onStatus("Ouverture de la caméra…");
      try {
        const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}}});
        if(token!==generation||!allowed()){s.getTracks().forEach(t=>t.stop());if(token===generation)stop();return;}
        stream=s; video.srcObject=s; await video.play();
        if(token!==generation)return;
        let detector=null;
        try {
          if("BarcodeDetector" in window) {
            const supported=await window.BarcodeDetector.getSupportedFormats();
            const chosen=formats.filter(f=>supported.includes(f));
            if(chosen.length)detector=new window.BarcodeDetector({formats:chosen});
          }
        } catch { /* Local scanline decoder remains available. */ }
        if(token!==generation||!allowed()){if(token===generation)stop();return;}
        starting=false; active=true; onStatus(detector?"Présente le code-barres":"Aligne le code horizontalement dans le cadre");
        async function scan() {
          if(token!==generation||!active)return;
          if(!allowed()){stop();return;}
          let code=null;
          try {
            if(video.readyState>=2&&video.videoWidth&&ctx){
              const w=video.videoWidth,h=video.videoHeight;
              const sw=Math.floor(w*0.9),sh=Math.floor(h*0.65);
              canvas.width=Math.min(1000,sw);canvas.height=Math.max(1,Math.round(sh*canvas.width/sw));
              ctx.drawImage(video,(w-sw)/2,(h-sh)/2,sw,sh,0,0,canvas.width,canvas.height);
              if(detector){
                try { const results=await detector.detect(canvas); code=results[0]?.rawValue||null; }
                catch { detector=null; }
              }
              if(!code)code=MagBarcode.decodeImage(ctx.getImageData(0,0,canvas.width,canvas.height));
            }
            if(token!==generation||!active||!allowed())return;
            const normalized=code?MagCatalog.normalize(code):null;
            if(gate.accept(normalized,performance.now())&&normalized)onCode(normalized);
          } catch { /* A transient frame error must not stop the scanner. */ }
          if(token===generation&&active)timer=setTimeout(scan,160);
        }
        scan();
      } catch {
        if(token!==generation)return;
        stop();onStatus("Caméra inaccessible. Vérifie les autorisations ou saisis le code.");
      }
    }
    return {start,stop,get active(){return active||starting;}};
  }
  return {create};
})();
