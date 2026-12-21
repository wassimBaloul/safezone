import React from 'react';
import { Redirect } from 'expo-router';
import { homeFor, useAuth } from '@/auth/AuthProvider';
import type { RoleKey } from '@/api/types';

/** UI routing only. Authorization is enforced by the API on every request; this just avoids showing the wrong shell. */
export function RoleGuard({ allow, children }: { allow: (role: RoleKey) => boolean; children: React.ReactNode }) {
  const { state } = useAuth();
  if (state.status === 'loading') return null;
  if (state.status === 'signedOut') return <Redirect href="/login" />;
  if (!allow(state.user.role)) return <Redirect href={homeFor(state.user.role)} />;
  return <>{children}</>;
}
