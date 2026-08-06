import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import DeviceSelector from '@/pages/billing/DeviceSelector';
import { renderWithProviders } from '@/test/render';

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

  it('shows message when no devices', () => {
    renderWithProviders(
      <DeviceSelector devices={[]} value={[]} onChange={() => undefined} />,
    );

    expect(screen.getByText('ยังไม่มีรายการอุปกรณ์')).toBeInTheDocument();
  });
});
