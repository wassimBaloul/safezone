import React from 'react';
import { Text as RNText, TextProps } from 'react-native';
import { ColorToken, colors, TextVariant, typography } from '@/theme/tokens';

export interface Props extends TextProps { variant?: TextVariant; color?: ColorToken; tabular?: boolean }

export function Text({ variant = 'body-md', color = 'onSurface', tabular, style, ...rest }: Props) {
  return <RNText {...rest} style={[typography[variant], { color: colors[color] }, (tabular || variant === 'mono-md') && { fontVariant: ['tabular-nums'] }, style]} />;
}
