import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { ProfileBody } from '@/components/ProfileBody';
import { AppHeader, Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { spacing } from '@/theme/tokens';

export default function WorkerProfile() {
  const { user } = useAuth();
  return (
    <Screen header={<AppHeader><View style={styles.head}><Text variant="headline-md">Worker Profile</Text><Text variant="mono-md" color="onSurfaceVariant">{user?.employeeCode}</Text></View></AppHeader>}>
      <ProfileBody />
    </Screen>
  );
}
const styles = StyleSheet.create({ head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md } });
