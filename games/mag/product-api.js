"use strict";
const MagProductApi = (() => {
  const endpoints=[["off","https://world.openfoodfacts.org"],["opf","https://world.openproductsfacts.org"]];
  function category(p) {
    const s=[p.categories,p.product_name,p.product_name_fr,...(p.categories_tags||[])].filter(Boolean).join(" ").toLowerCase();
    if(/toothpaste|dentifrice|toothbrush|brosse à dents|dental|bucco/.test(s))return "Dentaire";
    if(/pansement|bandage|compresses|sérum physiologique|first aid/.test(s))return "Premiers soins";
    if(/baby|bébé|lingette/.test(s))return "Bébé";
    if(/moisturi|hydratant|crème|cream|lip balm|baume à lèvres|sunscreen|solaire/.test(s))return "Soins du corps";
    if(/supplement|complément alimentaire|vitamin/.test(s))return "Compléments";
    if(/thermom[eè]tr|thermometer/.test(s))return "Accessoires";
    if(/shampoo|soap|savon|hygien/.test(s))return "Hygiène";
    if(/detergent|lessive|household|nettoyant/.test(s))return "Maison";
    if(/beverage|drink|juice|boisson|jus |water|eaux/.test(s))return "Boissons";
    if(/dairy|milk|cheese|yogurt|lait|fromage|yaourt/.test(s))return "Produits frais";
    if(/bread|bakery|boulanger|pain|croissant/.test(s))return "Boulangerie";
    if(/fruit|vegetable|légume/.test(s))return "Fruits et légumes";
    return "Épicerie";
  }
  function medicineFromResponse(data, code, sourceDate, catalogue = MagCatalog) {
    const items = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [data];
    for (const item of items) {
      const box = Array.isArray(item?.presentation) && item.presentation.find(p => String(p.cip13) === code);
      if (!box || typeof item.elementPharmaceutique !== "string" || !item.elementPharmaceutique.trim()) continue;
      const name = [item.elementPharmaceutique.trim(), String(box.libelle || "").trim()].filter(Boolean).join(" — ");
      return { id:code, code, name:name.slice(0,150), category:"Médicaments",
        price:catalogue.estimate(code,"Médicaments"), source:"bdpm", sourceDate };
    }
    return null;
  }
  function create(fetcher=fetch, clock=()=>Date.now()) {
    const inFlight=new Map(), cache=new Map(), calls=[];
    async function request(code,source,base) {
      const now=clock();
      while(calls.length&&now-calls[0]>=60000)calls.shift();
      // Conservative combined limit for both services.
      if(calls.length>=12)return {kind:"limited"};
      calls.push(now);
      const ctrl=new AbortController(), timeout=setTimeout(()=>ctrl.abort(),4500);
      try {
        const url=new URL("/api/v2/product/"+encodeURIComponent(code)+".json",base);
        url.searchParams.set("fields","product_name_fr,product_name,brands,quantity,categories,categories_tags");
        // Browsers may drop custom User-Agent; app_name/version provide additional identification.
        url.searchParams.set("app_name","GMR-MAG");
        url.searchParams.set("app_version","1.0");
        const response=await fetcher(url.href,{signal:ctrl.signal,credentials:"omit",headers:{"User-Agent":"GMR-MAG/1.0 (https://github.com/Sek44/gmr)"}});
        if(response.status===404)return {kind:"missing"};
        if(!response.ok)return {kind:"unavailable"};
        const data=await response.json(),p=data.product;
        if(data.status===0||!p)return {kind:"missing"};
        const name=String(p.product_name_fr||p.product_name||"").trim();
        if(!name)return {kind:"missing"};
        const cat=source==="opf"&&category(p)==="Épicerie"?"Autre":category(p);
        const full=[name,p.quantity].filter(Boolean).join(" ").slice(0,150);
        return {kind:"found",product:{id:code,code,name:full,category:cat,price:MagCatalog.estimate(code,cat),source}};
      } catch { return {kind:"unavailable"}; }
      finally {clearTimeout(timeout);}
    }
    async function requestMedicine(code) {
      const now = clock();
      while (calls.length && now - calls[0] >= 60000) calls.shift();
      if (calls.length >= 12) return {kind:"limited"};
      calls.push(now);
      const ctrl = new AbortController(), timeout = setTimeout(() => ctrl.abort(), 4500);
      try {
        const url = new URL("https://medicaments-api.giygas.dev/v1/medicaments");
        url.searchParams.set("cip", code);
        const response = await fetcher(url.href, {signal:ctrl.signal, credentials:"omit", referrerPolicy:"no-referrer"});
        if (response.status === 404) return {kind:"missing"};
        if (!response.ok) return {kind:"unavailable"};
        const data = await response.json();
        const modified = response.headers?.get("Last-Modified");
        const sourceDate = modified && Number.isFinite(Date.parse(modified)) ?
          new Date(modified).toISOString().slice(0,10) :
          "consulté le " + new Date(now).toISOString().slice(0,10);
        const product = medicineFromResponse(data,code,sourceDate);
        return product ? {kind:"found",product} : {kind:"missing"};
      } catch { return {kind:"unavailable"}; }
      finally { clearTimeout(timeout); }
    }
    async function run(code) {
      if (MagCatalog.isMedicineCode(code)) {
        const result = await requestMedicine(code);
        if (result.kind === "found") cache.set(code,result);
        return result;
      }
      let result=await request(code,...endpoints[0]);
      if(result.kind==="missing")result=await request(code,...endpoints[1]);
      if(result.kind==="found"||result.kind==="missing")cache.set(code,result);
      return result;
    }
    function lookup(raw) {
      const code=MagCatalog.normalize(raw);
      if(!MagCatalog.validCode(code))return Promise.resolve({kind:"missing"});
      if(cache.has(code))return Promise.resolve(cache.get(code));
      if(inFlight.has(code))return inFlight.get(code);
      const pending=run(code).finally(()=>inFlight.delete(code));
      inFlight.set(code,pending);return pending;
    }
    return {lookup};
  }
  return {create,category,medicineFromResponse};
})();
if(typeof module!=="undefined")module.exports=MagProductApi;
