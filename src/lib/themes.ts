export type ThemeMode = 'light' | 'dark';

export type ThemePalette = 'emerald' | 'ocean' | 'royal' | 'sunset' | 'rose' | 'slate';

export interface ThemePaletteInfo {
  id: ThemePalette;
  name: string;
  description: string;
  swatch: string;
  swatchDark: string;
}

export const THEME_PALETTES: ThemePaletteInfo[] = [
  {
    id: 'emerald',
    name: 'Emerald',
    description: 'Clean financial green',
    swatch: '#10b981',
    swatchDark: '#34d399',
  },
  {
    id: 'ocean',
    name: 'Ocean',
    description: 'Crisp sky blue',
    swatch: '#0ea5e9',
    swatchDark: '#38bdf8',
  },
  {
    id: 'royal',
    name: 'Violet',
    description: 'Modern indigo accent',
    swatch: '#7c3aed',
    swatchDark: '#a78bfa',
  },
  {
    id: 'sunset',
    name: 'Amber',
    description: 'Warm sunset orange',
    swatch: '#ea580c',
    swatchDark: '#fb923c',
  },
  {
    id: 'rose',
    name: 'Rose',
    description: 'Bold coral crimson',
    swatch: '#e11d48',
    swatchDark: '#fb7185',
  },
  {
    id: 'slate',
    name: 'Minimal',
    description: 'Neutral monochrome',
    swatch: '#0f172a',
    swatchDark: '#f1f5f9',
  },
];

const MODE_STORAGE_KEY = 'fintrack_theme_mode';
const PALETTE_STORAGE_KEY = 'fintrack_theme_palette';

export function getStoredThemeMode(): ThemeMode {
  try {
    const val = localStorage.getItem(MODE_STORAGE_KEY);
    if (val === 'light' || val === 'dark') return val;
  } catch {
    // Ignore storage errors
  }
  return 'dark';
}

export function getStoredThemePalette(): ThemePalette {
  try {
    const val = localStorage.getItem(PALETTE_STORAGE_KEY) as ThemePalette | null;
    if (val && THEME_PALETTES.some((p) => p.id === val)) return val;
  } catch {
    // Ignore storage errors
  }
  return 'emerald';
}

export function applyThemeToDocument(mode: ThemeMode, palette: ThemePalette): void {
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.setAttribute('data-theme', palette);

  // Keep PWA mobile browser status bar synced with light/dark mode
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', mode === 'dark' ? '#030712' : '#f8fafc');
  }

  try {
    localStorage.setItem(MODE_STORAGE_KEY, mode);
    localStorage.setItem(PALETTE_STORAGE_KEY, palette);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Security helper: validates that an avatar URL is strictly a safe https URL
 * or a safe raster image data URI (never javascript:, data:text/html, or SVG).
 */
export function isSafeAvatarUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^https:\/\/[^\s<>"]+$/i.test(trimmed)) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 200_000;
  }
  return false;
}

/**
 * Client-side avatar sanitizer & resizer:
 * - Strictly accepts only JPEG/PNG/WebP (rejects SVG to prevent XSS)
 * - Center-crops to 256x256 and re-encodes to JPEG (strips EXIF metadata)
 */
export function processAvatarFile(
  file: File
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      reject(new Error('Please upload a JPG, PNG, or WebP image.'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Image must be 5 MB or smaller.'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Unable to process image in this browser.'));
          return;
        }

        // Center-crop square
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              reject(new Error('Failed to encode profile image.'));
              return;
            }
            resolve({ blob, dataUrl });
          },
          'image/jpeg',
          0.82
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Could not process image file.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Invalid image file.'));
    };
    img.src = objectUrl;
  });
}
