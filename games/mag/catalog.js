"use strict";
const MagCatalog = (() => {
  const key = "gmr:v1:mag:catalog";
  const recordPrefix = key + ":product:";
  function isStorageKey(changedKey) {
    return changedKey === null || changedKey === key || changedKey.startsWith(recordPrefix);
  }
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
    const presets = new Map([...defaults, ...referenceProducts].map(p => [p.id, p]));
    const withPresets = () => new Map([...presets].map(([id, p]) => [id, { ...p }]));
    let products = withPresets();
    let error = false;

    function refresh() {
      const next = withPresets();
      try {
        // Keep the old v1 snapshot as a read-only baseline; no migration writes.
        const data = JSON.parse(storage.getItem(key) || "null");
        if (data !== null) {
          if (data.version !== 1 || !Array.isArray(data.products)) {
            throw new Error("Catalogue illisible");
          }
          const removed = new Set(Array.isArray(data.removedPresets) ? data.removedPresets : []);
          for (const id of removed) next.delete(id);
          for (const p of data.products) {
            if (!validProduct(p) || removed.has(p.id)) continue;
            // Keep edited grocery shortcuts, but not obsolete untouched defaults.
            const legacy = legacyDefaults.find(item => item.id === p.id);
            if (legacy && ["id", "code", "name", "category", "price", "source"].every(k => p[k] === legacy[k])) continue;
            next.set(p.id, p);
          }
        }
        for (let i = 0, count = storage.length; i < count; i++) {
          const entryKey = storage.key(i);
          if (!entryKey?.startsWith(recordPrefix)) continue;
          const raw = storage.getItem(entryKey);
          if (raw === null) continue;
          const id = entryKey.slice(recordPrefix.length);
          let value;
          try { value = JSON.parse(raw); }
          catch { continue; } // Ignore a malformed individual record.
          if (value === null) next.delete(id);
          else if (validProduct(value) && value.id === id) next.set(id, value);
        }
        products = next;
        error = false;
      } catch {
        error = true;
      }
    }
    refresh();

    function writeRecord(id, value) {
      if (error) return false;
      // One atomic write per product. A stale tab cannot replace other records.
      try { storage.setItem(recordPrefix + id, JSON.stringify(value)); return true; }
      catch { return false; }
    }
    function put(p) {
      if (!validProduct(p)) throw new Error("Article invalide");
      products.set(p.id, { ...p });
      return writeRecord(p.id, p);
    }
    function remove(id) {
      if (!products.has(id) || !writeRecord(id, null)) return false;
      products.delete(id);
      return true;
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
    return { get, search, list, isRegistered, put, remove, refresh, defaults: defaults.map(p => p.id), get storageError() { return error; } };
  }
  function estimate(code, category) {
    const ranges = { "Épicerie": [120, 550], "Fruits et légumes": [50, 200], "Boulangerie": [90, 350],
      "Boissons": [80, 350], "Produits frais": [120, 450], "Hygiène": [180, 650], "Maison": [200, 800], "Premiers soins": [200, 750], "Soins du corps": [350, 1200], "Dentaire": [200, 650], "Bébé": [200, 900], "Accessoires": [250, 1500], "Compléments": [400, 1400], "Médicaments": [250, 1200], "Autre": [100, 600] };
    const [min, max] = ranges[category] || ranges.Autre;
    let hash = 0; for (const ch of String(code)) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) >>> 0;
    return min + 5 * (hash % (1 + Math.floor((max - min) / 5)));
  }
  return { key, isStorageKey, categories, normalize, isMedicineCode, validCode, searchProductUrl, validProduct, create, estimate };
})();
if (typeof module !== "undefined") module.exports = MagCatalog;
