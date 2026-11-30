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

test("MAG plays scanner beep before lookup and never on catalogue insertion", () => {
  const handler=js.match(/onCode: code => \{([\s\S]*?)\n    \},/)[1];
  const events=[];
  const onCode=new Function("writable","K","beep","flashScan","lookup","code",handler);
  onCode(()=>true,{validCode:()=>true},()=>events.push("beep"),()=>events.push("flash"),()=>events.push("lookup"),"12345678");
  assert.deepEqual(events,["beep","flash","lookup"]);
  onCode(()=>false,{validCode:()=>true},()=>events.push("beep"),()=>events.push("flash"),()=>events.push("lookup"),"12345678");
  onCode(()=>true,{validCode:()=>false},()=>events.push("beep"),()=>events.push("flash"),()=>events.push("lookup"),"invalid");
  assert.deepEqual(events,["beep","flash","lookup"]);
  const add=js.match(/function addProduct\(p\) \{([\s\S]*?)\n  \}/)[1];
  assert.doesNotMatch(add,/beep\(/);
});

test("MAG offers a user-initiated external lookup on unknown product registration", () => {
  assert.match(html,/id="product-web-search"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*hidden/);
  assert.match(js,/K\.searchProductUrl\(\$\("product-code"\)\.value\)/);
});

test("MAG product dialog fits the visible keyboard viewport without autofocus on a text field",()=>{
  assert.match(html,/interactive-widget=resizes-content/);
  assert.match(html,/id="dialog-title" tabindex="-1" autofocus/);
  assert.match(js,/MagDialogViewport\.attach/);
  assert.match(js,/showModal\(\);\s*productViewport\.fit\(\)/);
});

test("MAG catalogue manager uses the same product editor and preserves the checkout view",()=>{
  assert.match(html,/id="catalogue-manager"[^>]*hidden/);
  assert.match(html,/id="manager-rows"/);
  assert.match(js,/catalogue\.list\(/);
  assert.match(js,/\$\("dashboard"\)\.hidden=value/);
  assert.match(js,/\$\("manager-add"\)\.onclick=\(\)=>openProduct\(\{\}\)/);
  assert.match(js,/function canScan\(\).*?!managerOpen/);
});
