"use strict";
// Optional pinned ZXing decoder. The camera images stay in this browser.
const MagMatrix = (() => {
  const remote = "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js";
  let pending;
  function loadScript(url) {
    return new Promise(resolve => {
      const script = document.createElement("script");
      const timeout = setTimeout(() => { script.remove(); resolve(false); }, 8000);
      script.src = url;
      script.async = true;
      script.crossOrigin = "anonymous";
      script.referrerPolicy = "no-referrer";
      script.onload = () => { clearTimeout(timeout); resolve(Boolean(window.ZXing?.DataMatrixReader)); };
      script.onerror = () => { clearTimeout(timeout); script.remove(); resolve(false); };
      document.head.append(script);
    });
  }
  function create(zxing) {
    const reader = new zxing.DataMatrixReader();
    return {
      decode(image) {
        try {
          const gray = new Uint8ClampedArray(image.width * image.height);
          for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
            gray[i] = (image.data[p] * 77 + image.data[p+1] * 150 + image.data[p+2] * 29) >> 8;
          }
          const source = new zxing.RGBLuminanceSource(gray, image.width, image.height);
          const bitmap = new zxing.BinaryBitmap(new zxing.HybridBinarizer(source));
          return reader.decode(bitmap).getText();
        } catch { return null; }
      },
    };
  }
  async function load() {
    if (!pending) pending = (async () => {
      if (!window.ZXing?.DataMatrixReader && !await loadScript(remote)) return null;
      try { return create(window.ZXing); } catch { return null; }
    })();
    const result = await pending;
    if (!result) pending = null;
    return result;
  }
  return { load, create };
})();
if (typeof module !== "undefined") module.exports = MagMatrix;
