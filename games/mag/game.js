"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const C = MagCheckout, K = MagCatalog;
  const catalogue = K.create({
    get length() { return localStorage.length; },
    key: index => localStorage.key(index),
    getItem: key => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  });
  const api = MagProductApi.create();
  let state = C.create(), receipt = null, busy = false;
  let managerOpen = false;
  let cameraWanted = false, dialogOpen = false, confirmation = false, editProduct = null, addAfterSave = false;
  let playTime = null, audio = null, epoch = 0;
  const binding = GameState.create("mag").bind({
    snapshot: () => ({ saveRevision: 1, cart: state }),
    restore: saved => { if (saved?.saveRevision === 1) state = C.restore(saved.cart); },
  });
  function allowed() { return Boolean(playTime?.canPlay()) && !document.hidden; }
  function writable() { return allowed() && !managerOpen && !receipt && !busy && !dialogOpen && !confirmation; }
  function canScan() { return writable() && !managerOpen && cameraWanted; }
  const scanner = MagScanner.create($("video"), {
    allowed: canScan,
    preview: $("camera-preview"),
    onCode: code => {
      if (!writable() || !K.validCode(code)) return;
      beep();
      flashScan();
      lookup(code);
    },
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
      if (audio && audio.state !== "running" && audio.state !== "closed") audio.resume().catch(()=>{});
    } catch { /* Sound is optional. */ }
  }
  function beep() {
    if (!audio) return;
    const context = audio;
    function play() {
      if (context.state !== "running") return;
      try {
        const osc = context.createOscillator(), gain = context.createGain();
        const now = context.currentTime;
        osc.type = "sine";
        osc.frequency.value = 1600;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.28, now + 0.006);
        gain.gain.setValueAtTime(0.28, now + 0.075);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(gain);
        gain.connect(context.destination);
        osc.onended = () => { osc.disconnect(); gain.disconnect(); };
        osc.start(now);
        osc.stop(now + 0.15);
      } catch { /* Sound is optional. */ }
    }
    if (context.state === "running") play();
    else {
      const requested = performance.now();
      context.resume().then(() => {
        if (performance.now() - requested < 500) play();
      }).catch(() => {});
    }
  }
  function flashScan() {
    const feedback = $("scan-feedback");
    feedback.classList.remove("is-read");
    void feedback.offsetWidth;
    feedback.classList.add("is-read");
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
    const lines = receipt?.lines ?? state.lines;
    if(!lines.length)parent.append(el("p","mag-empty","Scanne ou sélectionne un article."));
    lines.forEach((line,i)=>{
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
  function renderReceipt() {
    const data = receipt ?? C.ticket(state);
    const date = receipt ? new Date(receipt.date) : new Date();
    $("receipt-date").dateTime = date.toISOString();
    $("receipt-date").textContent = date.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
    const parent = $("receipt-lines");
    parent.replaceChildren();
    if (!data.lines.length) parent.append(el("p", "mag-receipt-empty", "Aucun article"));
    for (const line of data.lines) {
      const row = el("div", "mag-receipt-line");
      const name = el("div", "", line.name);
      name.append(el("small", "", line.qty + " × " + C.format(line.price)));
      row.append(name, el("strong", "", C.format(line.qty * line.price)));
      parent.append(row);
    }
    $("receipt-ht").textContent = C.format(data.ht);
    $("receipt-vat").textContent = C.format(data.vat);
    $("receipt-total").textContent = C.format(data.total);
    $("receipt-footer").textContent = receipt ? "Merci de votre visite !" : "Ticket provisoire";
    const enabled = writable();
    $("pay").hidden = Boolean(receipt); $("next").hidden = !receipt;
    $("pay").disabled = !enabled || !state.lines.length;
    $("next").disabled = !allowed() || busy || dialogOpen || confirmation;
    $("cancel-cart").disabled = !enabled || !state.lines.length;
    for (const b of document.querySelectorAll("#code-form button")) b.disabled = !enabled;
    $("code").disabled = !enabled; $("new-product").disabled = !enabled;
    $("search").disabled = !enabled; $("camera").disabled = !allowed() || Boolean(receipt) || dialogOpen || busy || confirmation;
  }
  function renderCatalogue() {
    const parent=$("products");parent.replaceChildren();
    const items=catalogue.search($("search").value);
    if(!items.length)parent.append(el("p","mag-empty","Aucun article"));
    for(const p of items) {
      const tile=el("div","mag-product-tile"), add=button(p.name,"mag-add",()=>addProduct(p),"Ajouter "+p.name);
      add.append(el("small","mag-product-category",p.category), el("small","",C.format(p.price)));
      if (p.source === "bdpm") {
        const source = "BDPM · " + (p.sourceDate || "date indisponible");
        add.title = source;
        add.append(el("small", "mag-product-category", source));
      }
      const edit=button("✎","mag-edit",()=>openProduct({product:p}),"Modifier "+p.name);
      add.disabled=edit.disabled=!writable();tile.append(add,edit);parent.append(tile);
    }
  }
  function renderManager() {
    const all = catalogue.list();
    const rows = catalogue.list({
      query: $("manager-search").value,
      category: $("manager-category").value,
      origin: $("manager-origin").value,
    });
    $("manager-count").textContent = rows.length + " / " + all.length + " produits · " +
      all.filter(p=>catalogue.isRegistered(p)).length + " enregistrés ou personnalisés";
    const parent = $("manager-rows");
    parent.replaceChildren();
    const sources = {local:"Local",obf:"Open Beauty Facts",off:"Open Food Facts",opf:"Open Products Facts",bdpm:"BDPM"};
    for (const p of rows) {
      const tr = el("tr");
      const values = [p.name,p.code||"—",p.category,
        catalogue.isRegistered(p) ? sources[p.source] || "Local" : "Prédéfini",C.format(p.price)];
      const labels = ["Produit","Code-barres","Catégorie","Origine","Prix TTC"];
      values.forEach((value,i)=>{
        const cell=el("td",i===4?"mag-manager-price":"",value);
        cell.dataset.label=labels[i];
        tr.append(cell);
      });
      const action=el("td","mag-manager-action");
      const edit=button("Modifier","",()=>openProduct({product:p}),"Modifier "+p.name);
      const remove=button("Supprimer","mag-delete-product",()=>deleteProduct(p),"Supprimer "+p.name);
      edit.disabled=remove.disabled=!allowed()||dialogOpen||confirmation;
      action.append(edit,remove);tr.append(action);parent.append(tr);
    }
    $("manager-empty").hidden=rows.length!==0;
    $("manager-add").disabled=!allowed()||dialogOpen||confirmation;
    $("manager-back").disabled=confirmation;
  }
  async function deleteProduct(p) {
    if (!managerOpen || !allowed() || dialogOpen || confirmation) return;
    confirmation=true;
    syncCamera();render();
    try {
      const yes=await AppConfirm.ask({
        title:"Supprimer ce produit ?",
        message:"« "+p.name+" » sera retiré du catalogue local. Les articles déjà présents dans le panier seront conservés.",
        confirmText:"Supprimer",
        cancelText:"Annuler",
      });
      if (yes && managerOpen && allowed()) {
        const saved=catalogue.remove(p.id);
        $("manager-status").textContent=saved?"Produit supprimé.":"Suppression impossible : catalogue non sauvegardé.";
      }
    } finally {
      confirmation=false;
      render();syncCamera();
    }
  }
  function showManager(value) {
    if (confirmation || dialogOpen || (value && (!allowed() || busy))) return;
    managerOpen=value;
    $("dashboard").hidden=value;
    $("catalogue-manager").hidden=!value;
    $("manage-products").setAttribute("aria-expanded",String(value));
    persist();syncCamera();render();
    if(value) $("manager-back").focus({preventScroll:true});
  }
  $("manage-products").onclick=()=>showManager(!managerOpen);
  $("manager-back").onclick=()=>showManager(false);
  $("manager-add").onclick=()=>openProduct({});
  $("manager-search").oninput=renderManager;
  $("manager-category").onchange=renderManager;
  $("manager-origin").onchange=renderManager;
  for(const category of K.categories) {
    const option=el("option","",category);option.value=category;$("manager-category").append(option);
  }
  function render() {
    renderCart();renderReceipt();renderCatalogue();
    $("manage-products").disabled=!allowed()||busy||dialogOpen||confirmation;
    if(managerOpen)renderManager();
  }
  function addProduct(p) {
    if(!writable()||!C.add(state,p))return;
    $("last-product").textContent=p.name+" · "+C.format(p.price);
    status("");persist();render();
    $("lines").scrollTop=$("lines").scrollHeight;
  }
  function adjust(i,delta) { if(writable()&&C.change(state,i,delta)){persist();render();} }
  $("pay").onclick=()=>{
    if(!writable())return;
    const result=C.settle(state);if(!result)return;
    receipt=result;epoch++;scanner.stop();status("Vente enregistrée.");persist();render();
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
    if(yes&&allowed()){state=C.create();epoch++;$("last-product").textContent="Prêt à scanner";persist();}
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
      $("last-product").textContent = "Code lu : " + code + " · " + (result.kind === "missing" ? "Produit inconnu" : "Recherche indisponible");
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
    if(!allowed()||(!managerOpen&&receipt)||dialogOpen||confirmation)return;
    editProduct=product;addAfterSave=add;dialogOpen=true;syncCamera();
    $("dialog-title").textContent=product?"Modifier le produit":"Nouveau produit";
    $("dialog-message").textContent=message;
    $("product-code").value=product?.code??code;
    $("product-code").readOnly=Boolean(product||code);
    updateProductSearch();
    $("product-name").value=product?.name??"";
    $("product-category").value=product?.category??(K.isMedicineCode(code)?"Médicaments":"Autre");
    $("product-price").value=((product?.price??K.estimate(code||"local",K.isMedicineCode(code)?"Médicaments":"Autre"))/100).toFixed(2).replace(".",",");
    $("product-error").textContent="";$("save-product").textContent=add?"Enregistrer et ajouter":"Enregistrer";
    $("product-dialog").showModal();
    productViewport.fit();
    render();
  }
  function updateProductSearch() {
    const link = $("product-web-search");
    const url = editProduct ? null : K.searchProductUrl($("product-code").value);
    link.hidden = !url;
    if (url) link.href = url;
    else link.removeAttribute("href");
  }
  $("product-code").addEventListener("input", updateProductSearch);
  $("product-category").onchange=()=>{
    if(!editProduct)$("product-price").value=(K.estimate($("product-code").value||$("product-name").value,$("product-category").value)/100).toFixed(2).replace(".",",");
  };
  const productViewport = MagDialogViewport.attach($("product-dialog"), window);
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
    const p={id,code,name,price,category:$("product-category").value,source:editProduct?.source||"local",...(editProduct?.sourceDate?{sourceDate:editProduct.sourceDate}:{})};
    let saved;try{saved=catalogue.put(p);}catch{$("product-error").textContent="Article invalide.";return;}
    const add=addAfterSave;dialogOpen=false;$("product-dialog").close();
    if(add)addProduct(p);else render();
    if(managerOpen)$("manager-status").textContent=saved?"Produit enregistré.":"Catalogue non sauvegardé.";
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
  $("home").onclick=e=>{
    try{if(window.parent!==window&&window.parent.GmrGameHost){e.preventDefault();persist();scanner.stop();window.parent.GmrGameHost.navigate("home");}}catch{/* Standalone navigation. */}
  };
  document.addEventListener("pointerdown",unlockAudio,{once:true});
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){epoch++;busy=false;scanner.stop();persist();}
    else{render();syncCamera();}
  });
  window.addEventListener("pagehide",()=>{epoch++;scanner.stop();});
  playTime=GmrPlayTime.mountGame({host:$("mag"),isPlaying:()=>true,onBlocked:()=>{
    epoch++;busy=false;cameraWanted=false;scanner.stop();persist();
    if($("product-dialog").open)$("product-dialog").close();
    $("scan-status").textContent="Temps de jeu terminé.";render();
  }});
  // mountGame's initial callback runs before the assignment above; render again.
  render();if(catalogue.storageError)status("Catalogue local illisible : données existantes conservées.");
  window.addEventListener("focus",()=>{render();syncCamera();});
  window.addEventListener("storage", event => {
    if (K.isStorageKey(event.key) && event.storageArea === localStorage) catalogue.refresh();
    render();syncCamera();
  });
})();
