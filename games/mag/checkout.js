"use strict";
const MagCheckout = (() => {
  const MAX_PRICE = 999999;
  const money = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
  function format(cents) { return money.format(cents / 100); }
  function parse(value) {
    const m = /^(\d{1,6})(?:[,.](\d{0,2}))?$/.exec(String(value).trim());
    return m ? Number(m[1]) * 100 + Number((m[2] || "").padEnd(2, "0")) : null;
  }
  function validPrice(n) { return Number.isSafeInteger(n) && n >= 0 && n <= MAX_PRICE; }
  function create() { return { lines: [], cash: 0 }; }
  function restore(raw) {
    const state = create();
    if (!raw || !Array.isArray(raw.lines)) return state;
    state.lines = raw.lines.filter(l => l && typeof l.id === "string" &&
      typeof l.name === "string" && validPrice(l.price) &&
      Number.isInteger(l.qty) && l.qty > 0 && l.qty <= 999).slice(0, 500)
      .map(l => ({ id: l.id, name: l.name, price: l.price, qty: l.qty }));
    if (Number.isSafeInteger(raw.cash) && raw.cash >= 0 && raw.cash <= 99999999) state.cash = raw.cash;
    return state;
  }
  function add(state, product) {
    if (!product || typeof product.id !== "string" || !validPrice(product.price)) return false;
    const line = state.lines.find(l => l.id === product.id && l.price === product.price);
    if (line) { if (line.qty >= 999) return false; line.qty++; }
    else { if (state.lines.length >= 500) return false; state.lines.push({ id: product.id, name: product.name, price: product.price, qty: 1 }); }
    return true;
  }
  function change(state, index, delta) {
    const line = state.lines[index];
    if (!line || ![-1, 1].includes(delta)) return false;
    if (line.qty + delta > 999) return false;
    line.qty += delta;
    if (!line.qty) state.lines.splice(index, 1);
    return true;
  }
  function total(state) { return state.lines.reduce((n, l) => n + l.price * l.qty, 0); }
  function count(state) { return state.lines.reduce((n, l) => n + l.qty, 0); }
  function payment(state) {
    const due = total(state);
    return { due, change: Math.max(0, state.cash - due), missing: Math.max(0, due - state.cash),
      ready: state.lines.length > 0 && state.cash >= due };
  }
  function settle(state) {
    const p = payment(state);
    if (!p.ready) return null;
    const receipt = { total: p.due, cash: state.cash, change: p.change, count: count(state) };
    state.lines = []; state.cash = 0;
    return receipt;
  }
  function editCash(text, command) {
    if (command === "clear") return "";
    if (command === "erase") return text.slice(0, -1);
    if (command === ",") return text.includes(",") ? text : (text || "0") + ",";
    if (!/^\d$/.test(command)) return text;
    if (text.includes(",") && text.split(",")[1].length >= 2) return text;
    if (!text.includes(",") && text.length >= 6) return text;
    return text === "0" ? command : text + command;
  }
  return { MAX_PRICE, format, parse, validPrice, create, restore, add, change, total, count, payment, settle, editCash };
})();
if (typeof module !== "undefined") module.exports = MagCheckout;
