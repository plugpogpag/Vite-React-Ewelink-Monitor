import { createRoot } from 'react-dom/client';
import '@/theme/dayjs';
import AntdProvider from '@/components/AntdProvider';
import ErrorBoundary from '@/components/ErrorBoundary';
import QueryProvider from '@/components/QueryProvider';
import Options from '@/pages/options/Options';
import '@/pages/options/index.css';

function init() {
  const rootContainer = document.querySelector('#__root');
  if (!rootContainer) throw new Error("Can't find Options root element");
  createRoot(rootContainer).render(
    <ErrorBoundary title="Options เกิดข้อผิดพลาด">
      <QueryProvider>
        <AntdProvider>
          <Options />
        </AntdProvider>
      </QueryProvider>
    </ErrorBoundary>,
  );
}

init();
