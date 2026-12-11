export const theme = {
  colors: {
    bg: '#0F1115',
    surface: '#171A21',
    surface2: '#1E232D',
    border: '#2A3140',
    text: '#F3F5F7',
    textMuted: '#9AA4B2',
    accent: '#4FD1C5', // teal accent
    accentSoft: '#163B3A',
    danger: '#F87171',
    dangerSoft: '#3A1D1D',
    success: '#34D399',
    warning: '#FBBF24',
    overlay: 'rgba(0,0,0,0.55)',
  },
  radius: {
    sm: 10,
    md: 14,
    lg: 20,
    pill: 999,
  },
  spacing: (n: number) => n * 4,
  font: {
    regular: 'System',
    bold: 'System',
  },
};

export type Theme = typeof theme;
