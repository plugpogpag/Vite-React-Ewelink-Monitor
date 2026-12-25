import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import AboutPanel from '@/pages/options/AboutPanel';
import { RELEASE_NOTES } from '@/pages/options/releaseNotes';
import { renderWithProviders } from '@/test/render';

describe('AboutPanel', () => {
  it('lists each version newest first and tags the current one', () => {
    renderWithProviders(<AboutPanel />);

    expect(screen.getByText('ประวัติรุ่น')).toBeInTheDocument();
    expect(screen.getByText('ปัจจุบัน')).toBeInTheDocument();

    for (const note of RELEASE_NOTES) {
      expect(screen.getByText(note.title)).toBeInTheDocument();
      expect(screen.getByText(note.highlights[0])).toBeInTheDocument();
    }

    expect(screen.getByText(RELEASE_NOTES[0].highlights[0]).closest('ol')).not.toBeNull();

    const titles = RELEASE_NOTES.map((note) => screen.getByText(note.title));
    expect(titles[0].compareDocumentPosition(titles[1])).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
