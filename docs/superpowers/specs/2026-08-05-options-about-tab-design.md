# Design: Options About tab (v1.0.0 highlights)

**Date:** 2026-08-05  
**Status:** Approved + implemented (2026-08-05)  
**Scope:** Options page only

## Problem

Users need a place to see what the current extension version includes. The project is starting at **1.0.0** and should surface user-facing highlights in Thai.

## Goals

- Add a static **เกี่ยวกับ** tab on the Options page.
- Show current version from `chrome.runtime.getManifest().version`.
- Show concise Thai highlights for v1.0.0.

## Non-goals

- Multi-version changelog history UI
- Auto "What's new" after update
- Popup version badge / deep link
- Redesign of Options visual language

## Design

### Placement

Extend `OptionsTab` with `'about'` and add a Tabs item labeled `เกี่ยวกับ`.

### Content

Data module `src/pages/options/releaseNotes.ts`:

```ts
export type ReleaseNote = {
  version: string;
  title: string;
  highlights: string[];
};

export const CURRENT_RELEASE: ReleaseNote = {
  version: '1.0.0',
  title: 'รุ่นแรก',
  highlights: [
    // Thai user-facing bullets — realtime devices, MEA billing summary, energy import, daily kWh history, options setup
  ],
};
```

UI shows `CURRENT_RELEASE` when it matches manifest version (or always show `CURRENT_RELEASE` as the notes for the shipping baseline). Prefer displaying **manifest version** as the source of truth for the Tag, and notes from `CURRENT_RELEASE` for copy.

Suggested highlights (Thai) — keep in sync with `src/pages/options/releaseNotes.ts` / `product.md` v1.0.0:

1. แดชบอร์ดอุปกรณ์เรียลไทม์ — สถานะ สวิตช์ มิเตอร์  
2. อัปเดตค่าวัดใช้ `d_seq` กันซ้ำบนการ์ดอุปกรณ์  
3. แท็บ Monitor — ทราฟฟิก WebSocket ดิบ + ไฮไลต์ `d_seq` ซ้ำ  
4. ประมาณการบิล กฟน. non-TOU + Ft + ประวัติรอบ + PDF  
5. สรุปบิลใน popup / ตั้งค่าใน Options  
6. ประวัติพลังงานรายวัน–ชั่วโมง กราฟ/heatmap + นำเข้า eWeLink  

### UI

- Preserve Ant Design + existing `tokens` / Options layout (max-width shell already used).
- Header: app name + version Tag
- Short paragraph intro
- Bullet list of highlights (Typography or List)

### Files

| File | Change |
|------|--------|
| `src/pages/options/optionsTabs.ts` | add `'about'` |
| `src/pages/options/releaseNotes.ts` | create notes data |
| `src/pages/options/AboutPanel.tsx` | create panel |
| `src/pages/options/Options.tsx` | register tab + render panel |

## Success criteria

- Options has an About tab visible in Thai.
- Version Tag reflects built extension version (1.0.0 after rebuild).
- Copy describes user-facing v1.0.0 capabilities without internal REST/WS jargon overload.
