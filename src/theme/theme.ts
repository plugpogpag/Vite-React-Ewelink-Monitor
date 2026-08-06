import type { ThemeConfig } from 'antd';

/** MegaMan.EXE palette — see design.md */
export const tokens = {
  brand: {
    primary: '#1A3E8C',
    primaryMid: '#2E5CB8',
    highlight: '#4FC3F7',
    accent: '#FFC107',
    emphasis: '#E53935',
    success: '#0D9F6E',
    slate900: '#111827',
    slate700: '#334155',
    slate500: '#64748B',
  },
  bg: '#F0F0F0',
  surface: '#FFFFFF',
  border: '#C5D0E6',
  text: '#111827',
  radius: 8,
  space: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
} as const;

export const FONT_STACK =
  `"Noto Sans Thai", "Chakra Petch", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif`;

export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: tokens.brand.primary,
    colorLink: tokens.brand.highlight,
    colorInfo: tokens.brand.highlight,
    colorSuccess: tokens.brand.success,
    colorWarning: tokens.brand.accent,
    colorError: tokens.brand.emphasis,
    colorTextBase: tokens.text,
    colorBgLayout: tokens.bg,
    colorBgContainer: tokens.surface,
    colorBorder: tokens.border,
    borderRadius: tokens.radius,
    fontFamily: FONT_STACK,
  },
  components: {
    Button: {
      colorPrimary: tokens.brand.primary,
      colorPrimaryHover: tokens.brand.primaryMid,
      colorPrimaryActive: '#153272',
      primaryShadow: `0 2px 0 rgba(79, 195, 247, 0.25)`,
    },
    Layout: {
      headerBg: tokens.brand.primary,
      bodyBg: tokens.bg,
    },
    Card: {
      headerBg: tokens.surface,
    },
    Tag: {
      defaultBg: '#E8EEF8',
    },
  },
};
