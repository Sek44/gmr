"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../games/mag/scanner.js"), "utf8");
function fixture({ permissionError, fallback = false, frame = true } = {}) {
  const messages = [], requests = [], timers = new Map();
  let stopped = 0, draws = 0, time = 0, id = 0;
  const track = { muted: false, stop() { stopped++; }, addEventListener() {} };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const video = { readyState: frame ? 2 : 0, videoWidth: frame ? 1280 : 0, videoHeight: frame ? 720 : 0, currentTime: 0, play: async () => {}, pause() {}, srcObject: null };
  const preview = { hidden: true, getContext: () => ({ drawImage() { draws++; }, clearRect() {} }) };
  const sandbox = {
    module: { exports: {} }, window: {}, performance: { now: () => time },
    document: { createElement: () => ({ getContext: () => null }) },
    navigator: { mediaDevices: { async getUserMedia(options) {
      requests.push(options);
      if (permissionError) throw { name: permissionError };
      if (fallback && requests.length === 1) throw { name: "OverconstrainedError" };
      return stream;
    } } },
    MagBarcode: { gate: () => ({ accept: () => false }) }, MagCatalog: {},
    setTimeout(fn, ms) { timers.set(++id, {fn, at: time + ms}); return id; },
    clearTimeout(key) { timers.delete(key); },
  };
  vm.runInNewContext(source, sandbox);
  const scanner = sandbox.module.exports.create(video, { preview, allowed: () => true, onCode() {}, onStatus(text, phase) { messages.push({text,phase}); } });
  return { scanner, messages, requests, video, preview, get stopped() { return stopped; }, get draws() { return draws; },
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
