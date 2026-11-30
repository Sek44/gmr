"use strict";
const MagCatalog = (() => {
  const key = "gmr:v1:mag:catalog";
  const categories = ["Épicerie", "Fruits et légumes", "Boulangerie", "Boissons", "Produits frais", "Hygiène", "Maison", "Autre"];
  const defaults = [
    ["pain", "Baguette", "Boulangerie", 120], ["pomme", "Pomme", "Fruits et légumes", 65],
    ["banane", "Banane", "Fruits et légumes", 75], ["croissant", "Croissant", "Boulangerie", 110],
    ["tomate", "Tomate", "Fruits et légumes", 80], ["carotte", "Carotte", "Fruits et légumes", 45]
  ].map(([id, name, category, price]) => ({ id: "local:" + id, code: "", name, category, price, source: "local" }));
  function normalize(code) {
    const s = String(code ?? "").trim();
    // EAN-13 starting with 0 is equivalent to UPC-A.
    return /^0\d{12}$/.test(s) ? s.slice(1) : s;
  }
  function validCode(code) { return /^\d{4,14}$/.test(code); }
  function validProduct(p) {
    return p && typeof p.id === "string" && typeof p.code === "string" &&
      typeof p.name === "string" && p.name.trim() && p.name.length <= 150 &&
      categories.includes(p.category) && Number.isSafeInteger(p.price) &&
      p.price >= 0 && p.price <= 999999 &&
      (p.code === "" ? p.id.startsWith("local:") : validCode(p.code) && p.id === normalize(p.code)) &&
      ["local", "off", "opf"].includes(p.source);
  }
  function create(storage) {
    let products = new Map(defaults.map(p => [p.id, { ...p }]));
    let error = false;
    try {
      const data = JSON.parse(storage.getItem(key) || "null");
      if (data?.version === 1 && Array.isArray(data.products)) {
        for (const p of data.products) if (validProduct(p)) products.set(p.id, p);
      } else if (data !== null) error = true;
    } catch { error = true; }
    function save() {
      if (error) return false;
      try { storage.setItem(key, JSON.stringify({ version: 1, products: [...products.values()] })); return true; }
      catch { return false; }
    }
    function put(p) {
      if (!validProduct(p)) throw new Error("Article invalide");
      products.set(p.id, { ...p });
      return save();
    }
    function get(code) { return products.get(normalize(code)) || null; }
    function search(query = "") {
      const q = query.trim().toLocaleLowerCase("fr");
      return [...products.values()].filter(p => (p.name + " " + p.code + " " + p.category).toLocaleLowerCase("fr").includes(q));
    }
    return { get, search, put, save, defaults: defaults.map(p => p.id), get storageError() { return error; } };
  }
  function estimate(code, category) {
    const ranges = { "Épicerie": [120, 550], "Fruits et légumes": [50, 200], "Boulangerie": [90, 350],
      "Boissons": [80, 350], "Produits frais": [120, 450], "Hygiène": [180, 650], "Maison": [200, 800], "Autre": [100, 600] };
    const [min, max] = ranges[category] || ranges.Autre;
    let hash = 0; for (const ch of String(code)) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) >>> 0;
    return min + 5 * (hash % (1 + Math.floor((max - min) / 5)));
  }
  return { key, categories, normalize, validCode, validProduct, create, estimate };
})();
if (typeof module !== "undefined") module.exports = MagCatalog;
