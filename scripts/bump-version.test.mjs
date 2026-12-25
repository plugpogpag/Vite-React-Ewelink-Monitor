import { expect, it } from 'vitest';
import { editNotes, nextVersion } from './bump-version.mjs';

it('counts from the released version, once per release', () => {
  expect(nextVersion('1.2.3', '1.2.3', 'patch')).toBe('1.2.4');
  expect(nextVersion('1.2.3', '1.2.3', 'minor')).toBe('1.3.0');
  expect(nextVersion('1.2.3', '1.2.3', 'major')).toBe('2.0.0');
  expect(nextVersion('1.2.3', '1.3.0', 'patch')).toBe('1.3.0');
  expect(nextVersion('1.2.3', '1.3.0', 'minor')).toBe('1.3.0');
  expect(nextVersion('1.2.3', '1.2.4', 'minor')).toBe('1.3.0');
  expect(nextVersion('1.9.0', '1.10.0', 'minor')).toBe('1.10.0');
});

const source = `export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '1.0.0',
    title: 'รุ่นแรก',
    highlights: [
      'ข้อเดิม',
    ],
  },
];
`;
const note = { released: '1.0.0', version: '1.0.1', title: "it's $& new", highlights: ['ข้อ 1'] };

it('adds a new release on top, then appends to it until it ships', () => {
  const first = editNotes(source, note);
  expect(first.indexOf("version: '1.0.1'")).toBeLessThan(first.indexOf("version: '1.0.0'"));
  expect(first).toContain("title: 'it\\'s $& new',");

  const second = editNotes(first, { ...note, version: '1.1.0', highlights: ['ข้อ 1', 'ข้อ 2'] });
  expect(second).toBe(
    first.replace("'1.0.1'", "'1.1.0'").replace("      'ข้อ 1',\n", "      'ข้อ 1',\n      'ข้อ 2',\n"),
  );
});

it('refuses a title that an older release already uses', () => {
  expect(() => editNotes(source, { ...note, title: 'รุ่นแรก' })).toThrow('ซ้ำ');
});
