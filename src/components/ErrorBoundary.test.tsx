import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ErrorBoundary from '@/components/ErrorBoundary';
import AntdProvider from '@/components/AntdProvider';

function Boom(): never {
  throw new Error('boom test');
}

describe('ErrorBoundary', () => {
  it('renders fallback and recovers after retry', async () => {
    const user = userEvent.setup();
    let shouldThrow = true;

    function MaybeBoom() {
      if (shouldThrow) throw new Error('boom test');
      return <div>recovered</div>;
    }

    render(
      <AntdProvider>
        <ErrorBoundary title="ทดสอบ error">
          <MaybeBoom />
        </ErrorBoundary>
      </AntdProvider>,
    );

    expect(screen.getByText('ทดสอบ error')).toBeInTheDocument();
    expect(screen.getByText('boom test')).toBeInTheDocument();

    shouldThrow = false;
    await user.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }));

    expect(screen.getByText('recovered')).toBeInTheDocument();
  });

  it('shows default title when not provided', () => {
    render(
      <AntdProvider>
        <ErrorBoundary>
          <Boom />
        </ErrorBoundary>
      </AntdProvider>,
    );

    expect(screen.getByText('เกิดข้อผิดพลาด')).toBeInTheDocument();
  });
});
