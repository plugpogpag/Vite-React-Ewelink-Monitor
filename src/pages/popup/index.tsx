import { createRoot } from 'react-dom/client';
import '@/theme/dayjs';
import AntdProvider from '@/components/AntdProvider';
import ErrorBoundary from '@/components/ErrorBoundary';
import QueryProvider from '@/components/QueryProvider';
import PopupApp from '@/pages/popup/PopupApp';
import '@/pages/popup/index.css';

function init() {
  const rootContainer = document.querySelector('#__root');
  if (!rootContainer) throw new Error("Can't find Popup root element");
  const root = createRoot(rootContainer);
  root.render(
    <ErrorBoundary title="Popup เกิดข้อผิดพลาด">
      <QueryProvider>
        <AntdProvider>
          <PopupApp />
        </AntdProvider>
      </QueryProvider>
    </ErrorBoundary>,
  );
}

init();
