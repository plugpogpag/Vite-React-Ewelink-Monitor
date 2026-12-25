import { useState } from 'react';
import { Spin } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStatusQuery } from '@/hooks/useAuthQuery';
import { queryKeys } from '@/hooks/queryKeys';
import { requestLoginFromBackground } from '@/utils/api';
import DashboardView from '@/pages/popup/DashboardView';
import LoginView from '@/pages/popup/LoginView';

export default function PopupApp() {
  const queryClient = useQueryClient();
  const { data: auth, isLoading } = useAuthStatusQuery();
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoginLoading(true);
    setLoginError(null);
    try {
      const res = await requestLoginFromBackground();
      if (!res?.ok) {
        throw new Error(res?.error || 'เข้าสู่ระบบไม่สำเร็จ');
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.all });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/message port closed|Extension context invalidated/i.test(msg)) {
        return;
      }
      setLoginError(msg || 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoginLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div
        style={{
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Spin size="large" />
      </div>
    );
  }

  if (!auth?.authenticated) {
    return (
      <LoginView onLogin={() => void handleLogin()} loading={loginLoading} error={loginError} />
    );
  }

  return (
    <DashboardView
      onLogin={() => void handleLogin()}
      loginLoading={loginLoading}
      loginError={loginError}
    />
  );
}
