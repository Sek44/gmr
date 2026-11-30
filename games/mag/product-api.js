"use strict";
const MagProductApi = (() => {
  const endpoints = [
    ["obf", "https://world.openbeautyfacts.org"],
    ["off", "https://world.openfoodfacts.org"],
    ["opf", "https://world.openproductsfacts.org"],
  ];
  function category(p, source) {
    const s=[p.categories,p.product_name,p.product_name_fr,...(p.categories_tags||[])].filter(Boolean).join(" ").toLowerCase();
    if(/toothpaste|dentifrice|toothbrush|brosse à dents|dental|bucco/.test(s))return "Dentaire";
    if(/pansement|bandage|compresses|sérum physiologique|first aid/.test(s))return "Premiers soins";
    if(/baby|bébé|lingette/.test(s))return "Bébé";
    if(/moisturi|hydratant|crème|cream|lip balm|baume à lèvres|sunscreen|solaire|skin.care|skincare|soins? (?:de la peau|du visage|du corps)|lotion|sérum|serum|cosmeti|cosméti/.test(s))return "Soins du corps";
    if(/supplement|complément alimentaire|vitamin/.test(s))return "Compléments";
    if(/thermom[eè]tr|thermometer/.test(s))return "Accessoires";
    if(/shampoo|shampo|soap|savon|hygien|hygièn|deodorant|déodorant|gel douche|shower gel/.test(s))return "Hygiène";
    if(source==="obf")return "Soins du corps";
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
  function create(fetcher=fetch, clock=()=>Date.now(), catalogue=MagCatalog) {
    const inFlight=new Map(), cache=new Map(), calls=new Map();
    function reserve(provider) {
      const now=clock(), history=calls.get(provider)||[];
      while(history.length && now-history[0]>=60000) history.shift();
      if(history.length>=12) return false;
      history.push(now); calls.set(provider,history); return true;
    }
    async function request(code,source,base) {
      if(!reserve(source))return {kind:"limited"};
      const ctrl=new AbortController(), timeout=setTimeout(()=>ctrl.abort(),4500);
      try {
        const url=new URL("/api/v2/product/"+encodeURIComponent(code)+".json",base);
        url.searchParams.set("fields","product_name_fr,product_name,generic_name_fr,generic_name,brands,quantity,categories,categories_tags,product_type");
        url.searchParams.set("lc","fr");
        if (source === "obf") url.searchParams.set("product_type","all");
        // Browsers may drop custom User-Agent; app_name/version provide additional identification.
        url.searchParams.set("app_name","GMR-MAG");
        url.searchParams.set("app_version","1.0");
        const response=await fetcher(url.href,{signal:ctrl.signal,credentials:"omit",headers:{"User-Agent":"GMR-MAG/1.0 (https://github.com/Sek44/gmr)"}});
        if(response.status===404)return {kind:"missing"};
        if(!response.ok)return {kind:"unavailable"};
        const data=await response.json(),p=data.product;
        if(data.status===0||!p)return {kind:"missing"};
        const name=String(p.product_name_fr||p.product_name||p.generic_name_fr||p.generic_name||"").trim();
        if(!name)return {kind:"missing"};
        // The universal query may redirect to another Product Opener server.
        const typeSources = {beauty:"obf",food:"off",product:"opf"};
        const hostSources = {"world.openbeautyfacts.org":"obf","world.openfoodfacts.org":"off","world.openproductsfacts.org":"opf"};
        if (p.product_type === "petfood") return {kind:"missing"};
        let actualSource = typeSources[p.product_type] || source;
        if (!typeSources[p.product_type] && response.url) {
          const host = new URL(response.url).hostname;
          if (host === "world.openpetfoodfacts.org") return {kind:"missing"};
          actualSource = hostSources[host] || actualSource;
        }
        const classified = category(p, actualSource);
        const cat = actualSource === "opf" && classified === "Épicerie" ? "Autre" : classified;
        const brand = actualSource === "obf" ? String(p.brands || "").split(",")[0].trim() : "";
        const prefix = brand && !name.toLocaleLowerCase("fr").includes(brand.toLocaleLowerCase("fr")) ? brand : "";
        const quantity = String(p.quantity || "").trim();
        const suffix = quantity && !name.toLocaleLowerCase("fr").includes(quantity.toLocaleLowerCase("fr")) ? quantity : "";
        const full = [prefix, name, suffix].filter(Boolean).join(" ").slice(0, 150);
        return {kind:"found",product:{id:code,code,name:full,category:cat,price:catalogue.estimate(code,cat),source:actualSource}};
      } catch { return {kind:"unavailable"}; }
      finally {clearTimeout(timeout);}
    }
    async function requestMedicine(code) {
      const now = clock();
      if (!reserve("bdpm")) return {kind:"limited"};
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
        const product = medicineFromResponse(data,code,sourceDate,catalogue);
        return product ? {kind:"found",product} : {kind:"missing"};
      } catch { return {kind:"unavailable"}; }
      finally { clearTimeout(timeout); }
    }
    async function run(code) {
      if (catalogue.isMedicineCode(code)) {
        const result = await requestMedicine(code);
        if (result.kind === "found") cache.set(code,result);
        return result;
      }
      let unavailable = false, limited = false;
      for (const endpoint of endpoints) {
        const result = await request(code, ...endpoint);
        if (result.kind === "found") {
          cache.set(code, result);
          return result;
        }
        if (result.kind === "limited") limited = true;
        if (result.kind === "unavailable") unavailable = true;
      }
      // A failed provider is not evidence that the product is absent.
      if (limited) return {kind:"limited"};
      if (unavailable) return {kind:"unavailable"};
      const missing = {kind:"missing"};
      cache.set(code, missing);
      return missing;
    }
    function lookup(raw) {
      const code=catalogue.normalize(raw);
      if(!catalogue.validCode(code))return Promise.resolve({kind:"missing"});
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
