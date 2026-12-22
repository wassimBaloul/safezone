import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '@/api/client';
import Console from '../app/emergency/console/[id]';
import { emergency, trackingFixture } from './fixtures';

const mockGet = jest.fn(); const mockPost = jest.fn();
let mockPerms: string[] = [];
jest.mock('@/api/client', () => ({ ...jest.requireActual('@/api/client'), api: { get: (...a: any[]) => mockGet(...a), post: (...a: any[]) => mockPost(...a) } }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => ({ can: (p: string) => mockPerms.includes(p) }) }));
const params = () => (require('expo-router') as any).useLocalSearchParams as jest.Mock;
const detail = (over: any = {}) => ({ ...emergency({ acknowledgedByMe: undefined }), tracking: trackingFixture(), ...over });
const MANAGER = ['emergency:view', 'emergency:update', 'emergency:all_clear'];
beforeEach(() => { jest.clearAllMocks(); params().mockReturnValue({ id: 'em1' }); mockPerms = MANAGER; });

describe('Emergency console', () => {
  it('shows targeted / delivered / acknowledged separately and who must be contacted another way', async () => {
    mockGet.mockResolvedValue(detail());
    await render(<Console />);
    expect(await screen.findByTestId('console-title')).toBeTruthy();
    expect(screen.getByText(/6 people assigned to Building A are targeted automatically/)).toBeTruthy();
    expect(screen.getByTestId('stat-delivery')).toHaveTextContent(/1\s*\/ 6/);
    expect(screen.getByText('1 confirmed • 2 sent • 0 sending • 3 unreachable')).toBeTruthy();
    expect(screen.getByTestId('stat-ack')).toHaveTextContent(/2\s*\/ 6/);
    expect(screen.getByText('4 not acknowledged')).toBeTruthy();
    expect(screen.getByTestId('follow-up')).toHaveTextContent(/Tomas Novak \(EMP-4094\), Elena Rostova \(EMP-1024\)|Elena Rostova \(EMP-1024\), Tomas Novak \(EMP-4094\)/);
    await fireEvent.press(screen.getByTestId('toggle-people'));
    expect(screen.getByTestId('person-EMP-4094')).toHaveTextContent(/No device registered/);
  });

  it('pushes updated instructions (button disabled until the text changes)', async () => {
    mockGet.mockResolvedValue(detail());
    mockPost.mockResolvedValue(detail({ version: 2, state: 'UPDATED', instructions: 'Use the west exit.' }));
    await render(<Console />);
    await screen.findByTestId('instructions-input');
    expect(screen.getByTestId('push-instructions').props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId('instructions-input'), 'Use the west exit.');
    await fireEvent.press(screen.getByTestId('push-instructions'));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/emergencies/em1/instructions', { instructions: 'Use the west exit.' }));
    expect(await screen.findByTestId('notice')).toHaveTextContent(/queued for 6 recipients.*tracked above/);
  });

  it('all-clear needs an explicit confirmation, then calls the API once with the optional message', async () => {
    mockGet.mockResolvedValue(detail());
    mockPost.mockResolvedValue(detail({ state: 'RESOLVED', resolvedAt: new Date().toISOString(), allClearMessage: 'Area tested safe.' }));
    await render(<Console />);
    await fireEvent.press(await screen.findByTestId('all-clear'));
    expect(mockPost).not.toHaveBeenCalled();                                   // the first tap only opens the dialog
    expect(screen.getByText('Issue Authorized All-Clear?')).toBeTruthy();
    expect(screen.getByText(/notify all 6 people/)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('clear-message'), 'Area tested safe.');
    await fireEvent.press(screen.getByTestId('modal-confirm'));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/emergencies/em1/all-clear', { message: 'Area tested safe.' }));
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('EMERGENCY CLEARED')).toBeTruthy();
    expect(screen.queryByTestId('all-clear')).toBeNull(); expect(screen.queryByTestId('push-instructions')).toBeNull();
  });

  it('cancelling the all-clear dialog sends nothing', async () => {
    mockGet.mockResolvedValue(detail());
    await render(<Console />);
    await fireEvent.press(await screen.findByTestId('all-clear'));
    await fireEvent.press(screen.getByTestId('modal-cancel'));
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('an all-clear that fails (offline) stays open with an error and does not claim success', async () => {
    mockGet.mockResolvedValue(detail());
    mockPost.mockRejectedValue(new ApiError(0, 'net'));
    await render(<Console />);
    await fireEvent.press(await screen.findByTestId('all-clear'));
    await fireEvent.press(screen.getByTestId('modal-confirm'));
    expect(await screen.findByTestId('modal-error')).toHaveTextContent(/No connection\. Nothing was sent/);
    expect(screen.queryByText('EMERGENCY CLEARED')).toBeNull();
  });

  it('a supervisor (view-only) sees the status but has no way to change the emergency', async () => {
    mockPerms = ['emergency:view'];
    mockGet.mockResolvedValue(detail());
    await render(<Console />);
    await screen.findByTestId('stat-ack');
    expect(screen.queryByTestId('all-clear')).toBeNull(); expect(screen.queryByTestId('instructions-input')).toBeNull();
  });

  it('shows a clear message for an emergency outside the user\'s buildings', async () => {
    mockGet.mockRejectedValue(new ApiError(404, 'x'));
    await render(<Console />);
    expect(await screen.findByText(/outside your buildings/)).toBeTruthy();
  });
});
