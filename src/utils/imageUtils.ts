/**
 * Image processing and compression utilities for SAUDAS.
 * Converts uploaded images and camera snapshots to lightweight, high-resolution
 * Base64 Data URLs (typically 25-45KB) that effortlessly fit within browser
 * localStorage quotas and persist reliably across all devices.
 */

export async function compressImageToBase64(
  fileOrUrl: File | string,
  maxDimension = 360,
  quality = 0.85
): Promise<string> {
  return new Promise((resolve, reject) => {
    // If it's a string
    if (typeof fileOrUrl === 'string') {
      const trimmed = fileOrUrl.trim();
      if (!trimmed) {
        resolve('');
        return;
      }

      // If it's already a small data URL (under 60KB), return as is
      if (trimmed.startsWith('data:image/') && trimmed.length < 80000) {
        resolve(trimmed);
        return;
      }

      const img = new Image();
      if (trimmed.startsWith('http')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        try {
          const compressed = resizeAndExportCanvas(img, maxDimension, quality);
          resolve(compressed);
        } catch {
          // If tainted by CORS, return original URL
          resolve(trimmed);
        }
      };
      img.onerror = () => {
        // Return original if canvas load fails
        resolve(trimmed);
      };
      img.src = trimmed;
      return;
    }

    // If it's a File object from input[type="file"]
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result;
      if (typeof result !== 'string') {
        reject(new Error('FileReader did not return a string'));
        return;
      }

      const img = new Image();
      img.onload = () => {
        try {
          const compressed = resizeAndExportCanvas(img, maxDimension, quality);
          resolve(compressed);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = (err) => reject(err);
      img.src = result;
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(fileOrUrl);
  });
}

function resizeAndExportCanvas(img: HTMLImageElement, maxDimension: number, quality: number): string {
  let { width, height } = img;
  if (!width || !height) {
    width = maxDimension;
    height = maxDimension;
  }

  if (width > height) {
    if (width > maxDimension) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    }
  } else {
    if (height > maxDimension) {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context not available');
  }

  // Clean background to prevent transparent JPEG/WebP dark artifact
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.drawImage(img, 0, 0, width, height);

  try {
    const webpUrl = canvas.toDataURL('image/webp', quality);
    if (webpUrl.startsWith('data:image/webp')) {
      return webpUrl;
    }
  } catch {
    // Fallback to JPEG below
  }

  return canvas.toDataURL('image/jpeg', quality);
}

export interface OptimizedImageBlobResult {
  blob: Blob;
  contentType: 'image/webp' | 'image/jpeg';
  extension: 'webp' | 'jpg';
  width: number;
  height: number;
  sizeBytes: number;
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

function loadImageFromFileFast(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const canUseObjectUrl =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';

    if (canUseObjectUrl) {
      const objectUrl = URL.createObjectURL(file);
      const cleanup = () => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // Ignore revoke failure
        }
      };
      img.onload = () => resolve({ img, cleanup });
      img.onerror = () => {
        cleanup();
        reject(new Error('ছবিটি ডিকোড করা যায়নি।'));
      };
      img.src = objectUrl;
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result;
      if (typeof result !== 'string') {
        reject(new Error('ছবিটি পড়া যায়নি।'));
        return;
      }
      img.onload = () => resolve({ img, cleanup: () => {} });
      img.onerror = () => reject(new Error('ছবিটি ডিকোড করা যায়নি।'));
      img.src = result;
    };
    reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });
}

/**
 * Resizes and compresses a user-selected image File directly into a binary Blob (`canvas.toBlob`)
 * preferring `image/webp` with automatic `image/jpeg` fallback—zero Base64 string encoding.
 */
export async function optimizeImageToBlob(
  file: File,
  maxDimension = 640,
  quality = 0.84,
  targetMaxBytes = 500 * 1024
): Promise<OptimizedImageBlobResult> {
  const { img, cleanup } = await loadImageFromFileFast(file);
  try {
    const natW = img.naturalWidth || img.width || maxDimension;
    const natH = img.naturalHeight || img.height || maxDimension;

    let currentMaxDim = Math.max(120, maxDimension);
    let currentQuality = Math.min(0.95, Math.max(0.4, quality));
    let bestResult: OptimizedImageBlobResult | null = null;

    for (let attempt = 0; attempt < 4; attempt += 1) {
      let width = natW;
      let height = natH;
      if (width > height) {
        if (width > currentMaxDim) {
          height = Math.max(1, Math.round((height * currentMaxDim) / width));
          width = currentMaxDim;
        }
      } else if (height > currentMaxDim) {
        width = Math.max(1, Math.round((width * currentMaxDim) / height));
        height = currentMaxDim;
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context not available');
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      let blob = await canvasToBlobAsync(canvas, 'image/webp', currentQuality);
      let contentType: 'image/webp' | 'image/jpeg' = 'image/webp';
      let extension: 'webp' | 'jpg' = 'webp';

      if (!blob || blob.type !== 'image/webp') {
        blob = await canvasToBlobAsync(canvas, 'image/jpeg', currentQuality);
        contentType = 'image/jpeg';
        extension = 'jpg';
      }

      if (!blob) {
        throw new Error('ছবি অপটিমাইজ করা যায়নি।');
      }

      bestResult = {
        blob,
        contentType,
        extension,
        width,
        height,
        sizeBytes: blob.size,
      };

      if (blob.size <= targetMaxBytes || currentQuality <= 0.45) {
        return bestResult;
      }

      currentQuality = Math.max(0.45, Number((currentQuality - 0.14).toFixed(2)));
      if (attempt >= 1) {
        currentMaxDim = Math.max(320, Math.round(currentMaxDim * 0.8));
      }
    }

    if (bestResult) {
      return bestResult;
    }
    throw new Error('ছবি অপটিমাইজ করা যায়নি।');
  } finally {
    cleanup();
  }
}

/**
 * Generates an embedded, zero-network SVG avatar Data URL with member initials
 * and professional gradient styling to guarantee 100% visible avatars on all devices,
 * during canvas image downloads, and offline.
 */
export function getDefaultAvatarDataUrl(name: string, isFemale = false): string {
  const initial = (name || 'স').trim().charAt(0) || 'স';
  const color1 = isFemale ? '#9d174d' : '#065f46';
  const color2 = isFemale ? '#701a75' : '#022c22';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${color1}"/>
        <stop offset="100%" stop-color="${color2}"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" rx="36" fill="url(#g)"/>
    <circle cx="100" cy="100" r="82" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="4"/>
    <text x="100" y="112" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="80" font-weight="900" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${initial}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Rejects temporary browser-local URLs (blob: / file:) that cannot survive reloads or cross-device access.
 */
export function isTemporaryLocalUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  return trimmed.startsWith('blob:') || trimmed.startsWith('file:');
}

/**
 * Safely appends cache-busting parameter to http/https URLs while keeping Data URLs untouched.
 */
export function applyPhotoCacheBuster(photoUrl?: string | null, version?: string | null): string {
  const trimmed = (photoUrl || '').trim();
  if (!trimmed || isTemporaryLocalUrl(trimmed)) return '';
  if (trimmed.startsWith('data:') || !version) return trimmed;
  if (!/^https?:\/\//i.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    parsed.searchParams.set('v', version);
    return parsed.toString();
  } catch {
    const sep = trimmed.includes('?') ? '&' : '?';
    return `${trimmed}${sep}v=${encodeURIComponent(version)}`;
  }
}

/**
 * Preloads a remote, local, or SVG asset as a clean inline Data URL for PDF & Print safety.
 */
export async function preloadImageAsDataUrl(src?: string | null, fallbackName = 'স'): Promise<string> {
  const trimmed = (src || '').trim();
  if (!trimmed || isTemporaryLocalUrl(trimmed)) {
    return getDefaultAvatarDataUrl(fallbackName);
  }
  if (trimmed.startsWith('data:image/')) {
    return trimmed;
  }

  try {
    const fetchUrl = trimmed.startsWith('/') ? trimmed : applyPhotoCacheBuster(trimmed, String(Date.now()));
    const response = await fetch(fetchUrl, { mode: 'cors', cache: 'no-store' });
    if (response.ok) {
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () =>
          typeof reader.result === 'string'
            ? resolve(reader.result)
            : reject(new Error('Invalid Data URL'));
        reader.onerror = () => reject(new Error('FileReader error'));
        reader.readAsDataURL(blob);
      });
      return base64;
    }
  } catch {
    // Fallback to canvas image loading below
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 200;
        canvas.height = img.naturalHeight || 200;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(getDefaultAvatarDataUrl(fallbackName));
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(getDefaultAvatarDataUrl(fallbackName));
      }
    };
    img.onerror = () => resolve(getDefaultAvatarDataUrl(fallbackName));
    img.src = trimmed;
  });
}
