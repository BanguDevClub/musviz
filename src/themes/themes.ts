export type ThemeId =
  | 'dark'
  | 'light'
  | 'catppuccin-latte'
  | 'catppuccin-frappe'
  | 'catppuccin-macchiato'
  | 'catppuccin-mocha';

export interface ThemeTokens {
  id: ThemeId;
  name: string;
  shortName: string;
  isDark: boolean;
  bgBase: string;
  bgMantle: string;
  bgCrust: string;
  surface0: string;
  surface1: string;
  surface2: string;
  border: string;
  text: string;
  subtext: string;
  muted: string;
  accent: string;
  accentSecondary: string;
  accentTertiary: string;
  accentText: string;
  success: string;
  warning: string;
  danger: string;
  vizPalette: [string, string, string];
  swatches: [string, string, string, string];
}

export const THEMES: Record<ThemeId, ThemeTokens> = {
  dark: {
    id: 'dark',
    name: 'Dark Studio',
    shortName: 'Dark',
    isDark: true,
    bgBase: '#0d0f17',
    bgMantle: '#131622',
    bgCrust: '#090b11',
    surface0: '#1a1e2e',
    surface1: '#23283d',
    surface2: '#2e3550',
    border: 'rgba(148, 163, 184, 0.16)',
    text: '#f1f5f9',
    subtext: '#cbd5e1',
    muted: '#8896b3',
    accent: '#6366f1',
    accentSecondary: '#22d3ee',
    accentTertiary: '#a855f7',
    accentText: '#ffffff',
    success: '#22c55e',
    warning: '#f59e0b',
    danger: '#ef4444',
    vizPalette: ['#6366f1', '#22d3ee', '#c084fc'],
    swatches: ['#0d0f17', '#1a1e2e', '#6366f1', '#22d3ee'],
  },
  light: {
    id: 'light',
    name: 'Light Daylight',
    shortName: 'Light',
    isDark: false,
    bgBase: '#f6f7fb',
    bgMantle: '#ffffff',
    bgCrust: '#eceff6',
    surface0: '#ffffff',
    surface1: '#eef1f8',
    surface2: '#dfe5f2',
    border: 'rgba(15, 23, 42, 0.12)',
    text: '#0f172a',
    subtext: '#334155',
    muted: '#64748b',
    accent: '#4f46e5',
    accentSecondary: '#0284c7',
    accentTertiary: '#9333ea',
    accentText: '#ffffff',
    success: '#16a34a',
    warning: '#d97706',
    danger: '#dc2626',
    vizPalette: ['#4f46e5', '#0ea5e9', '#ec4899'],
    swatches: ['#f6f7fb', '#ffffff', '#4f46e5', '#0284c7'],
  },
  'catppuccin-latte': {
    id: 'catppuccin-latte',
    name: 'Catppuccin Latte',
    shortName: 'Latte',
    isDark: false,
    bgBase: '#eff1f5',
    bgMantle: '#e6e9ef',
    bgCrust: '#dce0e8',
    surface0: '#ccd0da',
    surface1: '#bcc0cc',
    surface2: '#acb0be',
    border: 'rgba(76, 79, 105, 0.16)',
    text: '#4c4f69',
    subtext: '#5c5f77',
    muted: '#6c6f85',
    accent: '#8839ef',
    accentSecondary: '#1e66f5',
    accentTertiary: '#179299',
    accentText: '#eff1f5',
    success: '#40a02b',
    warning: '#df8e1d',
    danger: '#d20f39',
    vizPalette: ['#8839ef', '#1e66f5', '#179299'],
    swatches: ['#eff1f5', '#ccd0da', '#8839ef', '#1e66f5'],
  },
  'catppuccin-frappe': {
    id: 'catppuccin-frappe',
    name: 'Catppuccin Frappé',
    shortName: 'Frappé',
    isDark: true,
    bgBase: '#303446',
    bgMantle: '#292c3c',
    bgCrust: '#232634',
    surface0: '#414559',
    surface1: '#51576d',
    surface2: '#626880',
    border: 'rgba(198, 208, 245, 0.14)',
    text: '#c6d0f5',
    subtext: '#b5bfe2',
    muted: '#949cbb',
    accent: '#ca9ee6',
    accentSecondary: '#8caaee',
    accentTertiary: '#81c8be',
    accentText: '#232634',
    success: '#a6d189',
    warning: '#e5c890',
    danger: '#e78284',
    vizPalette: ['#ca9ee6', '#8caaee', '#81c8be'],
    swatches: ['#303446', '#414559', '#ca9ee6', '#8caaee'],
  },
  'catppuccin-macchiato': {
    id: 'catppuccin-macchiato',
    name: 'Catppuccin Macchiato',
    shortName: 'Macchiato',
    isDark: true,
    bgBase: '#24273a',
    bgMantle: '#1e2030',
    bgCrust: '#181926',
    surface0: '#363a4f',
    surface1: '#494d64',
    surface2: '#5b6078',
    border: 'rgba(202, 211, 245, 0.14)',
    text: '#cad3f5',
    subtext: '#b8c0e0',
    muted: '#939ab7',
    accent: '#c6a0f6',
    accentSecondary: '#8aadf4',
    accentTertiary: '#8bd5ca',
    accentText: '#181926',
    success: '#a6da95',
    warning: '#eed49f',
    danger: '#ed8796',
    vizPalette: ['#c6a0f6', '#8aadf4', '#8bd5ca'],
    swatches: ['#24273a', '#363a4f', '#c6a0f6', '#8aadf4'],
  },
  'catppuccin-mocha': {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    shortName: 'Mocha',
    isDark: true,
    bgBase: '#1e1e2e',
    bgMantle: '#181825',
    bgCrust: '#11111b',
    surface0: '#313244',
    surface1: '#45475a',
    surface2: '#585b70',
    border: 'rgba(205, 214, 244, 0.14)',
    text: '#cdd6f4',
    subtext: '#bac2de',
    muted: '#9399b2',
    accent: '#cba6f7',
    accentSecondary: '#89b4fa',
    accentTertiary: '#94e2d5',
    accentText: '#11111b',
    success: '#a6e3a1',
    warning: '#f9e2af',
    danger: '#f38ba8',
    vizPalette: ['#cba6f7', '#89b4fa', '#94e2d5'],
    swatches: ['#1e1e2e', '#313244', '#cba6f7', '#89b4fa'],
  },
};

export const THEME_LIST: ThemeTokens[] = Object.values(THEMES);

export function applyThemeToDocument(themeId: ThemeId): void {
  const theme = THEMES[themeId];
  const root = document.documentElement;
  root.setAttribute('data-theme', theme.id);
  root.style.colorScheme = theme.isDark ? 'dark' : 'light';
  root.style.setProperty('--bg-base', theme.bgBase);
  root.style.setProperty('--bg-mantle', theme.bgMantle);
  root.style.setProperty('--bg-crust', theme.bgCrust);
  root.style.setProperty('--surface-0', theme.surface0);
  root.style.setProperty('--surface-1', theme.surface1);
  root.style.setProperty('--surface-2', theme.surface2);
  root.style.setProperty('--border-color', theme.border);
  root.style.setProperty('--text-primary', theme.text);
  root.style.setProperty('--text-secondary', theme.subtext);
  root.style.setProperty('--text-muted', theme.muted);
  root.style.setProperty('--accent', theme.accent);
  root.style.setProperty('--accent-secondary', theme.accentSecondary);
  root.style.setProperty('--accent-tertiary', theme.accentTertiary);
  root.style.setProperty('--accent-text', theme.accentText);
  root.style.setProperty('--status-success', theme.success);
  root.style.setProperty('--status-warning', theme.warning);
  root.style.setProperty('--status-danger', theme.danger);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme.bgBase);
  }
}
