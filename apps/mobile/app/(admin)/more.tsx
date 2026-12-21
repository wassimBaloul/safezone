import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { AppHeader, Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { ProfileBody } from '@/components/ProfileBody';
import { ROLE_LABEL } from '@/lib/format';

export default function AdminMore() {
  const { user } = useAuth();
  return (
    <Screen header={<AppHeader><View style={styles.head}><Text variant="headline-md">Profile & Settings</Text><Text variant="mono-md" color="onSurfaceVariant">{user ? ROLE_LABEL[user.role] : ''}</Text></View></AppHeader>}>
      <ProfileBody />
    </Screen>
  );
}
const styles = StyleSheet.create({ head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' } });
