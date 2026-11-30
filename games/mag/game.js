"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const C = MagCheckout, K = MagCatalog;
  const catalogue = K.create({ getItem: key => localStorage.getItem(key), setItem: (key,value) => localStorage.setItem(key,value) });
  const api = MagProductApi.create();
  let state = C.create(), cashText = "", receipt = null, paused = false, busy = false;
  let cameraWanted = false, dialogOpen = false, confirmation = false, editProduct = null, addAfterSave = false;
  let playTime = null, audio = null, epoch = 0;
  const binding = GameState.create("mag").bind({
    snapshot: () => ({ saveRevision: 1, cart: state }),
    restore: saved => { if (saved?.saveRevision === 1) { state = C.restore(saved.cart); cashText = state.cash ? (state.cash / 100).toFixed(2).replace(".",",") : ""; } },
  });
  function allowed() { return Boolean(playTime?.canPlay()) && !document.hidden && !paused; }
  function writable() { return allowed() && !receipt && !busy && !dialogOpen && !confirmation; }
  function canScan() { return writable() && cameraWanted; }
  const scanner = MagScanner.create($("video"), {
    allowed: canScan,
    preview: $("camera-preview"),
    onCode: code => { if(writable())lookup(code); },
    onStatus: (text, phase) => {
      $("scan-status").textContent = text;
      $("camera-direct").hidden = phase !== "error" || window.parent === window;
      if (phase === "error") { cameraWanted = false; cameraButton(); }
    },
  });
  function cameraButton() { $("camera").textContent = cameraWanted ? "Arrêter" : "Activer caméra"; }
  function syncCamera() {
    if (canScan()) scanner.start();
    else {
      scanner.stop();
      if (cameraWanted) $("scan-status").textContent = busy ? "Recherche de l’article…" : "Scanner en pause.";
    }
    cameraButton();
  }
  function unlockAudio() {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (Audio && !audio) audio = new Audio();
      if (audio?.state === "suspended") audio.resume().catch(()=>{});
    } catch { /* Sound is optional. */ }
  }
  function beep() {
    if(!audio || audio.state !== "running")return;
    try {
      const osc=audio.createOscillator(), gain=audio.createGain(), now=audio.currentTime;
      osc.frequency.value=1050; gain.gain.setValueAtTime(.08,now);gain.gain.exponentialRampToValueAtTime(.001,now+.13);
      osc.connect(gain);gain.connect(audio.destination);osc.start(now);osc.stop(now+.14);
    } catch { /* Sound is optional. */ }
  }
  function status(message) { $("message").textContent=message; }
  function persist() { if(!binding.changed())status("Sauvegarde indisponible."); }
  function el(tag, cls, text) { return GameUI.element(tag,cls,text); }
  function button(text, cls, onClick, label) {
    const b=el("button",cls,text); b.type="button"; b.onclick=onClick;
    if(label)b.setAttribute("aria-label",label);return b;
  }
  function renderCart() {
    const parent=$("lines");parent.replaceChildren();
    $("count").textContent=(receipt?.count??C.count(state))+" article"+((receipt?.count??C.count(state))>1?"s":"");
    $("total").textContent=C.format(receipt?.total??C.total(state));
    if(!state.lines.length)parent.append(el("p","mag-empty",receipt?"Ticket encaissé.":"Scanne ou sélectionne un article."));
    state.lines.forEach((line,i)=>{
      const row=el("div","mag-line"),name=el("div","mag-line-name",line.name);
      name.append(el("small","",C.format(line.price)));
      const qty=el("div","mag-qty");
      const minus=button("−","",()=>adjust(i,-1),"Retirer un "+line.name);
      const plus=button("+","",()=>adjust(i,1),"Ajouter un "+line.name);
      minus.disabled=plus.disabled=!writable();
      qty.append(minus,el("span","",String(line.qty)),plus);
      row.append(name,qty,el("strong","",C.format(line.price*line.qty)));parent.append(row);
    });
  }
  function renderPayment() {
    const p=C.payment(state), missing=receipt?0:p.missing;
    if(document.activeElement!==$("cash")||receipt)$("cash").value=receipt?(receipt.cash/100).toFixed(2).replace(".",","):cashText;
    $("balance-label").textContent=missing?"Reste à payer":"Monnaie à rendre";
    $("balance").textContent=C.format(receipt?.change??(missing||p.change));
    $("balance-box").dataset.missing=String(Boolean(missing));
    const enabled=writable();
    $("pay").hidden=Boolean(receipt);$("next").hidden=!receipt;
    $("pay").disabled=!enabled||!p.ready;
    $("next").disabled=!allowed()||busy||dialogOpen||confirmation;
    $("cash").disabled=!enabled;$("exact").disabled=!enabled||!state.lines.length||p.due>99999999;
    $("cancel-cart").disabled=!enabled||(!state.lines.length&&!state.cash);
    for(const b of document.querySelectorAll("#keypad button, #code-form button, #notes button, .mag-notes button"))b.disabled=!enabled;
    $("code").disabled=!enabled;$("new-product").disabled=!enabled;
    $("search").disabled=!enabled;$("camera").disabled=!allowed()||Boolean(receipt)||dialogOpen||busy||confirmation;
  }
  function renderCatalogue() {
    const parent=$("products");parent.replaceChildren();
    const items=catalogue.search($("search").value);
    if(!items.length)parent.append(el("p","mag-empty","Aucun article"));
    for(const p of items) {
      const tile=el("div","mag-product-tile"), add=button(p.name,"mag-add",()=>addProduct(p),"Ajouter "+p.name);
      add.append(el("small","",C.format(p.price)));
      const edit=button("✎","mag-edit",()=>openProduct({product:p}),"Modifier "+p.name);
      add.disabled=edit.disabled=!writable();tile.append(add,edit);parent.append(tile);
    }
  }
  function render() { renderCart();renderPayment();renderCatalogue(); }
  function addProduct(p) {
    if(!writable()||!C.add(state,p))return;
    $("last-product").textContent=p.name+" · "+C.format(p.price);
    status("");beep();persist();render();
    $("lines").scrollTop=$("lines").scrollHeight;
  }
  function adjust(i,delta) { if(writable()&&C.change(state,i,delta)){persist();render();} }
  function setCash(text) {
    if(!writable())return;
    const amount=text===""?0:C.parse(text);
    if(amount===null){$("cash").value=cashText;return;}
    cashText=text;state.cash=amount;$("cash").value=text;persist();renderPayment();
  }
  function setAmount(cents) { setCash((cents/100).toFixed(2).replace(".",",")); }
  for(const key of ["7","8","9","4","5","6","1","2","3",",","0","erase"]) {
    $("keypad").append(button(key==="erase"?"⌫":key,"",()=>setCash(C.editCash(cashText,key)),key==="erase"?"Effacer le dernier chiffre":null));
  }
  $("cash").addEventListener("input",e=>setCash(e.target.value.replace(".",",")));
  $("cash").addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();setCash("");}});
  for(const b of document.querySelectorAll("[data-note]"))b.onclick=()=>setAmount(Number(b.dataset.note));
  $("exact").onclick=()=>setAmount(C.total(state));
  $("pay").onclick=()=>{
    if(!writable())return;
    const result=C.settle(state);if(!result)return;
    receipt=result;cashText="";epoch++;scanner.stop();status("Paiement accepté.");persist();render();
  };
  $("next").onclick=()=>{
    if(!allowed()||!receipt)return;
    receipt=null;epoch++;$("last-product").textContent="Prêt à scanner";status("");render();syncCamera();
  };
  $("cancel-cart").onclick=async()=>{
    if(!writable())return;
    confirmation=true;syncCamera();render();
    const yes=await AppConfirm.ask({title:"Annuler le ticket ?",message:"Tous les articles de ce client seront retirés.",confirmText:"Annuler le ticket",cancelText:"Conserver"});
    confirmation=false;
    if(yes&&allowed()){state=C.create();cashText="";epoch++;$("last-product").textContent="Prêt à scanner";persist();}
    render();syncCamera();
  };
  async function lookup(raw) {
    if(!writable())return;
    const code=K.normalize(raw);
    if(!K.validCode(code)){status("Saisis un code de 4 à 14 chiffres.");return;}
    const known=catalogue.get(code);if(known){addProduct(known);return;}
    busy=true;const token=++epoch;syncCamera();render();
    $("last-product").textContent="Recherche du code "+code+"…";
    let result;
    try{result=await api.lookup(code);}catch{result={kind:"unavailable"};}
    if(token!==epoch)return;
    busy=false;
    if(!allowed()||receipt){render();return;}
    if(result.kind==="found"){
      try{
        const saved=catalogue.put(result.product);
        addProduct(result.product);
        if(!saved)status("Catalogue non sauvegardé.");
      }catch{openProduct({code,add:true,message:"Vérifie les informations de cet article."});}
    }else{
      const message=result.kind==="missing"?"Article inconnu : enregistre-le dans ton magasin.":result.kind==="limited"?"Limite de recherches atteinte. Saisis l’article manuellement.":"Recherche indisponible. Saisis l’article manuellement.";
      openProduct({code,add:true,message});
    }
    render();syncCamera();
  }
  $("code-form").onsubmit=e=>{
    e.preventDefault();if(!writable())return;
    unlockAudio();const code=$("code").value;$("code").value="";lookup(code);
  };
  $("search").oninput=renderCatalogue;
  $("new-product").onclick=()=>openProduct({});
  for(const category of K.categories){const option=el("option","",category);option.value=category;$("product-category").append(option);}
  function openProduct({product=null,code="",add=false,message=""}) {
    if(!allowed()||receipt||dialogOpen)return;
    editProduct=product;addAfterSave=add;dialogOpen=true;syncCamera();
    $("dialog-title").textContent=product?"Modifier l’article":"Nouvel article";
    $("dialog-message").textContent=message;
    $("product-code").value=product?.code??code;
    $("product-code").readOnly=Boolean(product||code);
    $("product-name").value=product?.name??"";
    $("product-category").value=product?.category??"Autre";
    $("product-price").value=((product?.price??K.estimate(code||"local","Autre"))/100).toFixed(2).replace(".",",");
    $("product-error").textContent="";$("save-product").textContent=add?"Enregistrer et ajouter":"Enregistrer";
    $("product-dialog").showModal();render();
  }
  $("product-category").onchange=()=>{
    if(!editProduct)$("product-price").value=(K.estimate($("product-code").value||$("product-name").value,$("product-category").value)/100).toFixed(2).replace(".",",");
  };
  $("close-product").onclick=()=>$("product-dialog").close();
  $("product-dialog").addEventListener("close",()=>{
    dialogOpen=false;editProduct=null;addAfterSave=false;render();syncCamera();
  });
  $("product-form").onsubmit=e=>{
    e.preventDefault();if(!allowed()||!dialogOpen)return;
    const code=K.normalize($("product-code").value),name=$("product-name").value.trim(),price=C.parse($("product-price").value);
    if((code&&!K.validCode(code))||!name||!C.validPrice(price)){$("product-error").textContent="Vérifie le code, le nom et le prix (0 à 9 999,99 €).";return;}
    if(code&&!editProduct&&catalogue.get(code)){$("product-error").textContent="Ce code existe déjà. Modifie l’article depuis le catalogue.";return;}
    const id=editProduct?.id||(code||"local:"+(window.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2)));
    const p={id,code,name,price,category:$("product-category").value,source:editProduct?.source||"local"};
    let saved;try{saved=catalogue.put(p);}catch{$("product-error").textContent="Article invalide.";return;}
    const add=addAfterSave;dialogOpen=false;$("product-dialog").close();
    if(add)addProduct(p);else render();
    if(!saved)status("Catalogue non sauvegardé.");
  };
  $("camera").onclick=()=>{
    if(!writable())return;
    unlockAudio();cameraWanted=!cameraWanted;
    if(!cameraWanted){$("scan-status").textContent="Caméra arrêtée.";$("camera-direct").hidden=true;}
    syncCamera();
  };
  $("camera-direct").onclick = () => { persist(); scanner.stop(); };
  $("video").onclick = () => { if (!cameraWanted && writable()) $("camera").click(); };
  function setPaused(value) {
    paused=value;epoch++;busy=false;$("paused").hidden=!paused;
    $("dashboard").inert=paused;
    if(paused){persist();$("scan-status").textContent="Caméra en pause.";}
    render();syncCamera();
  }
  $("pause").onclick=()=>setPaused(!paused);
  $("resume").onclick=()=>setPaused(false);
  $("fullscreen").onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(window.parent!==window&&window.parent.document.fullscreenElement)await window.parent.document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{status("Plein écran indisponible.");}
  };
  $("home").onclick=e=>{
    try{if(window.parent!==window&&window.parent.GmrGameHost){e.preventDefault();persist();scanner.stop();window.parent.GmrGameHost.navigate("home");}}catch{/* Standalone navigation. */}
  };
  document.addEventListener("pointerdown",unlockAudio,{once:true});
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){epoch++;busy=false;scanner.stop();persist();}
    else{render();syncCamera();}
  });
  window.addEventListener("pagehide",()=>{epoch++;scanner.stop();});
  playTime=GmrPlayTime.mountGame({host:$("mag"),isPlaying:()=>!paused,onBlocked:()=>{
    epoch++;busy=false;cameraWanted=false;scanner.stop();persist();
    if($("product-dialog").open)$("product-dialog").close();
    $("scan-status").textContent="Temps de jeu terminé.";render();
  }});
  // mountGame's initial callback runs before the assignment above; render again.
  render();if(catalogue.storageError)status("Catalogue local illisible : données existantes conservées.");
  window.addEventListener("focus",()=>{render();syncCamera();});
  window.addEventListener("storage",()=>{render();syncCamera();});
})();
