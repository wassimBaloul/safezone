import 'react-native-gesture-handler';
import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { Inter_400Regular, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { SourceCodePro_600SemiBold } from '@expo-google-fonts/source-code-pro';
import { AuthProvider } from '@/auth/AuthProvider';
import { QueueProvider } from '@/offline/QueueProvider';
import { PushProvider } from '@/push/PushProvider';
import { RealtimeProvider } from '@/realtime/RealtimeProvider';
import { colors } from '@/theme/tokens';

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Manrope_700Bold, Manrope_800ExtraBold, Inter_400Regular, Inter_600SemiBold, SourceCodePro_600SemiBold });
  if (!fontsLoaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <QueueProvider>
          <RealtimeProvider>
          <PushProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'fade_from_bottom', animationDuration: 200 }} />
          </PushProvider>
          </RealtimeProvider>
          </QueueProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
