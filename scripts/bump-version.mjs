// ขึ้นเวอร์ชันและเขียนสรุปรุ่นในแท็บ "เกี่ยวกับ" ด้วยคำสั่งเดียว
//   npm run bump minor "หัวข้อรุ่น" "สิ่งที่เปลี่ยนข้อ 1" "ข้อ 2"
// ถ้าเวอร์ชันนี้ยังไม่ได้เข้า main จะเติมข้อใหม่ลงในรุ่นเดิม ไม่ขึ้นเลขซ้ำ
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const LEVELS = ['major', 'minor', 'patch'];
const NOTES = 'src/pages/options/releaseNotes.ts';

/** เวอร์ชันถัดไป นับจากรุ่นใน main — คืนรุ่นปัจจุบันถ้าขึ้นไว้พอแล้ว */
export function nextVersion(released, current, level) {
  const at = LEVELS.indexOf(level);
  const target = released.split('.').map((n, i) => (i < at ? +n : i === at ? +n + 1 : 0));
  const now = current.split('.').map(Number);
  const diff = now.map((n, i) => n - target[i]).find((n) => n !== 0) ?? 0;
  return diff >= 0 ? current : target.join('.');
}

const quote = (text) => `'${text.replaceAll('\\', '\\\\').replaceAll("'", "\\'").replace(/\s+/g, ' ')}'`;

/** source ต้องใช้ขึ้นบรรทัดแบบ \n */
export function editNotes(source, { released, version, title, highlights }) {
  const items = highlights
    .map(quote)
    .filter((item) => !source.includes(item))
    .map((item) => `      ${item},\n`)
    .join('');
  const newest = /version: '([\d.]+)'/.exec(source)?.[1];
  if (!newest) throw new Error(`อ่าน ${NOTES} ไม่ได้`);

  // รุ่นบนสุดยังไม่ออก: เติมข้อใหม่ และเปลี่ยนเลขถ้าขยับจาก patch เป็น minor
  if (newest !== released) {
    return source
      .replace(`version: '${newest}'`, `version: '${version}'`)
      .replace('\n    ],\n', () => `\n${items}    ],\n`);
  }
  if (source.includes(`title: ${quote(title)},`)) throw new Error(`หัวข้อ "${title}" ซ้ำกับรุ่นเก่า`);
  return source.replace(
    'ReleaseNote[] = [\n',
    (start) =>
      `${start}  {\n    version: '${version}',\n    title: ${quote(title)},\n    highlights: [\n${items}    ],\n  },\n`,
  );
}

function main([level, title, ...highlights]) {
  if (!LEVELS.includes(level) || !title?.trim() || !highlights.some((h) => h.trim())) {
    throw new Error(
      'วิธีใช้: npm run bump <patch|minor|major> "หัวข้อรุ่น" "สิ่งที่เปลี่ยน" ["ข้อถัดไป" ...]\n' +
        '  patch = แก้บั๊ก · minor = มีของใหม่ · major = ของเดิมใช้ต่อไม่ได้',
    );
  }
  const released = JSON.parse(
    execFileSync('git', ['show', 'main:package.json'], { encoding: 'utf8' }),
  ).version;
  const current = JSON.parse(readFileSync('package.json', 'utf8')).version;
  const version = nextVersion(released, current, level);

  const edits = {
    'package.json': (s) => s.replace(`"version": "${current}"`, `"version": "${version}"`),
    'package-lock.json': (s) => {
      const lock = JSON.parse(s);
      lock.version = version;
      lock.packages[''].version = version;
      return `${JSON.stringify(lock, null, 2)}\n`;
    },
    'README.md': (s) => s.replace(/(เวอร์ชัน \*\*)[\d.]+/, `$1${version}`),
    'product.md': (s) => s.replace(/(\| เวอร์ชัน \| )[\d.]+/, `$1${version}`),
    [NOTES]: (s) =>
      editNotes(s, { released, version, title, highlights: highlights.filter((h) => h.trim()) }),
  };
  // คำนวณให้ครบก่อนเขียน จะได้ไม่แก้ค้างครึ่งทาง
  const results = Object.entries(edits).map(([file, edit]) => {
    const raw = readFileSync(file, 'utf8');
    const out = edit(raw.replaceAll('\r\n', '\n'));
    if (!out.includes(version)) throw new Error(`ใส่เวอร์ชันใน ${file} ไม่ได้`);
    return [file, raw.includes('\r\n') ? out.replaceAll('\n', '\r\n') : out];
  });
  for (const [file, out] of results) writeFileSync(file, out);

  console.log(
    version === current
      ? `รุ่น ${version} ยังไม่ได้เข้า main — เติมสรุปลงในรุ่นเดิม`
      : `ขึ้นเวอร์ชัน ${current} → ${version}`,
  );
  console.log('ต่อไป: npm run build แล้ว reload ส่วนขยายที่ chrome://extensions');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
