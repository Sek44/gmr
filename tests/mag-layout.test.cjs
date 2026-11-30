"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "../games/mag/index.html"), "utf8");
const js = fs.readFileSync(path.join(__dirname, "../games/mag/game.js"), "utf8");
test("MAG displays scanner, cart and receipt in order without cash entry or change", () => {
  const sections=[...html.matchAll(/<section class="mag-panel (mag-[a-z]+)"/g)].map(m=>m[1]);
  assert.deepEqual(sections,["mag-products","mag-ticket","mag-payment"]);
  assert.doesNotMatch(html,/id="(?:cash|keypad|balance|balance-box|exact)"|data-note=/);
  assert.match(html,/TVA \(20 %\)/);
  assert.match(html,/id="receipt-ht"/);
  assert.match(html,/id="receipt-total"/);
  assert.doesNotMatch(js,/C\.payment\(|cashText|receipt\.change/);
  const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
  for(const match of js.matchAll(/\$\("([^"]+)"\)/g))assert.ok(ids.has(match[1]),"Missing DOM id "+match[1]);
});
