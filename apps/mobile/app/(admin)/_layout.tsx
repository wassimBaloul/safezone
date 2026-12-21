import React from 'react';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoleGuard } from '@/components/RoleGuard';
import { TabIcon } from '@/components/TabIcon';
import { colors, fonts } from '@/theme/tokens';

/** Console for Supervisor / Safety Manager / Admin. Only tabs whose screens exist are listed (more arrive with Buildings, Employees, Emergency). */
export default function AdminLayout() {
  const insets = useSafeAreaInsets();
  return (
    <RoleGuard allow={(r) => r !== 'WORKER'}>
      <Tabs screenOptions={{
        headerShown: false, tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarLabelStyle: { fontFamily: fonts.inter600, fontSize: 12 },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.outlineVariant, borderTopWidth: 1, height: 60 + insets.bottom, paddingTop: 6 },
      }}>
        <Tabs.Screen name="dashboard" options={{ title: 'Dashboard', tabBarIcon: ({ focused }) => <TabIcon name="dashboard" focused={focused} /> }} />
        <Tabs.Screen name="incidents" options={{ title: 'Incidents', tabBarIcon: ({ focused }) => <TabIcon name="report_problem" focused={focused} /> }} />
        <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: ({ focused }) => <TabIcon name="more_horiz" focused={focused} /> }} />
      </Tabs>
    </RoleGuard>
  );
}
