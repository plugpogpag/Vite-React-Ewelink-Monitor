import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button, Result } from 'antd';

type Props = {
  children: ReactNode;
  title?: string;
};

type State = {
  error: Error | null;
};

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  private handleRetry = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      const isChunkLoadError =
        /Failed to fetch dynamically imported module|Importing a module script failed/i.test(
          this.state.error.message,
        );

      return (
        <Result
          status="error"
          title={this.props.title ?? 'เกิดข้อผิดพลาด'}
          subTitle={
            isChunkLoadError
              ? 'โหลดโมดูลไม่สำเร็จ — กด Reload ที่ chrome://extensions แล้วรีเฟรชหน้านี้'
              : this.state.error.message
          }
          extra={
            <Button type="primary" onClick={isChunkLoadError ? () => location.reload() : this.handleRetry}>
              {isChunkLoadError ? 'รีเฟรชหน้า' : 'ลองอีกครั้ง'}
            </Button>
          }
        />
      );
    }

    return this.props.children;
  }
}
