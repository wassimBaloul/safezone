import React from 'react';
import { View } from 'react-native';
import { CountBadge } from './Badge';
import { Icon } from './Icon';

export function TabIcon({ name, focused, badge }: { name: string; focused: boolean; badge?: number }) {
  return (
    <View>
      <Icon name={name} size={22} color={focused ? 'primary' : 'onSurfaceVariant'} />
      {badge ? <View style={{ position: 'absolute', top: -6, right: -10 }}><CountBadge count={badge} /></View> : null}
    </View>
  );
}
