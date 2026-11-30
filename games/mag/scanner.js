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
  function create(video, { onCode, onStatus, allowed, preview }) {
    let generation = 0, stream = null, scanTimer = null, previewTimer = null;
    let active = false, starting = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const previewCtx = preview?.getContext("2d");
    const gate = MagBarcode.gate();
    const formats = ["ean_13", "ean_8", "upc_a", "upc_e"];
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
        let lastTime = -1, lastFrame = performance.now();
        function drawPreview() {
          if (!current(token) || !active) { if (token === generation) stop(); return; }
          const now = performance.now();
          if (hasFrame() && video.currentTime !== lastTime && !track.muted) {
            lastTime = video.currentTime; lastFrame = now;
            if (previewCtx) {
              try {
                const w = Math.min(480, video.videoWidth);
                const h = Math.max(1, Math.round(w * video.videoHeight / video.videoWidth));
                if (preview.width !== w || preview.height !== h) { preview.width = w; preview.height = h; }
                previewCtx.drawImage(video, 0, 0, w, h);
                preview.hidden = false;
              } catch { preview.hidden = true; }
            }
          }
          if (now - lastFrame > 6500) { fail(Object.assign(new Error("No frames"), { name: "FrameTimeout" })); return; }
          previewTimer = setTimeout(drawPreview, 100);
        }
        drawPreview();
        let detector = null;
        try {
          if ("BarcodeDetector" in window) {
            const supported = await deadline(window.BarcodeDetector.getSupportedFormats(), 1500, "DetectorTimeout");
            const chosen = formats.filter(f => supported.includes(f));
            if (chosen.length) detector = new window.BarcodeDetector({ formats: chosen });
          }
        } catch { /* Local scanline decoder remains available. */ }
        if (!current(token) || !active) return;
        onStatus(detector ? "Présente le code-barres" : "Aligne le code horizontalement dans le cadre", "ready");
        async function scan() {
          if (!current(token) || !active) return;
          let code = null;
          try {
            if (hasFrame() && ctx) {
              const w = video.videoWidth, h = video.videoHeight;
              const sw = Math.floor(w * 0.9), sh = Math.floor(h * 0.65);
              canvas.width = Math.min(1000, sw);
              canvas.height = Math.max(1, Math.round(sh * canvas.width / sw));
              ctx.drawImage(video, (w-sw)/2, (h-sh)/2, sw, sh, 0, 0, canvas.width, canvas.height);
              if (detector) {
                try {
                  const results = await deadline(detector.detect(canvas), 1200, "DetectorTimeout");
                  code = results[0]?.rawValue || null;
                } catch { detector = null; }
              }
              if (!code) code = MagBarcode.decodeImage(ctx.getImageData(0, 0, canvas.width, canvas.height));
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
  return { create, errorMessage, canRetry };
})();
if (typeof module !== "undefined") module.exports = MagScanner;
