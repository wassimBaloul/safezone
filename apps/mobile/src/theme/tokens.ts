/** Design tokens lifted verbatim from docs/design-reference/safezone_design_system.md (Google Stitch export). */
export const colors = {
  primary: '#172B3A', onPrimary: '#FFFFFF', primaryContainer: '#E6F2FF', onPrimaryContainer: '#081D2C',
  background: '#F4F6F8', onBackground: '#172B3A',
  surface: '#FFFFFF', onSurface: '#172B3A', surfaceContainer: '#EEF1F6', surfaceContainerHigh: '#DFE3E8',
  onSurfaceVariant: '#43474C', outline: '#73777C', outlineVariant: '#DFE3E8',
  critical: '#D92D35', onCritical: '#FFFFFF', criticalContainer: '#FFEDEB', onCriticalContainer: '#68000C',
  warning: '#E8A323', onWarning: '#281800', warningContainer: '#FFEEDB', onWarningContainer: '#442C00',
  success: '#16A36A', onSuccess: '#002111', successText: '#005232', successContainer: '#C0FFD7', onSuccessContainer: '#003921',
  info: '#2876CC', onInfo: '#FFFFFF', infoContainer: '#EBF1FF', onInfoContainer: '#00315F',
} as const;
export type ColorToken = keyof typeof colors;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, section: 24, page: 16 } as const;
export const radius = { sm: 6, DEFAULT: 10, md: 12, lg: 16, xl: 20, full: 9999 } as const;

export const fonts = {
  manrope700: 'Manrope_700Bold', manrope800: 'Manrope_800ExtraBold',
  inter400: 'Inter_400Regular', inter600: 'Inter_600SemiBold',
  mono600: 'SourceCodePro_600SemiBold',
} as const;

export type TextVariant =
  | 'display-lg' | 'display-lg-mobile' | 'headline-lg' | 'headline-md' | 'title-lg' | 'title-md'
  | 'body-lg' | 'body-md' | 'label-lg' | 'label-md' | 'label-sm' | 'mono-md';

export const typography: Record<TextVariant, { fontFamily: string; fontSize: number; lineHeight: number; letterSpacing: number }> = {
  'display-lg': { fontFamily: fonts.manrope800, fontSize: 36, lineHeight: 42, letterSpacing: -0.5 },
  'display-lg-mobile': { fontFamily: fonts.manrope800, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  'headline-lg': { fontFamily: fonts.manrope700, fontSize: 24, lineHeight: 30, letterSpacing: -0.25 },
  'headline-md': { fontFamily: fonts.manrope700, fontSize: 20, lineHeight: 26, letterSpacing: -0.15 },
  'title-lg': { fontFamily: fonts.manrope700, fontSize: 18, lineHeight: 24, letterSpacing: 0 },
  'title-md': { fontFamily: fonts.inter600, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  'body-lg': { fontFamily: fonts.inter400, fontSize: 16, lineHeight: 24, letterSpacing: 0 },
  'body-md': { fontFamily: fonts.inter400, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  'label-lg': { fontFamily: fonts.inter600, fontSize: 14, lineHeight: 20, letterSpacing: 0.1 },
  'label-md': { fontFamily: fonts.inter600, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  'label-sm': { fontFamily: fonts.inter600, fontSize: 12, lineHeight: 14, letterSpacing: 0.3 },
  'mono-md': { fontFamily: fonts.mono600, fontSize: 13, lineHeight: 18, letterSpacing: 0 },
};

/** Touch targets: >= 48 for actions, >= 56 for primary reporting / emergency acknowledgment (gloved hands). */
export const touch = { min: 48, primary: 52, big: 56 } as const;
