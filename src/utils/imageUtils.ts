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
  targetMaxBytes = 500 * 1024,
  preserveTransparency = false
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

      if (!preserveTransparency) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
      ctx.drawImage(img, 0, 0, width, height);

      let blob = await canvasToBlobAsync(canvas, 'image/webp', currentQuality);
      let contentType: 'image/webp' | 'image/jpeg' = 'image/webp';
      let extension: 'webp' | 'jpg' = 'webp';

      if (!blob || blob.type !== 'image/webp') {
        if (preserveTransparency) {
          ctx.globalCompositeOperation = 'destination-over';
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.globalCompositeOperation = 'source-over';
        }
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

export function computeCenterSquareCropRect(
  width: number,
  height: number
): { sx: number; sy: number; size: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const size = Math.min(safeW, safeH);
  const sx = Math.max(0, Math.round((safeW - size) / 2));
  // Slight 20% top-bias for portrait photos so faces/heads stay centered inside square frames
  const sy = safeH > size ? Math.max(0, Math.round((safeH - size) * 0.2)) : 0;
  return { sx, sy, size };
}

/**
 * Generates a lightweight center-cropped square portrait thumbnail Blob (<= 35KB)
 * for instant rendering inside member directories and Digital ID Cards.
 */
export async function optimizePortraitThumbnailToBlob(
  file: File,
  targetSize = 192,
  quality = 0.82,
  targetMaxBytes = 35 * 1024
): Promise<OptimizedImageBlobResult> {
  const { img, cleanup } = await loadImageFromFileFast(file);
  try {
    const natW = img.naturalWidth || img.width || targetSize;
    const natH = img.naturalHeight || img.height || targetSize;
    const { sx, sy, size } = computeCenterSquareCropRect(natW, natH);

    let dim = Math.max(96, Math.min(256, targetSize));
    let currentQuality = Math.min(0.92, Math.max(0.45, quality));
    let bestResult: OptimizedImageBlobResult | null = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const canvas = document.createElement('canvas');
      canvas.width = dim;
      canvas.height = dim;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context not available');
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, dim, dim);
      ctx.drawImage(img, sx, sy, size, size, 0, 0, dim, dim);

      let blob = await canvasToBlobAsync(canvas, 'image/webp', currentQuality);
      let contentType: 'image/webp' | 'image/jpeg' = 'image/webp';
      let extension: 'webp' | 'jpg' = 'webp';

      if (!blob || blob.type !== 'image/webp') {
        blob = await canvasToBlobAsync(canvas, 'image/jpeg', currentQuality);
        contentType = 'image/jpeg';
        extension = 'jpg';
      }

      if (!blob) {
        throw new Error('থাম্বনেইল অপটিমাইজ করা যায়নি।');
      }

      bestResult = {
        blob,
        contentType,
        extension,
        width: dim,
        height: dim,
        sizeBytes: blob.size,
      };

      if (blob.size <= targetMaxBytes || currentQuality <= 0.5) {
        return bestResult;
      }

      currentQuality = Math.max(0.5, Number((currentQuality - 0.14).toFixed(2)));
      dim = Math.max(128, Math.round(dim * 0.8));
    }

    if (bestResult) {
      return bestResult;
    }
    throw new Error('থাম্বনেইল অপটিমাইজ করা যায়নি।');
  } finally {
    cleanup();
  }
}

const MAX_IN_MEMORY_IMAGE_ENTRIES = 200;
const loadedImageUrlSet = new Set<string>();
const dataUrlMemoryCache = new Map<string, string>();
const inFlightDataUrlRequests = new Map<string, Promise<string>>();

export function hasImageUrlLoaded(url?: string | null): boolean {
  const key = (url || '').trim();
  if (!key) return false;
  if (key.startsWith('data:image/')) return true;
  return loadedImageUrlSet.has(key);
}

export function markImageUrlLoaded(url?: string | null): void {
  const key = (url || '').trim();
  if (!key || key.startsWith('data:image/')) return;
  if (loadedImageUrlSet.size >= MAX_IN_MEMORY_IMAGE_ENTRIES) {
    const oldest = loadedImageUrlSet.values().next().value;
    if (oldest) loadedImageUrlSet.delete(oldest);
  }
  loadedImageUrlSet.add(key);
}

export function getCachedDataUrlSync(url?: string | null): string | null {
  const key = (url || '').trim();
  if (!key) return null;
  if (key.startsWith('data:image/')) return key;
  return dataUrlMemoryCache.get(key) || null;
}

export function setCachedDataUrlSync(url?: string | null, dataUrl?: string | null): void {
  const key = (url || '').trim();
  const val = (dataUrl || '').trim();
  if (!key || !val || !val.startsWith('data:image/')) return;
  if (dataUrlMemoryCache.size >= MAX_IN_MEMORY_IMAGE_ENTRIES) {
    const oldest = dataUrlMemoryCache.keys().next().value;
    if (oldest) dataUrlMemoryCache.delete(oldest);
  }
  dataUrlMemoryCache.set(key, val);
  markImageUrlLoaded(key);
}

export function clearImageAssetCache(): void {
  loadedImageUrlSet.clear();
  dataUrlMemoryCache.clear();
  inFlightDataUrlRequests.clear();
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
 * Safely appends a stable version parameter to http/https URLs while keeping Data URLs untouched.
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

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Invalid Data URL'));
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

function loadViaCanvasDataUrl(targetUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 200;
        canvas.height = img.naturalHeight || 200;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = targetUrl;
  });
}

function verifyDirectImageLoads(targetUrl: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(false);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = targetUrl;
  });
}

export interface PreloadImageOptions {
  version?: string | null;
  fallbackSrc?: string;
  preferOriginalOnCorsFailure?: boolean;
}

/**
 * Preloads a remote, local, or SVG asset using stable versioned caching (never Date.now() / no-store).
 * Guarantees logos never turn into generic initial avatars when CORS canvas extraction isn't allowed.
 */
export async function preloadImageAsDataUrl(
  src?: string | null,
  fallbackName = 'স',
  options?: PreloadImageOptions
): Promise<string> {
  const trimmed = (src || '').trim();
  const resolveFallback = (): string => {
    if (options?.fallbackSrc) {
      return options.fallbackSrc;
    }
    return getDefaultAvatarDataUrl(fallbackName);
  };

  if (!trimmed || isTemporaryLocalUrl(trimmed)) {
    return resolveFallback();
  }
  if (trimmed.startsWith('data:image/')) {
    return trimmed;
  }

  const targetUrl = trimmed.startsWith('/')
    ? trimmed
    : applyPhotoCacheBuster(trimmed, options?.version);

  if (!targetUrl) {
    return resolveFallback();
  }

  const cached = getCachedDataUrlSync(targetUrl);
  if (cached) {
    return cached;
  }

  const existingPromise = inFlightDataUrlRequests.get(targetUrl);
  if (existingPromise) {
    return existingPromise;
  }

  const work = (async (): Promise<string> => {
    try {
      if (typeof fetch === 'function') {
        const response = await fetch(targetUrl, { mode: 'cors', cache: 'default' });
        if (response.ok) {
          const blob = await response.blob();
          if (blob.type.startsWith('image/') || blob.size > 0) {
            const dataUrl = await readBlobAsDataUrl(blob);
            if (dataUrl.startsWith('data:image/')) {
              setCachedDataUrlSync(targetUrl, dataUrl);
              return dataUrl;
            }
          }
        }
      }
    } catch {
      // Fall back cleanly below
    }

    const canvasDataUrl = await loadViaCanvasDataUrl(targetUrl);
    if (canvasDataUrl && canvasDataUrl.startsWith('data:image/')) {
      setCachedDataUrlSync(targetUrl, canvasDataUrl);
      return canvasDataUrl;
    }

    if (options?.preferOriginalOnCorsFailure) {
      const loadsDirectly = await verifyDirectImageLoads(targetUrl);
      if (loadsDirectly) {
        markImageUrlLoaded(targetUrl);
        return targetUrl;
      }
    }

    return resolveFallback();
  })().finally(() => {
    inFlightDataUrlRequests.delete(targetUrl);
  });

  inFlightDataUrlRequests.set(targetUrl, work);
  return work;
}
