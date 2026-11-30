"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../games/mag/checkout.js");
const K = require("../games/mag/catalog.js");
const B = require("../games/mag/barcode.js");
const API = require("../games/mag/product-api.js");

test("MAG calculates and settles money in cents, only once", () => {
  const s=C.create(), p={id:"x",name:"Article",price:199};
  C.add(s,p); C.add(s,p); C.add(s,{...p,price:230});
  assert.equal(C.total(s),628);
  assert.equal(C.count(s),3);
  s.cash=500; assert.equal(C.payment(s).missing,128);
  assert.equal(C.settle(s),null);
  C.change(s,1,-1); s.cash=500;
  assert.deepEqual(C.settle(s),{total:398,cash:500,change:102,count:2});
  assert.equal(C.settle(s),null);
  assert.equal(C.parse("12,05"),1205);
  assert.equal(C.parse("0.1"),10);
  assert.equal(C.parse("1,234"),null);
  assert.equal(C.editCash("1,23","4"),"1,23");
});

test("MAG catalogue restores articles and normalizes UPC without losing other leading zeroes", () => {
  const map=new Map(),storage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)};
  const cat=K.create(storage);
  assert.equal(K.normalize("0012345678901"),"012345678901");
  assert.equal(K.normalize("00123456"),"00123456");
  const p={id:"012345678901",code:"012345678901",name:"Test",category:"Autre",price:123,source:"local"};
  assert.equal(cat.put(p),true);
  assert.deepEqual(K.create(storage).get("0012345678901"),p);
  assert.equal(K.estimate("12345678","Boissons"),K.estimate("12345678","Boissons"));
});

test("MAG scanner fallback decodes EAN-13, EAN-8, UPC-A and reversed scanlines", () => {
  const L=["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
  const R=L.map(s=>s.replace(/[01]/g,c=>c==="0"?"1":"0"));
  const G=R.map(s=>[...s].reverse().join(""));
  const parity=["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"];
  function encode(code) {
    const ean13=code.length===13, n=ean13?6:4, left=code.slice(ean13?1:0,ean13?7:4);
    const scheme=ean13?parity[Number(code[0])]:"LLLL";
    return "101"+[...left].map((d,i)=>(scheme[i]==="G"?G:L)[Number(d)]).join("")+"01010"+
      [...code.slice(-n)].map(d=>R[Number(d)]).join("")+"101";
  }
  for(const code of ["4006381333931","96385074","0036000291452"]) {
    assert.equal(B.checksum(code),true);
    const bits=encode(code);
    assert.equal(B.decodeBits(bits),code);
    const line=Uint8Array.from([...("00000000"+bits+"00000000")].flatMap(x=>Array(3).fill(x==="1"?30:220)));
    assert.equal(B.decodeLine(line),code);
    assert.equal(B.decodeLine(line.slice().reverse()),code);
  }
  assert.equal(B.checksum("4006381333932"),false);
  assert.equal(B.decodeLine(new Uint8Array(400)),null);
});

test("MAG scanner requires removal before repeated scan", () => {
  const gate=B.gate();
  assert.equal(gate.accept("a",0),true);
  assert.equal(gate.accept("a",1000),false);
  assert.equal(gate.accept(null,1300),false);
  assert.equal(gate.accept("a",1500),false);
  assert.equal(gate.accept(null,2300),false);
  assert.equal(gate.accept("a",2400),true);
  assert.equal(gate.accept("b",2500),true);
});
