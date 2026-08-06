import type { EwelinkRegion } from '@/utils/ewelink';

export type AppConfig = {
  appId: string;
  appSecret: string;
  region: EwelinkRegion;
};

export type TokenData = {
  accessToken: string;
  refreshToken: string;
  atExpiredTime: number;
  rtExpiredTime: number;
  region: EwelinkRegion;
};

const CONFIG_KEY = 'ewelink_config';
const TOKENS_KEY = 'ewelink_tokens';

export async function getAppConfig(): Promise<AppConfig | null> {
  const result = await chrome.storage.local.get(CONFIG_KEY);
  const config = result[CONFIG_KEY] as AppConfig | undefined;
  if (!config?.appId || !config?.appSecret) return null;
  return {
    appId: config.appId,
    appSecret: config.appSecret,
    region: config.region ?? 'as',
  };
}

export async function setAppConfig(config: AppConfig): Promise<void> {
  await chrome.storage.local.set({ [CONFIG_KEY]: config });
}

export async function getTokens(): Promise<TokenData | null> {
  const result = await chrome.storage.local.get(TOKENS_KEY);
  return (result[TOKENS_KEY] as TokenData | undefined) ?? null;
}

export async function setTokens(data: TokenData): Promise<void> {
  await chrome.storage.local.set({ [TOKENS_KEY]: data });
}

export async function clearTokens(): Promise<void> {
  await chrome.storage.local.remove(TOKENS_KEY);
}

export async function isAuthenticated(): Promise<boolean> {
  const tokens = await getTokens();
  if (!tokens) return false;
  return Date.now() < tokens.rtExpiredTime;
}
