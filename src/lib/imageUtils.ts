const MAX_DATA_URL_LENGTH = 88000;

/**
 * Resizes and compresses an uploaded signature/stamp image client-side so it remains crisp
 * over the Authorized Signatory line while staying strictly under Firestore size caps.
 */
const ALLOWED_SIGNATURE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024;

export async function compressSignatureImage(
  file: File,
  removeWhiteBg = false
): Promise<{ dataUrl: string; fileName: string }> {
  if (!ALLOWED_SIGNATURE_TYPES.has(file.type)) {
    throw new Error('Please choose a PNG, JPG, or WebP image.');
  }
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    throw new Error('Image file is too large. Please choose a file under 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the image file.'));
    el.src = rawDataUrl;
  });

  const attempts = [
    { maxW: 480, maxH: 200, quality: 0.9 },
    { maxW: 400, maxH: 170, quality: 0.85 },
    { maxW: 320, maxH: 140, quality: 0.78 },
    { maxW: 260, maxH: 110, quality: 0.72 },
  ];

  for (const attempt of attempts) {
    const ratio = Math.min(attempt.maxW / img.width, attempt.maxH / img.height, 1);
    const w = Math.max(1, Math.round(img.width * ratio));
    const h = Math.max(1, Math.round(img.height * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable.');

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    if (removeWhiteBg) {
      const imageData = ctx.getImageData(0, 0, w, h);
      const px = imageData.data;
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luminance > 232) {
          px[i + 3] = 0;
        } else if (luminance > 205) {
          px[i + 3] = Math.round(((232 - luminance) / 27) * px[i + 3]);
        }
      }
      ctx.putImageData(imageData, 0, 0);
    }

    const webpUrl = canvas.toDataURL('image/webp', attempt.quality);
    if (webpUrl.startsWith('data:image/webp;base64,') && webpUrl.length <= MAX_DATA_URL_LENGTH) {
      return { dataUrl: webpUrl, fileName: file.name };
    }

    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.startsWith('data:image/png;base64,') && pngUrl.length <= MAX_DATA_URL_LENGTH) {
      return { dataUrl: pngUrl, fileName: file.name };
    }

    if (!removeWhiteBg) {
      const jpegUrl = canvas.toDataURL('image/jpeg', attempt.quality);
      if (jpegUrl.startsWith('data:image/jpeg;base64,') && jpegUrl.length <= MAX_DATA_URL_LENGTH) {
        return { dataUrl: jpegUrl, fileName: file.name };
      }
    }
  }

  throw new Error('Image is too complex to compress cleanly. Please upload a smaller cropped signature.');
}

/**
 * Compresses an uploaded visiting card portrait, shop photo, or logo client-side
 * with strict raster MIME allowlist and size cap so it stays well within Firestore limits.
 */
export async function compressCardPhotoImage(
  file: File,
  options: { maxW?: number; maxH?: number; transparentBg?: boolean } = {}
): Promise<{ dataUrl: string; fileName: string }> {
  if (!ALLOWED_SIGNATURE_TYPES.has(file.type)) {
    throw new Error('Please choose a PNG, JPG, or WebP image.');
  }
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    throw new Error('Image file is too large. Please choose a file under 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the image file.'));
    el.src = rawDataUrl;
  });

  const maxW0 = options.maxW ?? 640;
  const maxH0 = options.maxH ?? 640;
  const attempts = [
    { scale: 1, quality: 0.86 },
    { scale: 0.8, quality: 0.8 },
    { scale: 0.65, quality: 0.72 },
    { scale: 0.5, quality: 0.66 },
    { scale: 0.4, quality: 0.6 },
  ];

  for (const attempt of attempts) {
    const ratio = Math.min((maxW0 * attempt.scale) / img.width, (maxH0 * attempt.scale) / img.height, 1);
    const w = Math.max(1, Math.round(img.width * ratio));
    const h = Math.max(1, Math.round(img.height * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable.');

    if (options.transparentBg) {
      ctx.clearRect(0, 0, w, h);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);

    const webpUrl = canvas.toDataURL('image/webp', attempt.quality);
    if (webpUrl.startsWith('data:image/webp;base64,') && webpUrl.length <= MAX_DATA_URL_LENGTH) {
      return { dataUrl: webpUrl, fileName: file.name };
    }

    if (!options.transparentBg) {
      const jpegUrl = canvas.toDataURL('image/jpeg', attempt.quality);
      if (jpegUrl.startsWith('data:image/jpeg;base64,') && jpegUrl.length <= MAX_DATA_URL_LENGTH) {
        return { dataUrl: jpegUrl, fileName: file.name };
      }
    } else {
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.startsWith('data:image/png;base64,') && pngUrl.length <= MAX_DATA_URL_LENGTH) {
        return { dataUrl: pngUrl, fileName: file.name };
      }
    }
  }

  throw new Error('Photo is too large to store cleanly. Please crop or resize it smaller.');
}

