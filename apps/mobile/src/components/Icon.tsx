import React from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { ColorToken, colors } from '@/theme/tokens';

/** Accepts the Material Symbols names used in the Stitch designs (snake_case); the icon font uses kebab-case. */
export const toGlyph = (name: string) => name.replace(/_/g, '-');

export function Icon({ name, size = 22, color = 'onSurface' }: { name: string; size?: number; color?: ColorToken }) {
  return <MaterialIcons name={toGlyph(name) as any} size={size} color={colors[color]} accessibilityElementsHidden importantForAccessibility="no" />;
}
