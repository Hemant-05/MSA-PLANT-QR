const hues = new Map();

export function plantPhotoHue(image) {
  const source = image.currentSrc;
  if (hues.has(source)) return hues.get(source);
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context || !image.naturalWidth || !image.naturalHeight) return;

  // Sample the centered crop visible on the plant card.
  const width = Math.min(image.naturalWidth, image.naturalHeight * 1.25);
  const height = Math.min(image.naturalHeight, image.naturalWidth / 1.25);
  context.drawImage(image, (image.naturalWidth - width) / 2, (image.naturalHeight - height) / 2, width, height, 0, 0, size, size);
  let pixels;
  try {
    pixels = context.getImageData(0, 0, size, size).data;
  } catch {
    return;
  }

  const buckets = new Float64Array(24);
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    const high = Math.max(r, g, b), low = Math.min(r, g, b);
    const chroma = high - low;
    if (pixels[i + 3] < 192 || chroma < 18 || high < 35 || low > 228) continue;
    const sector = high === r ? (g - b) / chroma : high === g ? 2 + (b - r) / chroma : 4 + (r - g) / chroma;
    const bucket = (sector * 4 + 24) % 24;
    const left = Math.floor(bucket);
    const x = (i / 4) % size, y = Math.floor(i / 4 / size);
    const distance = Math.hypot(x - 15.5, y - 15.5) / 22;
    // Central, saturated subjects count more than muted borders and foliage.
    const weight = (1 + 2 * (1 - distance) ** 2) * (chroma / 255) ** 1.5;
    buckets[left] += weight * (1 - (bucket - left));
    buckets[(left + 1) % 24] += weight * (bucket - left);
  }
  const peak = Math.max(...buckets);
  const hue = peak > 0.5 ? buckets.indexOf(peak) * 15 : null;
  if (hues.size >= 256) hues.delete(hues.keys().next().value);
  hues.set(source, hue);
  return hue;
}
