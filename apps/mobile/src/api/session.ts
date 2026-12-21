import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { Tokens, User } from './types';

const ACCESS = 'sz.access';
const REFRESH = 'sz.refresh';
const USER = 'sz.user';

/** Tokens live in the OS keychain/keystore (SecureStore). Only the non-sensitive profile is cached in AsyncStorage. */
export const session = {
  async getAccess() { return SecureStore.getItemAsync(ACCESS); },
  async getRefresh() { return SecureStore.getItemAsync(REFRESH); },
  async setTokens(t: Pick<Tokens, 'accessToken' | 'refreshToken'>) {
    await SecureStore.setItemAsync(ACCESS, t.accessToken);
    await SecureStore.setItemAsync(REFRESH, t.refreshToken);
  },
  async clear() {
    await Promise.all([SecureStore.deleteItemAsync(ACCESS), SecureStore.deleteItemAsync(REFRESH), AsyncStorage.removeItem(USER)]);
  },
  async cacheUser(u: User) { await AsyncStorage.setItem(USER, JSON.stringify(u)); },
  async cachedUser(): Promise<User | null> {
    const raw = await AsyncStorage.getItem(USER);
    if (!raw) return null;
    try { return JSON.parse(raw) as User; } catch { return null; }
  },
};
