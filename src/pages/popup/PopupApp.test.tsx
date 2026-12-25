import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/render';
import { SessionExpiredError, ewelinkFetch } from '@/utils/ewelink';
import PopupApp from './PopupApp';

let authenticated = true;
let familiesError: Error | null = null;

vi.mock('@/utils/api', () => ({
  getAuthStatus: async () => ({ authenticated }),
  fetchFamilies: async () => {
    if (familiesError) throw familiesError;
    return { familyList: [] };
  },
  logout: async () => {
    authenticated = false;
  },
  requestLoginFromBackground: async () => {
    authenticated = true;
    familiesError = null;
    return { ok: true };
  },
}));
vi.mock('@/hooks/useLanTransport', () => ({
  useLanTransport: () => ({ settings: { mode: 'cloud' }, snapshots: {}, agentOk: false, wsState: 'idle', setMode: vi.fn() }),
}));
vi.mock('@/hooks/useDeviceRealtimeSync', () => ({ useDeviceRealtimeSync: () => undefined }));
vi.mock('@/pages/billing/ImportReminder', () => ({ default: () => null }));

beforeEach(() => {
  authenticated = true;
  familiesError = null;
  vi.stubGlobal('matchMedia', () => ({ matches: false, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});

it('shows the login button right after signing out, and the dashboard after signing in again', async () => {
  renderWithProviders(<PopupApp />);
  fireEvent.click(await screen.findByRole('button', { name: /ออก/ }));

  fireEvent.click(await screen.findByRole('button', { name: /เข้าสู่ระบบด้วย eWeLink/ }));

  expect(await screen.findByRole('button', { name: /ออก/ })).toBeInTheDocument();
});

it('asks to sign in again when the session was revoked, then recovers', async () => {
  familiesError = new SessionExpiredError();
  renderWithProviders(<PopupApp />);

  fireEvent.click(await screen.findByRole('button', { name: /เข้าสู่ระบบใหม่/ }));

  expect(await screen.findByText('ไม่พบอุปกรณ์ในบ้านนี้')).toBeInTheDocument();
  expect(screen.queryByText('เซสชัน eWeLink หมดอายุ')).toBeNull();
});

it('shows why loading failed instead of an empty home, without a sign-in button', async () => {
  familiesError = new Error('Failed to fetch');
  renderWithProviders(<PopupApp />);

  expect(await screen.findByText(/โหลดอุปกรณ์ไม่สำเร็จ: Failed to fetch/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /เข้าสู่ระบบใหม่/ })).toBeNull();
});

it.each([
  [401, true],
  [402, true],
  [4002, false],
])('API error %i means signed out: %s', async (error, expired) => {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error, msg: 'x', data: {} })));
  const err = await ewelinkFetch('as', 'app', 'token', '/v2/family').catch((e: unknown) => e);
  expect(err instanceof SessionExpiredError).toBe(expired);
});
