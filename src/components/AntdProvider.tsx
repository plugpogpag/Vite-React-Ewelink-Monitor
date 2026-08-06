import '@fontsource/noto-sans-thai/400.css';
import '@fontsource/noto-sans-thai/500.css';
import '@fontsource/noto-sans-thai/600.css';
import { ConfigProvider } from 'antd';
import thTH from 'antd/locale/th_TH';
import type { ReactNode } from 'react';
import { antdTheme } from '@/theme/theme';

export default function AntdProvider({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider locale={thTH} theme={antdTheme}>
      {children}
    </ConfigProvider>
  );
}
