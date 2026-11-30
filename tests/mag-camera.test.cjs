"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../games/mag/scanner.js"), "utf8");
const Barcode = require("../games/mag/barcode.js");
function fixture({ permissionError, fallback = false, frame = true, matrixRaw, native = false } = {}) {
  const messages = [], requests = [], codes = [], timers = new Map();
  let stopped = 0, draws = 0, time = 0, id = 0;
  const previewArgs = [], scanArgs = [];
  const track = { muted: false, stop() { stopped++; }, addEventListener() {} };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const video = { readyState: frame ? 2 : 0, videoWidth: frame ? 1280 : 0, videoHeight: frame ? 720 : 0, clientWidth: 240, clientHeight: 100, currentTime: 0, play: async () => {}, pause() {}, srcObject: null };
  const preview = { hidden: true, getContext: () => ({ drawImage(...args) { draws++; previewArgs.push(args.slice(1)); }, clearRect() {} }) };
  const sandbox = {
    module: { exports: {} }, window: native ? { BarcodeDetector: class {
      static async getSupportedFormats() { return ["data_matrix"]; }
      async detect() { return [{format:"data_matrix",rawValue:matrixRaw}]; }
    } } : {}, performance: { now: () => time },
    document: { createElement: () => ({ getContext: () => ({ drawImage(...args) { scanArgs.push(args.slice(1)); }, getImageData() { return {}; } }) }) },
    navigator: { mediaDevices: { async getUserMedia(options) {
      requests.push(options);
      if (permissionError) throw { name: permissionError };
      if (fallback && requests.length === 1) throw { name: "OverconstrainedError" };
      return stream;
    } } },
    MagBarcode: { ...Barcode, decodeImage: () => null }, MagCatalog: {normalize: s=>s},
    ...(matrixRaw && !native ? {MagMatrix:{load:async()=>({decode:()=>matrixRaw})}} : {}),
    setTimeout(fn, ms) { timers.set(++id, {fn, at: time + ms}); return id; },
    clearTimeout(key) { timers.delete(key); },
  };
  vm.runInNewContext(source, sandbox);
  const scanner = sandbox.module.exports.create(video, { preview, allowed: () => true, onCode(code) { codes.push(code); }, onStatus(text, phase) { messages.push({text,phase}); } });
  return { scanner, messages, requests, codes, video, preview, previewArgs, scanArgs, get stopped() { return stopped; }, get draws() { return draws; },
    async advance(ms) { const target = time+ms; for (;;) { const next = [...timers.entries()].sort((a,b)=>a[1].at-b[1].at)[0]; if (!next || next[1].at>target) break; timers.delete(next[0]); time=next[1].at; next[1].fn(); await Promise.resolve(); } time=target; }
  };
}
test("camera uses automatic constraints on device failure and shows actual preview", async () => {
  const f = fixture({fallback:true});
  await f.scanner.start();
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests[1].video, true);
  assert.equal(f.preview.hidden, false);
  assert.equal(f.draws, 1);
  assert.equal(f.messages.at(-1).phase, "ready");
  f.scanner.stop();
  assert.equal(f.stopped, 1);
  assert.equal(f.preview.hidden, true);
});
test("camera permission denial is reported and not retried", async () => {
  const f = fixture({permissionError:"NotAllowedError"});
  await f.scanner.start();
  assert.equal(f.requests.length, 1);
  assert.equal(f.scanner.active, false);
  assert.equal(f.messages.at(-1).phase, "error");
  assert.match(f.messages.at(-1).text, /autorise/);
});
test("camera reports a stalled stream instead of leaving a black preview", async () => {
  const f = fixture();
  await f.scanner.start();
  await f.advance(7000);
  assert.equal(f.scanner.active, false);
  assert.equal(f.stopped, 1);
  assert.match(f.messages.at(-1).text, /aucune image/);
});
test("camera does not announce ready before the first frame", async () => {
  const f = fixture({frame:false});
  const pending = f.scanner.start();
  for(let i=0;i<12;i++) await Promise.resolve();
  assert.equal(f.messages.at(-1).phase, "starting");
  await f.advance(7000);
  await pending;
  assert.equal(f.messages.at(-1).phase, "error");
  assert.equal(f.stopped, 1);
});

test("preview and scan use the same visible crop after rotating the device", async () => {
  const f = fixture();
  await f.scanner.start();
  function near(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 0.001, actual + " vs " + expected);
  }
  const first = f.previewArgs.at(-1), scan = f.scanArgs.at(-1);
  near(first[2] / first[3], 240 / 100);
  near(scan[0], first[0] + first[2] * 0.05);
  near(scan[1], first[1] + first[3] * 0.175);
  near(scan[2], first[2] * 0.9);
  near(scan[3], first[3] * 0.65);
  f.video.videoWidth = 720;
  f.video.videoHeight = 1280;
  f.video.clientWidth = 180;
  f.video.clientHeight = 135;
  f.video.currentTime = 0.2;
  await f.advance(200);
  const next = f.previewArgs.at(-1), nextScan = f.scanArgs.at(-1);
  near(next[2] / next[3], 180 / 135);
  near(nextScan[0], next[0] + next[2] * 0.05);
  near(nextScan[1], next[1] + next[3] * 0.175);
  near(nextScan[2], next[2] * 0.9);
  near(nextScan[3], next[3] * 0.65);
  assert.ok(next[1] > 0);
  f.scanner.stop();
});

test("native and fallback medicine scans emit only CIP13 and suppress repeated reads", async () => {
  for (const native of [true,false]) {
    const f=fixture({native,matrixRaw:"]d201034009300001201728123110LOT\x1d21SERIAL"});
    await f.scanner.start();
    for(let i=0;i<12;i++)await Promise.resolve();
    f.video.currentTime=0.2;
    await f.advance(400);
    for(let i=0;i<12;i++)await Promise.resolve();
    assert.equal(f.codes.length,1);
    assert.equal(f.codes[0],"3400930000120");
    f.scanner.stop();
  }
});
