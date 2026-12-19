import { CategoryColors, CustomThemeConfig, ThemePresetId } from '../types';
import { sanitizeImageDataUrl } from '../utils/security';

export const DEFAULT_CATEGORY_COLORS: CategoryColors = {
  deadline: '#D94E28', // Urgent / Wake-up / Deadlines (Red-Vermilion)
  focus: '#2563EB',    // Study / Deep Work (Cobalt Blue)
  routine: '#2C7A56',  // Gym / Habits (Emerald Green)
  personal: '#D97706', // Personal / Errands (Warm Amber)
};

export const CATEGORY_COLOR_PALETTES: Array<{ name: string; colors: CategoryColors }> = [
  {
    name: 'Classic Color-Block',
    colors: { deadline: '#D94E28', focus: '#2563EB', routine: '#2C7A56', personal: '#D97706' },
  },
  {
    name: 'Soft Pastel',
    colors: { deadline: '#E6678A', focus: '#6C8CEB', routine: '#4FA882', personal: '#E5A24B' },
  },
  {
    name: 'Monochrome Ink',
    colors: { deadline: '#D94E28', focus: '#4A4742', routine: '#6E6A62', personal: '#8C877E' },
  },
];

export interface ThemePreset {
  id: ThemePresetId;
  name: string;
  tagline: string;
  isDark: boolean;
  config: CustomThemeConfig;
  lightConfig: CustomThemeConfig;
  darkConfig: CustomThemeConfig;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'warm-paper',
    name: 'Warm Vintage',
    tagline: 'Editorial Swiss paper & vermilion',
    isDark: false,
    config: {
      canvas: '#F6F5F0',
      surface: '#FFFFFF',
      accent: '#D94E28',
      text: '#181715',
      radius: 'balanced',
      fontStyle: 'editorial',
      effect: 'none',
    },
    lightConfig: {
      canvas: '#F6F5F0',
      surface: '#FFFFFF',
      accent: '#D94E28',
      text: '#181715',
      radius: 'balanced',
      fontStyle: 'editorial',
      effect: 'none',
    },
    darkConfig: {
      canvas: '#141311',
      surface: '#1F1D19',
      accent: '#EA6944',
      text: '#F2EFE9',
      radius: 'balanced',
      fontStyle: 'editorial',
      effect: 'none',
    },
  },
  {
    id: 'sakura-hearts',
    name: 'Sakura Hearts',
    tagline: 'Blush rose & floating hearts',
    isDark: false,
    config: {
      canvas: '#FCEEF3',
      surface: '#FFFFFF',
      accent: '#E64980',
      text: '#361926',
      radius: 'soft',
      fontStyle: 'clean',
      effect: 'hearts',
    },
    lightConfig: {
      canvas: '#FCEEF3',
      surface: '#FFFFFF',
      accent: '#E64980',
      text: '#361926',
      radius: 'soft',
      fontStyle: 'clean',
      effect: 'hearts',
    },
    darkConfig: {
      canvas: '#1C1017',
      surface: '#291822',
      accent: '#F472B6',
      text: '#FCEEF5',
      radius: 'soft',
      fontStyle: 'clean',
      effect: 'hearts',
    },
  },
  {
    id: 'winter-snow',
    name: 'Winter Snow',
    tagline: 'Frosty ice sky & falling snowflakes',
    isDark: false,
    config: {
      canvas: '#EDF3FA',
      surface: '#FFFFFF',
      accent: '#2B7DE9',
      text: '#132238',
      radius: 'balanced',
      fontStyle: 'clean',
      effect: 'snowflakes',
    },
    lightConfig: {
      canvas: '#EDF3FA',
      surface: '#FFFFFF',
      accent: '#2B7DE9',
      text: '#132238',
      radius: 'balanced',
      fontStyle: 'clean',
      effect: 'snowflakes',
    },
    darkConfig: {
      canvas: '#0E1624',
      surface: '#162236',
      accent: '#5CA2FA',
      text: '#EAF2FD',
      radius: 'balanced',
      fontStyle: 'clean',
      effect: 'snowflakes',
    },
  },
  {
    id: 'starry-night',
    name: 'Starry Midnight',
    tagline: 'Velvet night & twinkling stars',
    isDark: true,
    config: {
      canvas: '#10131D',
      surface: '#191E2D',
      accent: '#E89B3C',
      text: '#F2EFE9',
      radius: 'balanced',
      fontStyle: 'editorial',
      effect: 'stars',
    },
    lightConfig: {
      canvas: '#EFF2FA',
      surface: '#FFFFFF',
      accent: '#D97706',
      text: '#181C2E',
      radius: 'balanced',
      fontStyle: 'editorial',
      effect: 'stars',
    },
    darkConfig: {
      canvas: '#10131D',
      surface: '#191E2D',
      accent: '#E89B3C',
      text: '#F2EFE9',
      radius: 'balanced',
      fontStyle: 'editorial',
      effect: 'stars',
    },
  },
  {
    id: 'botanical-sage',
    name: 'Botanical Sage',
    tagline: 'Calm forest green & drifting leaves',
    isDark: false,
    config: {
      canvas: '#F0F6F2',
      surface: '#FFFFFF',
      accent: '#2B7A56',
      text: '#15251C',
      radius: 'soft',
      fontStyle: 'editorial',
      effect: 'leaves',
    },
    lightConfig: {
      canvas: '#F0F6F2',
      surface: '#FFFFFF',
      accent: '#2B7A56',
      text: '#15251C',
      radius: 'soft',
      fontStyle: 'editorial',
      effect: 'leaves',
    },
    darkConfig: {
      canvas: '#101A14',
      surface: '#18271E',
      accent: '#4ADE80',
      text: '#ECF7F0',
      radius: 'soft',
      fontStyle: 'editorial',
      effect: 'leaves',
    },
  },
  {
    id: 'anime-twilight',
    name: 'Anime Twilight',
    tagline: 'Twilight sky & drifting sakura blossoms',
    isDark: true,
    config: {
      canvas: '#1A152B',
      surface: '#241E3C',
      accent: '#FF6B9D',
      text: '#F7F1FC',
      radius: 'soft',
      fontStyle: 'clean',
      effect: 'blossoms',
    },
    lightConfig: {
      canvas: '#F5EFFC',
      surface: '#FFFFFF',
      accent: '#DB2777',
      text: '#26173B',
      radius: 'soft',
      fontStyle: 'clean',
      effect: 'blossoms',
    },
    darkConfig: {
      canvas: '#1A152B',
      surface: '#241E3C',
      accent: '#FF6B9D',
      text: '#F7F1FC',
      radius: 'soft',
      fontStyle: 'clean',
      effect: 'blossoms',
    },
  },
  {
    id: 'minecraft-craft',
    name: 'Minecraft Craft',
    tagline: 'Crisp pixel blocks & emerald green',
    isDark: true,
    config: {
      canvas: '#1B2019',
      surface: '#262D23',
      accent: '#56B847',
      text: '#EDF5EA',
      radius: 'sharp',
      fontStyle: 'clean',
      effect: 'blocks',
    },
    lightConfig: {
      canvas: '#EEF4EB',
      surface: '#FFFFFF',
      accent: '#2F8F29',
      text: '#192415',
      radius: 'sharp',
      fontStyle: 'clean',
      effect: 'blocks',
    },
    darkConfig: {
      canvas: '#1B2019',
      surface: '#262D23',
      accent: '#56B847',
      text: '#EDF5EA',
      radius: 'sharp',
      fontStyle: 'clean',
      effect: 'blocks',
    },
  },
];

export function resolveThemeConfig(presetId: ThemePresetId, mode: 'light' | 'dark'): CustomThemeConfig {
  const found = THEME_PRESETS.find((p) => p.id === presetId) ?? THEME_PRESETS[0];
  return mode === 'dark' ? found.darkConfig : found.lightConfig;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const mix = (x: number, y: number) => Math.round(x * (1 - ratioB) + y * ratioB);
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(mix(a.r, b.r))}${toHex(mix(a.g, b.g))}${toHex(mix(a.b, b.b))}`;
}

export function isColorDark(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.5;
}

export function resizeImageFileToDataUrl(
  file: File,
  maxDim = 1600,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.readAsDataURL(file);
  });
}

export function resizeWallpaperToDataUrl(file: File, maxDim = 1600): Promise<string> {
  return resizeImageFileToDataUrl(file, maxDim, 0.82);
}

export function applyThemeToDocument(
  config: CustomThemeConfig,
  presetId: ThemePresetId = 'warm-paper',
  categoryColors: CategoryColors = DEFAULT_CATEGORY_COLORS
): void {
  const root = document.documentElement;
  const dark = isColorDark(config.canvas);
  const { r, g, b } = hexToRgb(config.accent);
  const surf = hexToRgb(config.surface);

  const safeBg = sanitizeImageDataUrl(config.backgroundImage);
  root.setAttribute('data-theme', dark ? 'dark' : 'light');
  root.setAttribute('data-preset', presetId);
  root.setAttribute('data-has-wallpaper', safeBg ? 'true' : 'false');

  const subtle = dark ? mixHex(config.surface, '#FFFFFF', 0.06) : mixHex(config.canvas, config.text, 0.045);
  const hover = dark ? mixHex(config.surface, '#FFFFFF', 0.1) : mixHex(config.canvas, config.text, 0.085);
  const hairline = dark ? mixHex(config.surface, '#FFFFFF', 0.12) : mixHex(config.canvas, config.text, 0.1);
  const strong = dark ? mixHex(config.surface, '#FFFFFF', 0.22) : mixHex(config.canvas, config.text, 0.22);

  const textSecondary = mixHex(config.text, config.canvas, 0.35);
  const textMuted = mixHex(config.text, config.canvas, 0.55);

  const style = root.style;
  style.setProperty('--bg-canvas', config.canvas);
  style.setProperty('--bg-surface', config.surface);
  style.setProperty('--bg-subtle', subtle);
  style.setProperty('--bg-hover', hover);
  style.setProperty('--bg-elevated', `rgba(${surf.r}, ${surf.g}, ${surf.b}, ${safeBg ? 0.78 : 0.90})`);
  style.setProperty(
    '--bg-surface-wallpaper',
    `rgba(${surf.r}, ${surf.g}, ${surf.b}, ${safeBg ? 0.84 : 1})`
  );
  style.setProperty('--border-hairline', hairline);
  style.setProperty('--border-strong', strong);
  style.setProperty('--text-primary', config.text);
  style.setProperty('--text-secondary', textSecondary);
  style.setProperty('--text-muted', textMuted);
  style.setProperty('--accent', config.accent);
  style.setProperty('--accent-hover', mixHex(config.accent, dark ? '#FFFFFF' : '#000000', 0.12));
  style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, ${dark ? 0.18 : 0.12})`);
  style.setProperty('--accent-glow', `rgba(${r}, ${g}, ${b}, 0.28)`);

  style.setProperty('--cat-deadline', categoryColors.deadline);
  style.setProperty('--cat-focus', categoryColors.focus);
  style.setProperty('--cat-routine', categoryColors.routine);
  style.setProperty('--cat-personal', categoryColors.personal);

  // Sync body background directly so no inline/initial style ever overrides --bg-canvas
  if (document.body) {
    document.body.style.backgroundColor = config.canvas;
    document.body.style.color = config.text;
  }

  if (config.radius === 'sharp') {
    style.setProperty('--radius-sm', '4px');
    style.setProperty('--radius-md', '6px');
    style.setProperty('--radius-lg', '10px');
  } else if (config.radius === 'soft') {
    style.setProperty('--radius-sm', '11px');
    style.setProperty('--radius-md', '16px');
    style.setProperty('--radius-lg', '24px');
  } else {
    style.setProperty('--radius-sm', '6px');
    style.setProperty('--radius-md', '10px');
    style.setProperty('--radius-lg', '16px');
  }

  if (config.fontStyle === 'clean') {
    style.setProperty('--font-serif', "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif");
  } else {
    style.setProperty('--font-serif', "'Instrument Serif', Georgia, serif");
  }
}
