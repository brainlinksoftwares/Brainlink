/**
 * Prepares an uploaded stamp / signature image in the browser:
 * - scales it down to at most 900 px on the long side,
 * - if it has no transparency and sits on a plain black or white background,
 *   makes that background transparent (soft edges, so lines stay smooth).
 * Returns { base64, mime, previewUrl, removedBackground }.
 */
const MAX_SIDE = 900;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file isn't a readable image.")); };
    img.src = url;
  });
}

export async function prepareSignatoryImage(file) {
  if (!/^image\/(png|jpeg)$/.test(file.type)) throw new Error("Please choose a PNG or JPEG image.");
  if (file.size > 15 * 1024 * 1024) throw new Error("That image is too large (max 15 MB).");
  const img = await loadImage(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;

  // Already transparent somewhere? Leave it alone.
  let transparent = 0;
  for (let i = 3; i < px.length; i += 4 * 7) if (px[i] < 250) transparent++;
  let removedBackground = false;

  if (transparent < 10) {
    // Background colour = average of the four corners (5×5 px each).
    let r = 0, g = 0, b = 0, n = 0;
    for (const [cx, cy] of [[0, 0], [w - 5, 0], [0, h - 5], [w - 5, h - 5]]) {
      for (let y = Math.max(0, cy); y < Math.min(h, cy + 5); y++) {
        for (let x = Math.max(0, cx); x < Math.min(w, cx + 5); x++) {
          const k = (y * w + x) * 4;
          r += px[k]; g += px[k + 1]; b += px[k + 2]; n++;
        }
      }
    }
    r /= n; g /= n; b /= n;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 60 || lum > 200) {
      const near = 28;   // fully transparent below this colour distance
      const far = 90;    // fully opaque above this
      for (let k = 0; k < px.length; k += 4) {
        const d = Math.sqrt((px[k] - r) ** 2 + (px[k + 1] - g) ** 2 + (px[k + 2] - b) ** 2);
        if (d <= near) px[k + 3] = 0;
        else if (d < far) px[k + 3] = Math.round((px[k + 3] * (d - near)) / (far - near));
      }
      ctx.putImageData(data, 0, 0);
      removedBackground = true;
    }
  }

  const previewUrl = canvas.toDataURL("image/png");
  return { base64: previewUrl.split(",")[1], mime: "image/png", previewUrl, removedBackground };
}
