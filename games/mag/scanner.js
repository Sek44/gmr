"use strict";
const MagScanner = (() => {
  function errorMessage(error) {
    switch (error?.name) {
      case "NotAllowedError":
      case "PermissionDeniedError":
      case "SecurityError":
        return "Caméra bloquée : autorise la caméra dans Chrome et Android.";
      case "NotFoundError":
      case "DevicesNotFoundError":
        return "Aucune caméra trouvée.";
      case "NotReadableError":
      case "TrackStartError":
      case "AbortError":
        return "Caméra occupée ou inaccessible. Ferme les autres applications caméra.";
      case "OverconstrainedError":
        return "Réglages vidéo incompatibles avec cette caméra.";
      case "FrameTimeout":
        return "Caméra ouverte, mais aucune image reçue. Réessaie.";
      case "PlayTimeout":
        return "Lecture vidéo bloquée. Réessaie.";
      default:
        return "Erreur caméra (" + (error?.name || "inconnue") + "). Réessaie.";
    }
  }
  function canRetry(error) {
    return ["OverconstrainedError", "NotFoundError", "NotReadableError", "AbortError", "TrackStartError"].includes(error?.name);
  }
  // Match CSS object-fit: cover, then select the same central 90% x 65%
  // region as the visible targeting frame. Coordinates are source pixels.
  function geometry(w, h, viewWidth, viewHeight) {
    if (!(w > 0 && h > 0)) return null;
    const aspect = viewWidth > 0 && viewHeight > 0 ? viewWidth / viewHeight : w / h;
    const width = Math.min(w, h * aspect);
    const height = Math.min(h, w / aspect);
    const x = (w - width) / 2, y = (h - height) / 2;
    return {
      visible: { x, y, width, height },
      scan: { x: x + width * 0.05, y: y + height * 0.175, width: width * 0.9, height: height * 0.65 },
    };
  }
  function create(video, { onCode, onStatus, allowed, preview }) {
    let generation = 0, stream = null, scanTimer = null, previewTimer = null;
    let active = false, starting = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const previewCtx = preview?.getContext("2d");
    const gate = MagBarcode.gate();
    const formats = ["ean_13", "ean_8", "upc_a", "upc_e", "data_matrix"];
    function stop() {
      generation++; active = false; starting = false;
      clearTimeout(scanTimer); clearTimeout(previewTimer);
      if (stream) stream.getTracks().forEach(t => t.stop());
      stream = null;
      video.pause();
      video.srcObject = null;
      if (preview) { preview.hidden = true; previewCtx?.clearRect(0, 0, preview.width, preview.height); }
    }
    function fail(error) {
      stop();
      onStatus(errorMessage(error), "error");
    }
    function current(token) { return token === generation && allowed(); }
    function deadline(promise, ms, name) {
      let timer;
      return Promise.race([promise, new Promise((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error(name), { name })), ms);
      })]).finally(() => clearTimeout(timer));
    }
    function hasFrame() { return video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0; }
    function frameGeometry() {
      return geometry(video.videoWidth, video.videoHeight, video.clientWidth, video.clientHeight);
    }
    function waitForFrame(token) {
      const start = performance.now();
      return new Promise((resolve, reject) => {
        function poll() {
          if (!current(token)) { resolve(false); return; }
          if (hasFrame()) { resolve(true); return; }
          if (performance.now() - start >= 6500) {
            reject(Object.assign(new Error("No frame"), { name: "FrameTimeout" }));
            return;
          }
          setTimeout(poll, 80);
        }
        poll();
      });
    }
    async function start() {
      if (active || starting || !allowed()) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        onStatus("Caméra indisponible : ouvre le jeu en HTTPS dans Chrome.", "error");
        return;
      }
      const token = ++generation;
      starting = true;
      onStatus("Autorise la caméra si Chrome le demande…", "starting");
      try {
        let s;
        try {
          s = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          });
        } catch (error) {
          if (!current(token)) return;
          if (!canRetry(error)) throw error;
          onStatus("Nouvel essai avec les réglages vidéo automatiques…", "starting");
          s = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        }
        if (!current(token)) {
          s.getTracks().forEach(t => t.stop());
          if (token === generation) stop();
          return;
        }
        stream = s;
        const track = stream.getVideoTracks()[0];
        if (!track) throw Object.assign(new Error("No track"), { name: "NotFoundError" });
        track.addEventListener("ended", () => {
          if (token === generation) fail(Object.assign(new Error("Ended"), { name: "NotReadableError" }));
        });
        video.muted = true; video.defaultMuted = true; video.playsInline = true; video.autoplay = true;
        video.srcObject = s;
        onStatus("Caméra ouverte : attente de l’image…", "starting");
        await deadline(Promise.resolve(video.play()), 6500, "PlayTimeout");
        if (!current(token)) { if (token === generation) stop(); return; }
        if (!await waitForFrame(token)) { if (token === generation) stop(); return; }
        if (!current(token)) { if (token === generation) stop(); return; }
        starting = false; active = true;
        onStatus("Présente le code-barres", "ready");
        // Some mobile fullscreen video layers fail to composite. Render the
        // same live frame into a small canvas, independently of detection.
        let lastTime = -1, lastView = "", lastFrame = performance.now();
        function drawPreview() {
          if (!current(token) || !active) { if (token === generation) stop(); return; }
          const now = performance.now();
          const viewKey = [video.clientWidth, video.clientHeight, video.videoWidth, video.videoHeight].join(":");
          if (hasFrame() && !track.muted && (video.currentTime !== lastTime || viewKey !== lastView)) {
            if (video.currentTime !== lastTime) lastFrame = now;
            lastTime = video.currentTime; lastView = viewKey;
            if (previewCtx) {
              try {
                const region = frameGeometry().visible;
                const scale = Math.min(1, 480 / Math.max(region.width, region.height));
                const w = Math.max(1, Math.round(region.width * scale));
                const h = Math.max(1, Math.round(region.height * scale));
                if (preview.width !== w || preview.height !== h) { preview.width = w; preview.height = h; }
                previewCtx.drawImage(video, region.x, region.y, region.width, region.height, 0, 0, w, h);
                preview.hidden = false;
              } catch { preview.hidden = true; }
            }
          }
          if (now - lastFrame > 6500) { fail(Object.assign(new Error("No frames"), { name: "FrameTimeout" })); return; }
          previewTimer = setTimeout(drawPreview, 100);
        }
        drawPreview();
        let detector = null, nativeMatrix = false;
        try {
          if ("BarcodeDetector" in window) {
            const supported = await deadline(window.BarcodeDetector.getSupportedFormats(), 1500, "DetectorTimeout");
            const chosen = formats.filter(f => supported.includes(f));
            if (chosen.length) detector = new window.BarcodeDetector({ formats: chosen });
            nativeMatrix = chosen.includes("data_matrix");
          }
        } catch { /* Local scanline decoder remains available. */ }
        if (!current(token) || !active) return;
        let matrixReader = null, matrixLoading = false;
        function ensureMatrix() {
          if (matrixReader || matrixLoading || nativeMatrix || typeof MagMatrix === "undefined") return;
          matrixLoading = true;
          MagMatrix.load().then(reader => {
            if (!current(token) || !active) return;
            matrixReader = reader;
            onStatus(reader ? "Code-barres ou DataMatrix" : "DataMatrix indisponible : saisis le CIP13.", "ready");
          });
        }
        ensureMatrix();
        onStatus(nativeMatrix ? "Code-barres ou DataMatrix" : "Présente le code dans le cadre", "ready");
        async function scan() {
          if (!current(token) || !active) return;
          let code = null;
          try {
            if (hasFrame() && ctx) {
              const region = frameGeometry().scan;
              const scale = Math.min(1, 1000 / Math.max(region.width, region.height));
              const width = Math.max(1, Math.round(region.width * scale));
              const height = Math.max(1, Math.round(region.height * scale));
              if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width; canvas.height = height;
              }
              ctx.drawImage(video, region.x, region.y, region.width, region.height, 0, 0, width, height);
              if (detector) {
                try {
                  const results = await deadline(detector.detect(canvas), 1200, "DetectorTimeout");
                  for (const result of results) {
                    const value = result.rawValue;
                    const candidate = MagBarcode.medicineCode(value) ||
                      (result.format !== "data_matrix" && /^\d{4,14}$/.test(value || "") ? value : null);
                    if (candidate) { code = candidate; break; }
                  }
                } catch { detector = null; nativeMatrix = false; ensureMatrix(); }
              }
              if (!code) {
                const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
                code = MagBarcode.decodeImage(image);
                if (!code && matrixReader) code = MagBarcode.medicineCode(matrixReader.decode(image));
              }
            }
            if (!current(token) || !active) return;
            const normalized = code ? MagCatalog.normalize(code) : null;
            if (gate.accept(normalized, performance.now()) && normalized) onCode(normalized);
          } catch { /* A transient frame error must not stop the scanner. */ }
          if (current(token) && active) scanTimer = setTimeout(scan, 160);
        }
        scan();
      } catch (error) {
        if (token !== generation) return;
        fail(error);
      }
    }
    return { start, stop, get active() { return active || starting; } };
  }
  return { create, errorMessage, canRetry, geometry };
})();
if (typeof module !== "undefined") module.exports = MagScanner;
