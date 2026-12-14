(() => {
  'use strict';

  const PDFJS_WORKER_SRC =
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';

  if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;
  }

  const A4_WIDTH_PT = 595.28;
  const A4_HEIGHT_PT = 841.89;

  function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `ax_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function clampNumber(value, min, max, fallback) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
  }

  function formatPageRange(start, end) {
    return start === end ? `Pág. ${start}` : `Págs. ${start} - ${end}`;
  }

  function hexToRgbTuple(hex) {
    const clean = String(hex || '#1C1C1E').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
      return [28 / 255, 28 / 255, 30 / 255];
    }
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return [r, g, b];
  }

  /**
   * Filtra caracteres fuera de WinAnsi (Windows-1252) para evitar errores al
   * incrustar texto con fuentes estándar en pdf-lib y garantizar paridad con la vista previa.
   */
  function sanitizeWinAnsiText(text, font) {
    const raw = String(text ?? '');
    if (!font) return raw;
    try {
      font.encodeText(raw);
      return raw;
    } catch {
      const replacements = {
        '№': 'N.',
        '•': '-',
        '✓': 'v',
      };
      let out = '';
      for (const ch of raw) {
        const mapped = replacements[ch] ?? ch;
        try {
          font.encodeText(mapped);
          out += mapped;
        } catch {
          // Omitir glifos no representables en WinAnsi
        }
      }
      return out;
    }
  }

  /**
   * Calcula la caja visible de la página en coordenadas PDF crudas (sin rotar),
   * intersectando MediaBox y CropBox igual que la especificación PDF y pdf.js.
   */
  function getEffectivePageBox(page) {
    const mb = page.getMediaBox();
    const cb = page.getCropBox();
    const x0 = Math.max(mb.x, cb.x);
    const y0 = Math.max(mb.y, cb.y);
    const x1 = Math.min(mb.x + mb.width, cb.x + cb.width);
    const y1 = Math.min(mb.y + mb.height, cb.y + cb.height);
    if (x1 > x0 && y1 > y0) {
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    }
    return mb;
  }

  function normalizeRotation(angle) {
    const n = Number(angle) || 0;
    return ((n % 360) + 360) % 360;
  }

  /**
   * Convierte un punto (u, v) en coordenadas visuales con origen en la esquina
   * inferior izquierda de la página ya rotada (+u derecha, +v arriba) al sistema
   * crudo de pdf-lib y devuelve el ángulo de rotación de objeto necesario.
   */
  function visualToPdfPoint(u, v, pageBox, rotationDeg) {
    const { x: x0, y: y0, width: W, height: H } = pageBox;
    const rot = normalizeRotation(rotationDeg);
    if (rot === 90) {
      return { x: x0 + W - v, y: y0 + u, rotateDeg: 90 };
    }
    if (rot === 180) {
      return { x: x0 + W - u, y: y0 + H - v, rotateDeg: 180 };
    }
    if (rot === 270) {
      return { x: x0 + v, y: y0 + H - u, rotateDeg: 270 };
    }
    return { x: x0 + u, y: y0 + v, rotateDeg: 0 };
  }

  async function openPdfJsDocument(pdfBytes) {
    const copy = pdfBytes.slice();
    const useDisableWorker = window.location.protocol === 'file:';
    try {
      return await window.pdfjsLib.getDocument({
        data: copy,
        disableWorker: useDisableWorker,
      }).promise;
    } catch (err) {
      if (!useDisableWorker) {
        return await window.pdfjsLib.getDocument({
          data: pdfBytes.slice(),
          disableWorker: true,
        }).promise;
      }
      throw err;
    }
  }

  function getJpegExifOrientation(bytes) {
    if (bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffe1) {
        if (offset + 8 > view.byteLength) break;
        const exifHeader = view.getUint32(offset + 2, false);
        if (exifHeader !== 0x45786966) break;
        const tiffStart = offset + 8;
        const littleEndian = view.getUint16(tiffStart, false) === 0x4949;
        const ifdOffset = view.getUint32(tiffStart + 4, littleEndian);
        const dirStart = tiffStart + ifdOffset;
        if (dirStart + 2 > view.byteLength) break;
        const entries = view.getUint16(dirStart, littleEndian);
        for (let i = 0; i < entries; i += 1) {
          const entryOffset = dirStart + 2 + i * 12;
          if (entryOffset + 12 > view.byteLength) break;
          if (view.getUint16(entryOffset, littleEndian) === 0x0112) {
            return view.getUint16(entryOffset + 8, littleEndian);
          }
        }
        break;
      } else if ((marker & 0xff00) !== 0xff00) {
        break;
      } else {
        const size = view.getUint16(offset, false);
        offset += size;
      }
    }
    return 1;
  }

  async function normalizeImageToCanvasBytes(file, mimeType) {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (mimeType === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();

    const outType = mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, outType, 0.92));
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      type: outType,
    };
  }

  async function convertImageFileToPdfBytes(file) {
    const rawBuffer = new Uint8Array(await file.arrayBuffer());
    const lowerName = file.name.toLowerCase();
    const isPng = file.type === 'image/png' || lowerName.endsWith('.png');
    const mimeType = isPng ? 'image/png' : 'image/jpeg';

    const doc = await window.PDFLib.PDFDocument.create();
    let embeddedImage = null;

    const needsExifFix = !isPng && getJpegExifOrientation(rawBuffer) !== 1;
    if (!needsExifFix) {
      try {
        embeddedImage = isPng ? await doc.embedPng(rawBuffer) : await doc.embedJpg(rawBuffer);
      } catch {
        embeddedImage = null;
      }
    }

    if (!embeddedImage) {
      const normalized = await normalizeImageToCanvasBytes(file, mimeType);
      embeddedImage =
        normalized.type === 'image/png'
          ? await doc.embedPng(normalized.bytes)
          : await doc.embedJpg(normalized.bytes);
    }

    const scale = Math.min(A4_WIDTH_PT / embeddedImage.width, A4_HEIGHT_PT / embeddedImage.height);
    const pageW = Math.max(72, Number((embeddedImage.width * scale).toFixed(2)));
    const pageH = Math.max(72, Number((embeddedImage.height * scale).toFixed(2)));

    const page = doc.addPage([pageW, pageH]);
    page.drawImage(embeddedImage, {
      x: 0,
      y: 0,
      width: pageW,
      height: pageH,
    });

    return await doc.save();
  }

  // Bus de eventos desacoplado para que los módulos de negocio emitan estados sin acoplarse al motor de animaciones
  window.__PdfEvents = {
    emit(name, detail = {}) {
      try {
        window.dispatchEvent(new CustomEvent(name, { detail }));
      } catch {
        // Entornos sin CustomEvent
      }
    },
    on(name, handler) {
      const listener = (ev) => handler(ev.detail || {}, ev);
      window.addEventListener(name, listener);
      return () => window.removeEventListener(name, listener);
    },
  };

  window.__PdfShared = {
    A4_WIDTH_PT,
    A4_HEIGHT_PT,
    generateId,
    clampNumber,
    formatPageRange,
    hexToRgbTuple,
    sanitizeWinAnsiText,
    getEffectivePageBox,
    normalizeRotation,
    visualToPdfPoint,
    openPdfJsDocument,
    getJpegExifOrientation,
    normalizeImageToCanvasBytes,
    convertImageFileToPdfBytes,
  };
})();
