import React from 'react';
import { Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoleGuard } from '@/components/RoleGuard';
import { TabIcon } from '@/components/TabIcon';
import { useNotificationSummary } from '@/hooks/useNotificationSummary';
import { colors, fonts } from '@/theme/tokens';

export default function WorkerLayout() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { unread } = useNotificationSummary();
  return (
    <RoleGuard allow={(r) => r === 'WORKER'}>
      <Tabs screenOptions={{
        headerShown: false, tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarLabelStyle: { fontFamily: fonts.inter600, fontSize: 12 },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.outlineVariant, borderTopWidth: 1, height: 60 + insets.bottom, paddingTop: 6 },
      }}>
        <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} /> }} />
        <Tabs.Screen name="report" options={{ title: 'Report', tabBarIcon: ({ focused }) => <TabIcon name="add_circle" focused={focused} /> }}
          listeners={{ tabPress: (e) => { e.preventDefault(); router.push('/report/category'); } }} />
        <Tabs.Screen name="reports" options={{ title: 'My Reports', tabBarIcon: ({ focused }) => <TabIcon name="assignment" focused={focused} /> }} />
        <Tabs.Screen name="alerts" options={{ title: 'Alerts', tabBarIcon: ({ focused }) => <TabIcon name="notifications" focused={focused} badge={unread} /> }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ focused }) => <TabIcon name="person" focused={focused} /> }} />
      </Tabs>
    </RoleGuard>
  );
}
