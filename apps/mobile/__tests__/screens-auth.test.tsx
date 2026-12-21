import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '@/api/client';
import Login from '../app/(auth)/login';
import { RoleGuard } from '@/components/RoleGuard';
import { Text } from 'react-native';

const mockLogin = jest.fn();
let mockAuth: any = { state: { status: 'signedOut' } };
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ login: mockLogin, ...mockAuth }),
  homeFor: (r: string) => (r === 'WORKER' ? '/(worker)/home' : '/(admin)/dashboard'),
}));
const router = () => (require('expo-router') as any).__router;
beforeEach(() => { jest.clearAllMocks(); mockAuth = { state: { status: 'signedOut' } }; });

describe('Login screen', () => {
  it('shows validation errors and does not call the API when empty', async () => {
    await render(<Login />);
    await fireEvent.press(screen.getByTestId('login-submit'));
    expect(await screen.findByText('Enter your Employee ID or work email')).toBeTruthy();
    expect(screen.getByText('Enter your password')).toBeTruthy();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('signs in and routes by the role the SERVER returns, ignoring the Role Profile hint', async () => {
    mockLogin.mockResolvedValue({ role: 'SAFETY_MANAGER' });
    await render(<Login />);
    await fireEvent.press(screen.getByTestId('role-Worker'));                                   // hint says Worker...
    await fireEvent.changeText(screen.getByLabelText('Employee ID or Work Email'), ' e.rostova@plantnorth.com ');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'secret-pass');
    await fireEvent.press(screen.getByTestId('login-submit'));
    await waitFor(() => expect(router().replace).toHaveBeenCalledWith('/(admin)/dashboard')); // ...but the account is a manager
    expect(mockLogin).toHaveBeenCalledWith('e.rostova@plantnorth.com', 'secret-pass');
  });

  it('labels the button from the selected hint', async () => {
    await render(<Login />);
    expect(screen.getByText('Sign In as Worker')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('role-Admin'));
    expect(screen.getByText('Sign In to Admin Console')).toBeTruthy();
  });

  it('shows a generic message for bad credentials and a distinct one when offline', async () => {
    mockLogin.mockRejectedValueOnce(new ApiError(401, 'Invalid credentials'));
    await render(<Login />);
    await fireEvent.changeText(screen.getByLabelText('Employee ID or Work Email'), 'EMP-1');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'wrong');
    await fireEvent.press(screen.getByTestId('login-submit'));
    expect(await screen.findByText(/Invalid credentials, or the account is locked or inactive/)).toBeTruthy();
    expect(router().replace).not.toHaveBeenCalled();
    mockLogin.mockRejectedValueOnce(new ApiError(0, 'net'));
    await fireEvent.press(screen.getByTestId('login-submit'));
    expect(await screen.findByText(/Cannot reach the server/)).toBeTruthy();
  });

  it('toggles password visibility', async () => {
    await render(<Login />);
    const input = screen.getByLabelText('Password');
    expect(input.props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByLabelText('Show password'));
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(false);
  });
});

describe('Role-based navigation guard', () => {
  const child = <Text>secret</Text>;
  it('sends signed-out users to login', async () => {
    mockAuth = { state: { status: 'signedOut' } };
    await render(<RoleGuard allow={() => true}>{child}</RoleGuard>);
    expect(screen.getByTestId('redirect').props.children).toBe('redirect:/login');
  });
  it('sends a worker away from the admin console to the worker home', async () => {
    mockAuth = { state: { status: 'signedIn', user: { role: 'WORKER' } } };
    await render(<RoleGuard allow={(r) => r !== 'WORKER'}>{child}</RoleGuard>);
    expect(screen.getByTestId('redirect').props.children).toBe('redirect:/(worker)/home');
  });
  it('sends a manager away from the worker shell to the console', async () => {
    mockAuth = { state: { status: 'signedIn', user: { role: 'ADMIN' } } };
    await render(<RoleGuard allow={(r) => r === 'WORKER'}>{child}</RoleGuard>);
    expect(screen.getByTestId('redirect').props.children).toBe('redirect:/(admin)/dashboard');
  });
  it('renders children for an allowed role and nothing while loading', async () => {
    mockAuth = { state: { status: 'signedIn', user: { role: 'WORKER' } } };
    const { unmount } = await render(<RoleGuard allow={(r) => r === 'WORKER'}>{child}</RoleGuard>);
    expect(screen.getByText('secret')).toBeTruthy(); await unmount();
    mockAuth = { state: { status: 'loading' } };
    await render(<RoleGuard allow={() => true}>{child}</RoleGuard>);
    expect(screen.queryByText('secret')).toBeNull(); expect(screen.queryByTestId('redirect')).toBeNull();
  });
});
