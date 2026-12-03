"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../games/mag/checkout.js");
const K = require("../games/mag/catalog.js");
const B = require("../games/mag/barcode.js");
const API = require("../games/mag/product-api.js");

function memoryStorage() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: index => [...values.keys()][index] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test("MAG produces an inclusive VAT receipt and settles a nonempty cart only once", () => {
  const s = C.create(), p = {id:"x",name:"Article",price:199};
  assert.equal(C.settle(s), null);
  C.add(s,p); C.add(s,p); C.add(s,{...p,price:230});
  assert.equal(C.total(s),628);
  assert.equal(C.count(s),3);
  assert.deepEqual(C.vatBreakdown(628),{ht:523,vat:105,total:628});
  C.change(s,1,-1);
  const draft = C.ticket(s);
  assert.deepEqual(draft,{ht:332,vat:66,total:398,count:2,lines:[{id:"x",name:"Article",price:199,qty:2}]});
  const date = new Date("2026-11-30T12:00:00Z");
  assert.deepEqual(C.settle(s,date),{...draft,date:date.toISOString()});
  assert.equal(C.total(s),0);
  assert.equal(C.settle(s),null);
  assert.equal(C.parse("12,05"),1205);
  assert.equal(C.parse("0.1"),10);
  assert.equal(C.parse("1,234"),null);
  assert.deepEqual(C.vatBreakdown(1200),{ht:1000,vat:200,total:1200});
  assert.deepEqual(C.vatBreakdown(0),{ht:0,vat:0,total:0});
  for(let n=0;n<100;n++) {const tax=C.vatBreakdown(n);assert.equal(tax.ht+tax.vat,n);}
});

test("MAG restores legacy baskets without cash and snapshots receipt lines", () => {
  const state=C.restore({cash:500,lines:[{id:"x",name:"Article",price:120,qty:2}]});
  assert.equal("cash" in state,false);
  const draft=C.ticket(state);
  C.change(state,0,1);
  assert.equal(draft.lines[0].qty,2);
  assert.equal(C.ticket(state).count,3);
});

test("MAG catalogue restores articles and normalizes UPC without losing other leading zeroes", () => {
  const storage = memoryStorage();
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

test("MAG pharmacy defaults replace only untouched legacy grocery shortcuts", () => {
  const legacy = [
    {id:"local:pain",code:"",name:"Baguette",category:"Boulangerie",price:120,source:"local"},
    {id:"local:pomme",code:"",name:"Pomme",category:"Fruits et légumes",price:99,source:"local"},
    {id:"012345678901",code:"012345678901",name:"Article enregistré",category:"Épicerie",price:123,source:"local"}
  ];
  const storage = {getItem:()=>JSON.stringify({version:1,products:legacy}),setItem(){}};
  const cat=K.create(storage);
  assert.equal(cat.get("local:pain"),null);
  assert.equal(cat.get("local:pomme").price,99);
  assert.equal(cat.get("012345678901").name,"Article enregistré");
  assert.equal(cat.get("local:pansements").category,"Premiers soins");
  assert.ok(cat.search("dentifrice").length>0);
  assert.equal(API.category({product_name_fr:"Dentifrice"}),"Dentaire");
  assert.equal(API.category({product_name_fr:"Pansements adhésifs"}),"Premiers soins");
});

test("MAG extracts only a valid French CIP13 from a medicine DataMatrix", () => {
  const cip="3400930000120", gtin="0"+cip;
  assert.equal(B.checksum(cip),true);
  assert.equal(B.medicineCode("]d2"+"01"+gtin+"1728123110LOT123\x1d21SERIAL"),cip);
  assert.equal(B.medicineCode("(01)"+gtin+"(17)281231(10)LOT123"),cip);
  assert.equal(B.medicineCode("\x1d01"+gtin+"21SERIAL"),cip);
  assert.equal(B.medicineCode(cip),cip);
  assert.equal(B.medicineCode("01"+gtin.slice(0,-1)+"1"),null);
  assert.equal(B.medicineCode("21SERIAL01"+gtin),null);
  assert.equal(K.isMedicineCode(cip),true);
});
test("MAG matches the exact BDPM presentation and retains fictional price", () => {
  const code="3400930000120";
  {
    const payload=[{elementPharmaceutique:"Médicament de test",presentation:[{cip13:1,libelle:"Autre boîte"},{cip13:Number(code),libelle:"Boîte test",prix:999}]}];
    const p=API.medicineFromResponse(payload,code,"2026-11-30",K);
    assert.equal(p.code,code);
    assert.equal(p.name,"Médicament de test — Boîte test");
    assert.equal(p.price,K.estimate(code,"Médicaments"));
    assert.equal(p.source,"bdpm");
    assert.equal(K.validProduct(p),true);
    assert.equal(API.medicineFromResponse(payload,"3400930000121","",K),null);
  }
});

test("MAG looks up beauty products first and preserves them in the local catalogue", async () => {
  const calls = [];
  const code = "4006381333931";
  const api = API.create(async url => {
    calls.push(url);
    return {ok:true,status:200,json:async()=>({status:1,product:{product_name_fr:"Crème hydratante",brands:"Marque test",quantity:"50 ml"}})};
  },()=>1000,K);
  const result = await api.lookup(code);
  assert.equal(result.kind,"found");
  assert.equal(result.product.name,"Marque test Crème hydratante 50 ml");
  assert.equal(result.product.category,"Soins du corps");
  assert.equal(result.product.source,"obf");
  assert.equal(result.product.price,K.estimate(code,"Soins du corps"));
  assert.equal(calls.length,1);
  assert.equal(new URL(calls[0]).hostname,"world.openbeautyfacts.org");
  assert.equal(new URL(calls[0]).pathname,"/api/v2/product/"+code+".json");
  const storage = memoryStorage();
  assert.equal(K.create(storage).put(result.product),true);
  assert.deepEqual(K.create(storage).get(code),result.product);
  assert.deepEqual(await api.lookup(code),result);
  assert.equal(calls.length,1);
});

test("MAG falls through beauty and food misses/errors to general products", async () => {
  const calls=[];
  const api=API.create(async url=>{
    const host=new URL(url).hostname;
    calls.push(host);
    if(host==="world.openbeautyfacts.org")return {status:503,ok:false};
    if(host==="world.openfoodfacts.org")return {status:404,ok:false};
    return {status:200,ok:true,json:async()=>({status:1,product:{product_name:"Thermomètre"}})};
  },()=>1000,K);
  const result=await api.lookup("4006381333931");
  assert.equal(result.kind,"found");
  assert.equal(result.product.source,"opf");
  assert.equal(result.product.category,"Accessoires");
  assert.deepEqual(calls,["world.openbeautyfacts.org","world.openfoodfacts.org","world.openproductsfacts.org"]);
});

test("MAG caches complete misses but retries incomplete searches", async () => {
  let calls=0,broken=true;
  const api=API.create(async url=>{
    calls++;
    if(broken && new URL(url).hostname==="world.openbeautyfacts.org")throw new Error("offline");
    return {status:404,ok:false};
  },()=>1000,K);
  const code="4006381333931";
  assert.equal((await api.lookup(code)).kind,"unavailable");
  assert.equal(calls,3);
  broken=false;
  assert.equal((await api.lookup(code)).kind,"missing");
  assert.equal(calls,6);
  assert.equal((await api.lookup(code)).kind,"missing");
  assert.equal(calls,6);
});

test("MAG sends CIP13 only to medicine API and categorizes beauty without food defaults", async () => {
  const code="3400930000120", calls=[];
  const api=API.create(async url=>{
    calls.push(url);
    return {ok:true,status:200,json:async()=>[{elementPharmaceutique:"Test",presentation:[{cip13:Number(code),libelle:"Boîte test"}]}]};
  },()=>1000,K);
  assert.equal((await api.lookup(code)).product.source,"bdpm");
  assert.equal(calls.length,1);
  assert.equal(new URL(calls[0]).hostname,"medicaments-api.giygas.dev");
  assert.equal(new URL(calls[0]).searchParams.get("cip"),code);
  assert.equal(API.category({product_name_fr:"Produit test"},"obf"),"Soins du corps");
  assert.equal(API.category({product_name_fr:"Shampooing"},"obf"),"Hygiène");
  assert.equal(API.category({product_name_fr:"Dentifrice"},"obf"),"Dentaire");
});

test("MAG recognizes the verified Dexyane EAN and ACL without a network request", () => {
  const cat=K.create({getItem:()=>null,setItem(){}});
  const p=cat.get("3282770053029");
  assert.ok(p.name.includes("Ducray Dexyane"));
  assert.ok(p.name.includes("400 ml"));
  assert.equal(cat.get("3401528546631").id,p.id);
  assert.ok(cat.get("3282770113556").name.includes("100 ml"));
  assert.equal(cat.search("3401528546631")[0].id,p.id);
  assert.equal(B.checksum(p.code),true);
});

test("MAG preserves user-edited reference product price", () => {
  const storage = memoryStorage();
  const cat=K.create(storage);
  const p=cat.get("3282770053029");
  cat.put({...p,price:999});
  assert.equal(K.create(storage).get("3401528546631").price,999);
});

test("MAG detects a vertically oriented EAN-13 in an image", () => {
  const code="3282770053029", L=["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
  const R=L.map(s=>s.replace(/[01]/g,c=>c==="0"?"1":"0")), G=R.map(s=>[...s].reverse().join(""));
  const parity="LLGGGL";
  const bits="0000000000"+"101"+[...code.slice(1,7)].map((d,i)=>(parity[i]==="G"?G:L)[Number(d)]).join("")+"01010"+[...code.slice(7)].map(d=>R[Number(d)]).join("")+"101"+"0000000000";
  const row=Uint8Array.from([...bits].flatMap(c=>Array(3).fill(c==="1"?30:230)));
  const width=80,height=row.length,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*4;data[i]=data[i+1]=data[i+2]=row[y];data[i+3]=255;}
  assert.equal(B.decodeImage({width,height,data}),code);
});

test("MAG universal lookup uses returned product type instead of assuming beauty", async () => {
  let calls=0;
  const api=API.create(async url=>{
    calls++;
    assert.equal(new URL(url).searchParams.get("product_type"),"all");
    return {ok:true,status:200,json:async()=>({status:1,product:{product_type:"food",product_name_fr:"Jus de pomme"}})};
  },()=>1000,K);
  const result=await api.lookup("4006381333931");
  assert.equal(result.product.source,"off");
  assert.equal(result.product.category,"Boissons");
  assert.equal(calls,1);
});

test("MAG identifies both verified Avène Tolérance sizes offline", () => {
  const cat=K.create({getItem:()=>null,setItem(){}});
  for (const [code,size] of [["3282770142280","200 ml"],["3282770142273","400 ml"]]) {
    const product=cat.get(code);
    assert.equal(B.checksum(code),true);
    assert.ok(product.name.includes("Avène Tolérance"));
    assert.ok(product.name.includes(size));
    assert.equal(product.category,"Soins du corps");
    assert.equal(K.validProduct(product),true);
  }
  assert.equal(K.searchProductUrl("3282770142280"),"https://www.google.com/search?q=3282770142280%20parapharmacie");
  assert.equal(K.searchProductUrl("https://example.com"),null);
  assert.equal(K.searchProductUrl(""),null);
});

test("MAG identifies SVR Sun Secure after-sun offline by current and former code", () => {
  const cat=K.create({getItem:()=>null,setItem(){}});
  const product=cat.get("3662361002580");
  assert.equal(B.checksum(product.code),true);
  assert.equal(B.checksum("3401360167834"),true);
  assert.equal(product.name,"SVR Sun Secure – Lait après-soleil 200 ml");
  assert.equal(product.category,"Soins du corps");
  assert.equal(product.price,1390);
  assert.equal(K.validProduct(product),true);
  assert.equal(cat.get("3401360167834").id,product.id);
  assert.equal(cat.search("3401360167834")[0].id,product.id);
});

test("MAG catalogue manager lists and filters defaults, registered products and edited presets",()=>{
  const storage = memoryStorage();
  const cat=K.create(storage);
  assert.equal(cat.list({origin:"registered"}).length,0);
  const preset=cat.get("3282770142280");
  assert.ok(cat.list({origin:"preset"}).some(p=>p.id===preset.id));
  cat.put({...preset,price:1500});
  cat.put({id:"12345678",code:"12345678",name:"Crème test",category:"Soins du corps",price:600,source:"obf"});
  const restored=K.create(storage);
  assert.equal(restored.list({origin:"registered"}).length,2);
  assert.equal(restored.list({query:"12345678",category:"Soins du corps",origin:"registered"})[0].name,"Crème test");
  assert.equal(restored.list({origin:"registered",category:"Dentaire"}).length,0);
  assert.equal(restored.get(preset.id).price,1500);
});

test("MAG deletion persists for registered and predefined products, without changing cart snapshots",()=>{
  const storage = memoryStorage();
  const cat=K.create(storage);
  const preset=cat.get("3282770053029");
  const custom={id:"12345678",code:"12345678",name:"Test",category:"Autre",price:250,source:"local"};
  cat.put(custom);
  const basket=C.create();C.add(basket,preset);C.add(basket,custom);
  assert.equal(cat.remove(preset.id),true);
  assert.equal(cat.remove(custom.id),true);
  assert.equal(cat.get(preset.id),null);
  const restored=K.create(storage);
  assert.equal(restored.get(preset.id),null);
  assert.equal(restored.get("3401528546631"),null);
  assert.equal(restored.get(custom.id),null);
  assert.equal(restored.search("Dexyane").some(p=>p.id===preset.id),false);
  assert.equal(C.total(basket),preset.price+custom.price);
  assert.equal(restored.put({...preset,price:200}),true);
  assert.equal(K.create(storage).get(preset.id).price,200);
  assert.equal(K.create(storage).get("3401528546631").price,200);
});
test("MAG deletion rolls back when local storage cannot save",()=>{
  const cat=K.create({getItem:()=>null,setItem(){throw Error("Storage full");}});
  const p=cat.get("local:pain")||cat.get("local:pansements");
  assert.equal(cat.remove(p.id),false);
  assert.deepEqual(cat.get(p.id),p);
  assert.equal(cat.remove("not-present"),false);
});

test("MAG tabs cannot erase other products' changes with stale catalogues", () => {
  const storage = memoryStorage();
  const a = K.create(storage);
  const b = K.create(storage);
  const removed = a.get("3282770053029");
  const edited = { ...b.get("3282770142280"), price: 2500 };
  const first = { id: "local:first", code: "", name: "Premier", category: "Autre", price: 100, source: "local" };
  const second = { ...first, id: "local:second", name: "Deuxième" };

  assert.equal(a.remove(removed.id), true);
  assert.equal(a.put(first), true);
  assert.equal(b.put(edited), true); // B has not processed A's storage events.
  assert.equal(b.put(second), true);

  const reopened = K.create(storage);
  assert.equal(reopened.get(removed.id), null);
  assert.equal(reopened.get("3401528546631"), null);
  assert.deepEqual(reopened.get(first.id), first);
  assert.deepEqual(reopened.get(second.id), second);
  assert.deepEqual(reopened.get(edited.id), edited);

  b.refresh();
  assert.equal(b.get(removed.id), null);
  assert.deepEqual(b.get(first.id), first);
  a.refresh();
  assert.deepEqual(a.get(second.id), second);
  assert.deepEqual(a.get(edited.id), edited);
});

test("MAG per-product changes retain legacy prices, custom products and deletions", () => {
  const storage = memoryStorage();
  const initial = K.create(storage);
  const removed = initial.get("3282770053029");
  const priceEdited = { ...initial.get("3282770142280"), price: 345 };
  const custom = { id: "local:existing", code: "", name: "Ancien produit", category: "Autre", price: 123, source: "local" };
  const snapshot = JSON.stringify({ version: 1, products: [priceEdited, custom], removedPresets: [removed.id] });
  storage.setItem(K.key, snapshot);

  const a = K.create(storage);
  assert.equal(a.get(removed.id), null);
  assert.deepEqual(a.get(priceEdited.id), priceEdited);
  assert.deepEqual(a.get(custom.id), custom);
  assert.equal(a.remove(custom.id), true);
  assert.equal(a.put(removed), true);

  const reopened = K.create(storage);
  assert.deepEqual(reopened.get(removed.id), removed);
  assert.deepEqual(reopened.get(priceEdited.id), priceEdited);
  assert.equal(reopened.get(custom.id), null);
  assert.equal(storage.getItem(K.key), snapshot);
});
