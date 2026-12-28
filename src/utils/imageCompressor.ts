/**
 * Compresses an image data URL (Base64) to an optimized passport/badge resolution
 * to prevent localStorage QuotaExceededError and ensure fast loading.
 */
export async function compressImageBase64(
  base64Str: string,
  maxWidth = 220,
  maxHeight = 280,
  quality = 0.72
): Promise<string> {
  // If not a data URL or very short, return as is
  if (!base64Str || !base64Str.startsWith('data:image/')) {
    return base64Str;
  }

  // If already compact (< 18KB), return as is
  if (base64Str.length < 18000) {
    return base64Str;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let width = img.width;
      let height = img.height;

      // Calculate aspect ratio preserving dimensions
      if (width > height) {
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
      } else {
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(base64Str);
        return;
      }

      // Fill white background to avoid black artifacts on transparent PNGs
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Smooth resizing
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      // Export as JPEG (step down quality slightly if still large so 176+ photos stay compact)
      try {
        let compressed = canvas.toDataURL('image/jpeg', quality);
        if (compressed.length > 35000 && quality > 0.56) {
          const smaller = canvas.toDataURL('image/jpeg', 0.56);
          if (smaller.length < compressed.length) compressed = smaller;
        }
        resolve(compressed.length < base64Str.length ? compressed : base64Str);
      } catch {
        resolve(base64Str);
      }
    };

    img.onerror = () => {
      resolve(base64Str);
    };

    img.src = base64Str;
  });
}

/**
 * Compresses an image data URL so its string length reliably fits within Firestore's
 * document field limit (default <= 150,000 chars, safely under the 180,000 rule cap).
 */
export async function compressPhotoForCloud(
  base64Str: string,
  maxWidth = 560,
  maxHeight = 560,
  initialQuality = 0.74,
  maxChars = 150000
): Promise<string> {
  if (!base64Str || !base64Str.startsWith('data:image/')) {
    return base64Str;
  }
  if (base64Str.length <= maxChars && base64Str.length < 40000) {
    return base64Str;
  }

  let result = await compressImageBase64(base64Str, maxWidth, maxHeight, initialQuality);
  if (result.length <= maxChars) return result;

  const tiers: Array<[number, number, number]> = [
    [Math.round(maxWidth * 0.8), Math.round(maxHeight * 0.8), 0.62],
    [Math.round(maxWidth * 0.65), Math.round(maxHeight * 0.65), 0.54],
    [360, 360, 0.48],
    [280, 280, 0.44],
  ];

  for (const [w, h, q] of tiers) {
    result = await new Promise<string>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > w) {
            height = Math.round((height * w) / width);
            width = w;
          }
        } else if (height > h) {
          width = Math.round((width * h) / height);
          height = h;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        try {
          resolve(canvas.toDataURL('image/jpeg', q));
        } catch {
          resolve(result);
        }
      };
      img.onerror = () => resolve(result);
      img.src = base64Str;
    });
    if (result.length <= maxChars) return result;
  }

  return result;
}

