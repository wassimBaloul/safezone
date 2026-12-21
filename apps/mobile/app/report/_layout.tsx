import React from 'react';
import { Stack } from 'expo-router';
import { RoleGuard } from '@/components/RoleGuard';
import { ReportDraftProvider } from '@/report/draft';
import { colors } from '@/theme/tokens';

/** The reporting flow is shared: any role holding `incident:create` (workers, supervisors, managers) can report. */
export default function ReportLayout() {
  return (
    <RoleGuard allow={() => true}>
      <ReportDraftProvider>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'slide_from_right', animationDuration: 200 }} />
      </ReportDraftProvider>
    </RoleGuard>
  );
}
