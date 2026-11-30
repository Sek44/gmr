"use strict";
// Dependency-free EAN/UPC scanline fallback for straight, centred barcodes.
const MagBarcode = (() => {
  const L = ["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
  const R = L.map(s => s.replace(/[01]/g, c => c === "0" ? "1" : "0"));
  const G = R.map(s => [...s].reverse().join(""));
  const parity = ["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"];
  function checksum(s) {
    if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(s)) return false;
    let sum = 0;
    for (let i = s.length - 1; i >= 0; i--) sum += Number(s[i]) * ((s.length - 1 - i) % 2 ? 3 : 1);
    return sum % 10 === 0;
  }
  // GS1 AI 01 is the product identifier; do not retain lot, serial or expiry.
  function medicineCode(raw) {
    const s = String(raw ?? "").trim().replace(/^\]d2/i, "").replace(/^\x1d+/, "");
    const direct = /^(3400\d{9})$/.exec(s);
    if (direct) return checksum(direct[1]) ? direct[1] : null;
    const match = /^(?:\(01\)|01)(0(3400\d{9}))/.exec(s);
    if (match && checksum(match[1])) return match[2];
    const gtin = /^(0(3400\d{9}))$/.exec(s);
    return gtin && checksum(gtin[1]) ? gtin[2] : null;
  }
  function decodeBits(bits) {
    if (![67,95].includes(bits.length) || !bits.startsWith("101") || !bits.endsWith("101")) return null;
    const n = bits.length === 95 ? 6 : 4;
    const mid = 3 + n * 7;
    if (bits.slice(mid, mid + 5) !== "01010") return null;
    let left = "", right = "", scheme = "";
    for (let i = 0; i < n; i++) {
      const a = bits.slice(3 + i * 7, 10 + i * 7);
      let digit = L.indexOf(a);
      if (digit >= 0) scheme += "L";
      else { digit = G.indexOf(a); scheme += "G"; }
      if (digit < 0) return null;
      left += digit;
      const b = R.indexOf(bits.slice(mid + 5 + i * 7, mid + 12 + i * 7));
      if (b < 0) return null;
      right += b;
    }
    const lead = n === 6 ? parity.indexOf(scheme) : (scheme === "LLLL" ? 0 : -1);
    if (lead < 0) return null;
    const code = (n === 6 ? String(lead) : "") + left + right;
    return checksum(code) ? code : null;
  }
  function decodeLine(values) {
    let lo = 255, hi = 0;
    for (const v of values) { lo = Math.min(lo,v); hi = Math.max(hi,v); }
    if (hi - lo < 55) return null;
    const threshold = (lo + hi) / 2;
    const runs = [];
    let start = 0, dark = values[0] < threshold;
    for (let i = 1; i <= values.length; i++) {
      const next = values[i] < threshold;
      if (i === values.length || next !== dark) {
        runs.push({ dark, start, end: i }); start = i; dark = next;
      }
    }
    for (let i = 1; i + 42 < runs.length; i++) {
      if (!runs[i].dark || runs[i-1].dark) continue;
      const guard = (runs[i+2].end - runs[i].start) / 3;
      if (guard < 1.2 || runs[i-1].end - runs[i-1].start < guard * 3) continue;
      for (const [modules, count] of [[95,59],[67,43]]) {
        const end = runs[i+count-1], quiet = runs[i+count];
        if (!end?.dark || !quiet || quiet.dark) continue;
        const width = (end.end - runs[i].start) / modules;
        if (Math.abs(width/guard-1) > 0.35 || quiet.end-quiet.start < width*3) continue;
        let bits = "";
        for (let j=0;j<modules;j++) bits += values[Math.floor(runs[i].start+(j+0.5)*width)] < threshold ? "1" : "0";
        const code = decodeBits(bits) || decodeBits([...bits].reverse().join(""));
        if (code) return code;
      }
    }
    return null;
  }
  function decodeImage(image) {
    const {width, height, data} = image;
    const candidates = new Map();
    if (!width || !height || !data) return null;
    // Scan along both axes. Bottles often have a barcode rotated 90 degrees.
    for (const vertical of [false, true]) {
      const length = vertical ? height : width;
      const cross = vertical ? width : height;
      if (length < 80) continue;
      const row = new Uint8Array(length);
      for (const ratio of [0.5,0.35,0.65,0.2,0.8,0.1,0.9]) {
        const fixed = Math.min(cross-1, Math.floor(cross*ratio));
        for (let j=0;j<length;j++) {
          const i = (vertical ? j*width+fixed : fixed*width+j)*4;
          row[j] = (data[i]*77+data[i+1]*150+data[i+2]*29)>>8;
        }
        const code = decodeLine(row);
        if (code) {
          const count = (candidates.get(code)||0)+1;
          if (count>=2) return code;
          candidates.set(code,count);
        }
      }
    }
    return null;
  }
  function gate(clearMs=750) {
    let last=null, seenAt=0;
    return { accept(code, now) {
      if (!code) { if (last && now-seenAt>=clearMs) last=null; return false; }
      if (code===last) { seenAt=now; return false; }
      last=code; seenAt=now; return true;
    }};
  }
  return { checksum, medicineCode, decodeBits, decodeLine, decodeImage, gate };
})();
if (typeof module !== "undefined") module.exports = MagBarcode;
