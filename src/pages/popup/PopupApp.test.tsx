import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/render';
import PopupApp from './PopupApp';

let authenticated = true;

vi.mock('@/utils/api', () => ({
  getAuthStatus: async () => ({ authenticated }),
  fetchFamilies: async () => ({ familyList: [] }),
  logout: async () => {
    authenticated = false;
  },
  requestLoginFromBackground: async () => {
    authenticated = true;
    return { ok: true };
  },
}));
vi.mock('@/hooks/useLanTransport', () => ({
  useLanTransport: () => ({ settings: { mode: 'cloud' }, snapshots: {}, agentOk: false, wsState: 'idle', setMode: vi.fn() }),
}));
vi.mock('@/hooks/useDeviceRealtimeSync', () => ({ useDeviceRealtimeSync: () => undefined }));
vi.mock('@/pages/billing/ImportReminder', () => ({ default: () => null }));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});

it('shows the login button right after signing out, and the dashboard after signing in again', async () => {
  renderWithProviders(<PopupApp />);
  fireEvent.click(await screen.findByRole('button', { name: /ออก/ }));

  fireEvent.click(await screen.findByRole('button', { name: /เข้าสู่ระบบด้วย eWeLink/ }));

  expect(await screen.findByRole('button', { name: /ออก/ })).toBeInTheDocument();
});
