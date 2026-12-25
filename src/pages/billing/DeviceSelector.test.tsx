import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import DeviceSelector from '@/pages/billing/DeviceSelector';
import { renderWithProviders } from '@/test/render';

afterEach(cleanup);

describe('DeviceSelector', () => {
  it('renders device options and empty hint', () => {
    renderWithProviders(
      <DeviceSelector
        devices={[
          { id: 'dev-1', name: 'POWCT ห้องนั่งเล่น' },
          { id: 'dev-2', name: 'POWCT ครัว' },
        ]}
        value={['dev-1']}
        onChange={() => undefined}
      />,
    );

    expect(screen.getByText('อุปกรณ์ที่รวมในบิล')).toBeInTheDocument();
    expect(screen.getByText('POWCT ห้องนั่งเล่น')).toBeInTheDocument();
    expect(screen.getByText('POWCT ครัว')).toBeInTheDocument();
  });

  it('blocks ticking a switch but lets an already ticked one be removed', () => {
    const onChange = vi.fn();
    renderWithProviders(
      <DeviceSelector
        devices={[
          { id: 'm', name: 'POWCT', isMeter: true },
          { id: 's1', name: 'สวิตช์ใหม่' },
          { id: 's2', name: 'สวิตช์เดิม' },
        ]}
        value={['m', 's2']}
        onChange={onChange}
      />,
    );

    expect(screen.getByRole('checkbox', { name: /POWCT/ })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: /สวิตช์ใหม่/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /สวิตช์เดิม/ }));
    expect(onChange).toHaveBeenCalledWith(['m']);
  });

  it('shows message when no devices', () => {
    renderWithProviders(
      <DeviceSelector devices={[]} value={[]} onChange={() => undefined} />,
    );

    expect(screen.getByText('ยังไม่มีรายการอุปกรณ์')).toBeInTheDocument();
  });
});
