export type EwelinkRegion = 'as' | 'cn' | 'us' | 'eu';

const API_HOSTS: Record<EwelinkRegion, string> = {
  as: 'https://as-apia.coolkit.cc',
  cn: 'https://cn-apia.coolkit.cc',
  us: 'https://us-apia.coolkit.cc',
  eu: 'https://eu-apia.coolkit.cc',
};

const OAUTH_HOSTS: Record<EwelinkRegion, string> = {
  as: 'https://c2ccdn.coolkit.cc',
  cn: 'https://c2ccdn.coolkit.cn',
  us: 'https://c2ccdn.coolkit.cc',
  eu: 'https://c2ccdn.coolkit.cc',
};

export function getApiHost(region: EwelinkRegion): string {
  return API_HOSTS[region];
}

export function getRedirectUri(): string {
  return `https://${chrome.runtime.id}.chromiumapp.org`;
}

function randomNonce(length = 8): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b! % alphabet.length]!).join('');
}

type EwelinkResponse<T> = {
  error: number;
  msg: string;
  data: T;
};

async function hmacSign(message: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  const bytes = new Uint8Array(sig);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

/**
 * Build CoolKit OAuth page URL.
 * Requires seq + authorization (HMAC of `{clientId}_{seq}`) + nonce —
 * without them the hosted login page fails calling /v2/user/oauth/code
 * and Chrome reports a misleading CORS error.
 */
export async function buildOAuthUrl(
  region: EwelinkRegion,
  appId: string,
  appSecret: string,
  redirectUri: string,
  state: string,
): Promise<string> {
  const host = OAUTH_HOSTS[region];
  const seq = Date.now().toString();
  const nonce = randomNonce(8);
  const authorization = await hmacSign(`${appId}_${seq}`, appSecret);
  const params = new URLSearchParams({
    clientId: appId,
    seq,
    authorization,
    redirectUrl: redirectUri,
    grantType: 'authorization_code',
    state,
    nonce,
  });
  return `${host}/oauth/index.html?${params}`;
}

export async function exchangeCode(
  region: EwelinkRegion,
  appId: string,
  appSecret: string,
  code: string,
  redirectUri: string,
) {
  const host = getApiHost(region);
  const bodyObj = {
    code,
    redirectUrl: redirectUri,
    grantType: 'authorization_code',
  };
  const body = JSON.stringify(bodyObj);
  const sign = await hmacSign(body, appSecret);

  const res = await fetch(`${host}/v2/user/oauth/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CK-Appid': appId,
      Authorization: `Sign ${sign}`,
    },
    body,
  });

  const json = (await res.json()) as EwelinkResponse<{
    accessToken: string;
    refreshToken: string;
    atExpiredTime: number;
    rtExpiredTime: number;
  }>;

  if (json.error !== 0) {
    throw new Error(json.msg || `OAuth error ${json.error}`);
  }

  return json.data;
}

/** บัญชีถูกถอนสิทธิ์หรือ token หมดอายุ — ต้องเข้าสู่ระบบใหม่เท่านั้น */
export class SessionExpiredError extends Error {
  constructor() {
    super('เซสชัน eWeLink หมดอายุ — เข้าสู่ระบบใหม่');
    this.name = 'SessionExpiredError';
  }
}

function apiError(json: { error: number; msg?: string }, label: string): Error {
  // 401 = token ใช้ไม่ได้, 402 = token หมดอายุ
  if (json.error === 401 || json.error === 402) return new SessionExpiredError();
  return new Error(json.msg || `${label} ${json.error}`);
}

export async function refreshAccessToken(
  region: EwelinkRegion,
  appId: string,
  refreshToken: string,
) {
  const host = getApiHost(region);
  const res = await fetch(`${host}/v2/user/refresh`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CK-Appid': appId,
    },
    body: JSON.stringify({ rt: refreshToken }),
  });

  const json = (await res.json()) as EwelinkResponse<{
    accessToken: string;
    refreshToken: string;
    atExpiredTime: number;
    rtExpiredTime: number;
  }>;

  if (json.error !== 0) {
    throw apiError(json, 'Refresh error');
  }

  return json.data;
}

export async function ewelinkFetch<T>(
  region: EwelinkRegion,
  appId: string,
  accessToken: string,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const host = getApiHost(region);
  const res = await fetch(`${host}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-CK-Appid': appId,
      'X-CK-Nonce': randomNonce(8),
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers as Record<string, string> | undefined),
    },
  });

  const json = (await res.json()) as EwelinkResponse<T>;

  if (json.error !== 0) {
    throw apiError(json, 'API error');
  }

  return json.data;
}
