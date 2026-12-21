import { z } from 'zod';
import { ApiError } from '@/api/client';

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your Employee ID or work email'),
  password: z.string().min(1, 'Enter your password'),
});
export function loginErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.isNetwork) return 'Cannot reach the server. Check your connection and try again.';
    if (e.status === 401) return 'Invalid credentials, or the account is locked or inactive.';
    if (e.status === 429) return 'Too many attempts. Wait a minute and try again.';
    if (e.status === 400) return 'Please check the details you entered.';
  }
  return 'Sign-in failed. Please try again.';
}

export const MIN_PASSWORD = 10;
