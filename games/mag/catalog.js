"use strict";
const MagCatalog = (() => {
  const key = "gmr:v1:mag:catalog";
  const categories = ["Médicaments", "Premiers soins", "Hygiène", "Soins du corps", "Dentaire", "Bébé", "Accessoires", "Compléments", "Autre",
    "Épicerie", "Fruits et légumes", "Boulangerie", "Boissons", "Produits frais", "Maison"];
  const legacyDefaults = [
    ["pain", "Baguette", "Boulangerie", 120], ["pomme", "Pomme", "Fruits et légumes", 65],
    ["banane", "Banane", "Fruits et légumes", 75], ["croissant", "Croissant", "Boulangerie", 110],
    ["tomate", "Tomate", "Fruits et légumes", 80], ["carotte", "Carotte", "Fruits et légumes", 45]
  ].map(([id, name, category, price]) => ({ id: "local:" + id, code: "", name, category, price, source: "local" }));
  const defaults = [
    ["pansements", "Pansements adhésifs", "Premiers soins", 350],
    ["compresses", "Compresses stériles", "Premiers soins", 290],
    ["serum", "Sérum physiologique", "Premiers soins", 410],
    ["dentifrice", "Dentifrice", "Dentaire", 320],
    ["brosse", "Brosse à dents", "Dentaire", 250],
    ["savon", "Savon doux", "Hygiène", 380],
    ["creme", "Crème hydratante", "Soins du corps", 790],
    ["baume", "Baume à lèvres", "Soins du corps", 450],
    ["thermometre", "Thermomètre", "Accessoires", 890],
    ["coton", "Coton pour bébé", "Bébé", 270],
  ].map(([id, name, category, price]) => ({ id: "local:" + id, code: "", name, category, price, source: "local" }));
  // Individually verified product identifiers, independent of online APIs.
  // Sources: manufacturer and VIDAL presentation lists (see architecture).
  const referenceProducts = [
    ["3282770053029", "Ducray Dexyane – Gel nettoyant surgras 400 ml", 1090],
    ["3282770113556", "Ducray Dexyane – Gel nettoyant surgras 100 ml", 490],
    ["3282770142280", "Avène Tolérance – Lotion nettoyante gélifiée 200 ml", 1290],
    ["3282770142273", "Avène Tolérance – Lotion nettoyante gélifiée 400 ml", 1890],
    ["3662361002580", "SVR Sun Secure – Lait après-soleil 200 ml", 1390],
  ].map(([code, name, price]) => ({ id: code, code, name, category: "Soins du corps", price, source: "local" }));
  const referenceAliases = new Map([
    ["3401528546631", "3282770053029"],
    ["3401360167834", "3662361002580"],
  ]);
  function normalize(code) {
    const s = String(code ?? "").trim();
    // EAN-13 starting with 0 is equivalent to UPC-A.
    return /^0\d{12}$/.test(s) ? s.slice(1) : s;
  }
  function isMedicineCode(code) { return /^3400\d{9}$/.test(code); }
  function validCode(code) { return /^\d{4,14}$/.test(code); }
  function searchProductUrl(code) {
    const normalized = normalize(code);
    return validCode(normalized) ? "https://www.google.com/search?q=" + encodeURIComponent(normalized + " parapharmacie") : null;
  }
  function validProduct(p) {
    return p && typeof p.id === "string" && typeof p.code === "string" &&
      typeof p.name === "string" && p.name.trim() && p.name.length <= 150 &&
      categories.includes(p.category) && Number.isSafeInteger(p.price) &&
      p.price >= 0 && p.price <= 999999 &&
      (p.code === "" ? p.id.startsWith("local:") : validCode(p.code) && p.id === normalize(p.code)) &&
      ["local", "obf", "off", "opf", "bdpm"].includes(p.source);
  }
  function create(storage) {
    let products = new Map([...defaults, ...referenceProducts].map(p => [p.id, { ...p }]));
    const presets = new Map([...defaults, ...referenceProducts].map(p => [p.id, p]));
    const removedPresets = new Set();
    let error = false;
    try {
      const data = JSON.parse(storage.getItem(key) || "null");
      if (data?.version === 1 && Array.isArray(data.products)) {
        // Optional field keeps v1 saves compatible and prevents deleted presets
        // from reappearing on the next launch.
        if (Array.isArray(data.removedPresets)) {
          for (const id of data.removedPresets) {
            if (typeof id !== "string") continue;
            removedPresets.add(id);
            products.delete(id);
          }
        }
        for (const p of data.products) {
          if (!validProduct(p)) continue;
          // Remove only untouched former grocery shortcuts; preserve edited
          // shortcuts, scanned products, custom articles and saved prices.
          const legacy = legacyDefaults.find(item => item.id === p.id);
          if (legacy && ["id", "code", "name", "category", "price", "source"].every(k => p[k] === legacy[k])) continue;
          if (!removedPresets.has(p.id)) products.set(p.id, p);
        }
      } else if (data !== null) error = true;
    } catch { error = true; }
    function save() {
      if (error) return false;
      try { storage.setItem(key, JSON.stringify({ version: 1, products: [...products.values()], removedPresets: [...removedPresets] })); return true; }
      catch { return false; }
    }
    function put(p) {
      if (!validProduct(p)) throw new Error("Article invalide");
      products.set(p.id, { ...p });
      removedPresets.delete(p.id);
      return save();
    }
    function remove(id) {
      const previous = products.get(id);
      if (!previous || error) return false;
      const wasRemoved = removedPresets.has(id);
      products.delete(id);
      if (presets.has(id)) removedPresets.add(id);
      if (save()) return true;
      // Do not report a successful deletion if storage failed.
      products.set(id, previous);
      if (!wasRemoved) removedPresets.delete(id);
      return false;
    }
    function get(code) {
      const normalized = normalize(code);
      return products.get(normalized) || products.get(referenceAliases.get(normalized)) || null;
    }
    function search(query = "") {
      const q = query.trim().toLocaleLowerCase("fr");
      return [...products.values()].filter(p => (p.name + " " + p.code + " " + p.category).toLocaleLowerCase("fr").includes(q) || referenceAliases.get(q) === p.id);
    }
    function isRegistered(p) {
      const original = presets.get(p.id);
      return !original || ["id","code","name","category","price","source"].some(k => p[k] !== original[k]);
    }
    function list({query="", category="", origin=""} = {}) {
      return search(query).filter(p => (!category || p.category === category) &&
        (!origin || (origin === "registered" ? isRegistered(p) : !isRegistered(p))))
        .sort((a,b) => a.name.localeCompare(b.name,"fr") || a.id.localeCompare(b.id));
    }
    return { get, search, list, isRegistered, put, remove, save, defaults: defaults.map(p => p.id), get storageError() { return error; } };
  }
  function estimate(code, category) {
    const ranges = { "Épicerie": [120, 550], "Fruits et légumes": [50, 200], "Boulangerie": [90, 350],
      "Boissons": [80, 350], "Produits frais": [120, 450], "Hygiène": [180, 650], "Maison": [200, 800], "Premiers soins": [200, 750], "Soins du corps": [350, 1200], "Dentaire": [200, 650], "Bébé": [200, 900], "Accessoires": [250, 1500], "Compléments": [400, 1400], "Médicaments": [250, 1200], "Autre": [100, 600] };
    const [min, max] = ranges[category] || ranges.Autre;
    let hash = 0; for (const ch of String(code)) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) >>> 0;
    return min + 5 * (hash % (1 + Math.floor((max - min) / 5)));
  }
  return { key, categories, normalize, isMedicineCode, validCode, searchProductUrl, validProduct, create, estimate };
})();
if (typeof module !== "undefined") module.exports = MagCatalog;
