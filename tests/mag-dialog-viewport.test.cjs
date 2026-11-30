"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const V=require("../games/mag/dialog-viewport.js");
test("standalone dialog uses space above Android keyboard",()=>{
  const rect=V.visibleRect({left:0,top:0,width:900,height:230});
  assert.deepEqual(V.placement(rect,214),{center:450,top:8,width:884,height:214,compact:true});
});
test("fullscreen iframe intersects top-level keyboard viewport",()=>{
  const rect=V.visibleRect({left:0,top:0,width:900,height:540},{left:0,top:0,width:920,height:250},{left:10,top:12});
  assert.deepEqual(rect,{left:0,top:0,width:900,height:238});
  assert.equal(V.placement(rect,222).height,222);
});
test("dialog follows visual viewport offset and returns to center when keyboard closes",()=>{
  const rect=V.visibleRect({left:0,top:0,width:900,height:540},{left:0,top:130,width:900,height:240},{left:0,top:0});
  assert.equal(V.placement(rect,224).top,138);
  const closed=V.placement({left:0,top:0,width:900,height:540},400);
  assert.equal(closed.top,70);
  assert.equal(closed.compact,false);
});
test("active input scrolls into view without moving the page",()=>{
  assert.equal(V.scrollDelta({top:290,bottom:325},{top:8,bottom:222}),111);
  assert.equal(V.scrollDelta({top:0,bottom:35},{top:8,bottom:222}),-16);
  assert.equal(V.scrollDelta({top:40,bottom:75},{top:8,bottom:222}),0);
});
