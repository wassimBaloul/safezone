import React from 'react';
import { Vibration } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '@/api/client';
import EmergencyAlert from '../app/emergency/[id]';
import { emergency, workerUser } from './fixtures';

const mockGet = jest.fn(); const mockPost = jest.fn();
jest.mock('@/api/client', () => ({ ...jest.requireActual('@/api/client'), api: { get: (...a: any[]) => mockGet(...a), post: (...a: any[]) => mockPost(...a) } }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => ({ user: (require('./fixtures') as any).workerUser }), homeFor: () => '/(worker)/home' }));
const router = () => (require('expo-router') as any).__router;
const params = () => (require('expo-router') as any).useLocalSearchParams as jest.Mock;

beforeEach(() => { jest.clearAllMocks(); params().mockReturnValue({ id: 'em1' }); jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined); jest.spyOn(Vibration, 'cancel').mockImplementation(() => undefined); });

describe('Emergency alert screen', () => {
  it('renders the critical alert with category, location, time, reference and instructions', async () => {
    mockGet.mockResolvedValue(emergency());
    await render(<EmergencyAlert />);
    expect(await screen.findByText('CRITICAL ALERT')).toBeTruthy();
    expect(screen.getByTestId('alert-headline').props.children).toBe('GAS LEAK DETECTED');
    expect(screen.getByText('INC-2026-0419')).toBeTruthy();
    for (const t of ['Building A', 'Floor 2', 'Production', 'Zone 04']) expect(screen.getByText(t)).toBeTruthy();
    expect(screen.getByTestId('alert-time').props.children.join('')).toBe('ALERT TIME: 12:18');
    expect(screen.getByTestId('alert-instructions').props.children).toMatch(/north stairwell/);
    expect(screen.getByTestId('acknowledge')).toBeTruthy();
    expect(Vibration.vibrate).toHaveBeenCalled();                       // vibrates while unacknowledged
  });

  it('acknowledging calls the API, shows the banner with the time, hides the button and stops vibrating', async () => {
    mockGet.mockResolvedValueOnce(emergency()).mockResolvedValue(emergency({ state: 'ACKNOWLEDGED_BY_USERS', acknowledgedByMe: true, acknowledgedAt: new Date(2026, 2, 12, 12, 19).toISOString() }));
    mockPost.mockResolvedValue({});
    await render(<EmergencyAlert />);
    await fireEvent.press(await screen.findByTestId('acknowledge'));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/emergencies/em1/ack'));
    expect(await screen.findByTestId('ack-banner')).toBeTruthy();
    expect(screen.getByText('Alert Acknowledged (12:19)')).toBeTruthy();
    expect(screen.queryByTestId('acknowledge')).toBeNull();
    expect(Vibration.cancel).toHaveBeenCalled();
  });

  it('is honest when the acknowledgment could not be sent (offline): shows an error, NO banner, button remains', async () => {
    mockGet.mockResolvedValue(emergency());
    mockPost.mockRejectedValue(new ApiError(0, 'net'));
    await render(<EmergencyAlert />);
    await fireEvent.press(await screen.findByTestId('acknowledge'));
    expect(await screen.findByTestId('ack-error')).toBeTruthy();
    expect(screen.getByText(/NOT sent/)).toBeTruthy();
    expect(screen.queryByTestId('ack-banner')).toBeNull();
    expect(screen.getByTestId('acknowledge')).toBeTruthy();
  });

  it('shows the cleared state with the all-clear message and no acknowledge button', async () => {
    mockGet.mockResolvedValue(emergency({ state: 'RESOLVED', resolvedAt: new Date().toISOString(), allClearMessage: 'Gas isolated and area tested safe.', acknowledgedByMe: true }));
    await render(<EmergencyAlert />);
    expect(await screen.findByText('ALL CLEAR')).toBeTruthy();
    expect(screen.getByText('EMERGENCY CLEARED')).toBeTruthy();
    expect(screen.getByTestId('alert-instructions').props.children).toBe('Gas isolated and area tested safe.');
    expect(screen.queryByTestId('acknowledge')).toBeNull();
  });

  it('handles an unknown / inaccessible alert', async () => {
    mockGet.mockRejectedValue(new ApiError(404, 'x'));
    await render(<EmergencyAlert />);
    expect(await screen.findByText('Alert not found')).toBeTruthy();
  });

  it('can return to the worker home', async () => {
    mockGet.mockResolvedValue(emergency());
    await render(<EmergencyAlert />);
    await fireEvent.press(await screen.findByTestId('return-home'));
    expect(router().replace).toHaveBeenCalledWith('/(worker)/home');
  });
});
void act; void workerUser;
