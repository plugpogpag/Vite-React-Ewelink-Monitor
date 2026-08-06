# MEA Billing (non-TOU) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เพิ่มระบบประมาณการค่าไฟรอบมิเตอร์จากหลาย POWCT รวมเป็นบิลเดียว ตามอัตรา กฟน. (ไม่รวม TOU) พร้อมรอบบิลแก้ได้, catch-up ใน Chrome extension, ประวัติรอบ, แสดง Ft ตามประเภท, และ Export PDF — ตาม [`product.md`](../../../product.md)

**Architecture:** Pure domain modules (cycle math, MEA calculator, Ft tables) แยกจาก UI; Chrome service worker ทำ alarm + catch-up; เก็บ BillingReport snapshot ใน `chrome.storage.local`; UI ใช้ Ant Design + TanStack Query ที่มีอยู่; PDF ระยะแรกใช้ print stylesheet (ไม่เพิ่ม dependency)

**Tech Stack:** React 19, TypeScript, Vite + @crxjs/vite-plugin, Ant Design 6, TanStack Query 5, dayjs, Vitest (เฉพาะ pure domain), Chrome MV3 (`alarms`, `storage`, `identity`)

## Global Constraints

- Source of truth ผลิตภัณฑ์: [`product.md`](../../../product.md) — TOU นอกขอบเขต
- รวม kWh ทุก POWCT ที่เลือก = บิลเดียว
- โซนเวลา: `Asia/Bangkok`
- ช่วงรอบ: half-open `[startAt, endAt)`
- Template เริ่มต้น: วัน 19 เวลา 15:40 → วัน 19 เดือนถัดไป เวลา 15:30 (แก้รายรอบได้)
- ไม่ scrape หน้า กฟน. เพื่อคำนวณอัตราฐาน — ตารางอัตราพลังงานใน repo; **Ft อย่างเดียว** พยายามดึงอัตโนมัติจาก กฟน. พร้อม fallback วางมือ (ดู Grill Q2)
- ระยะแรกรันใน extension เท่านั้น — **ไม่สร้าง** job-runner interface สำหรับ always-on จนกว่าจะมีเซิร์ฟเวอร์จริง (ponytail)
- ก่อน dev ต้องผ่าน **ponytail gate**; ตอน dev ใช้ vercel-react-best-practices + react-expert; มี code-review ก่อนและหลังจบงาน
- เงิน/หน่วย: ใช้ **decimal.js** ผ่าน `src/billing/money.ts` (`roundBaht`, `roundKwh`, `formatBaht`, `formatKwh`) — `ROUND_HALF_UP`

## Quality gates (บังคับ — ไม่ข้าม)

```text
writing-plans (เอกสารนี้)
    → grill (stress-test มติที่ยังคลุมเครือ)
    → shared understanding
    → ponytail gate (ตัดของเกินก่อนลงมือ)
    → DEV Phase N
         ├─ apply /vercel-react-best-practices + /react-expert ตอนเขียน UI/hooks
         └─ /code-review ตรวจก่อน merge เฟส (ถ้ามี PR)
    → หลังครบทุกเฟส: /code-review อีกรอบ
```

**ห้ามเริ่ม Task ใน Phase 1+ จนกว่า grill + ponytail gate ผ่าน**

## File map

ดู **Ponytail gate resolutions** ด้านล่างสำหรับรายการไฟล์ MVP จริง  
(ตารางยาวด้านล่างเดิมถูกแทนที่ด้วยรายการหลังตัด)

---

## Ponytail gate resolutions (full)

ตัดแล้วสำหรับ MVP (Phase 1–5 / Type 1.1+1.2 เท่านั้น):

| ตัด | เหตุผล | เพิ่มเมื่อ |
|-----|--------|-----------|
| `BillingJobRunner` interface / always-on seam | มีแค่ extension ตัวเดียว | มีเซิร์ฟเวอร์ค้างเครื่องจริง |
| `tariffs/types.ts` + `catalog.ts` แยกไฟล์ | MVP มีแค่ 1.1/1.2 | Phase 6 ขยายประเภท |
| `money.ts` แยกไฟล์ | ~~ตัดใน ponytail~~ → **ใช้แล้ว** (`decimal.js`) | — |
| `ft/table.ts` + `resolve.ts` แยก | รวมเป็น `ft.ts` (+ `fetchMea.ts`) | ไฟล์โตเกินอ่านง่าย |
| IndexedDB | `chrome.storage.local` พอ | snapshot ใหญ่จน storage ชนเพดาน |
| jspdf / PDF lib | `window.print()` | print ไม่พอความต้องการ |
| dayjs-timezone plugin | ใช้ offset `+07:00` ชัดเจน | ต้องรองรับโซนอื่น |
| กรอง POWCT อัตโนมัติ | ผู้ใช้ติ๊กเองแล้ว (Q3) | ถ้า list ยาวจนใช้ยาก |
| Phase 6 ในรอบ ship แรก | Grill Q4 | หลัง MVP นิ่ง |

ของที่ **เก็บไว้** (จำเป็น / ถูกขอแล้ว): Vitest สำหรับเงิน+cycle, Ft auto+manual fallback, ประวัติ+PDF, catch-up ใน background, สรุปใน popup

**File map หลังตัด (MVP):**

- `src/billing/types.ts`
- `src/billing/cycle.ts` (+ test)
- `src/billing/money.ts` (decimal.js: roundBaht, roundKwh, satangToBaht)
- `src/billing/calculator.ts` (+ rates 1.1/1.2, test)
- `src/billing/ft.ts` + `src/billing/fetchMeaFt.ts`
- `src/billing/aggregate.ts` (+ energy helpers ตาม spike)
- `src/billing/store.ts`
- `src/billing/catchup.ts` (เรียกจาก background โดยตรง)
- `src/billing/printReport.ts`
- UI: Options ตั้งค่าเต็ม + popup สรุป + history/detail ใน Options

- [x] Task 0.1 Grill — shared understanding
- [x] Task 0.2 Ponytail — ผ่านแล้ว (ผู้ใช้สั่งเริ่ม Phase 1)

## Phase 1 — Domain: cycle + Type 1.1/1.2 calculator + Ft display data

### Task 1.1: Add Vitest for pure modules

**Files:**
- Create: `vitest.config.ts`
- Modify: `package.json` (scripts `test`, dep `vitest`)

- [ ] **Step 1:** เพิ่ม script และ config

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: { environment: 'node' },
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
});
```

```json
"scripts": {
  "test": "vitest run",
  "test:watch": "vitest"
}
```

- [ ] **Step 2:** `npm install -D vitest` แล้ว `npm test` (ยังไม่มีเทส = ผ่านว่าง / หรือ skip จนกว่ามีไฟล์)
- [ ] **Step 3:** Commit `chore: add vitest for billing domain`

### Task 1.2: Billing types + cycle math

**Files:**
- Create: `src/billing/types.ts`
- Create: `src/billing/cycle.ts`
- Create: `src/billing/cycle.test.ts`

**Produces:**
- `buildDefaultCycle(anchor: Date, template: CycleTemplate): BillingCycle`
- `overlapsHalfOpen(start: number, end: number, t: number): boolean` — `start <= t < end`
- `nextCycleFromPrevious(prev: BillingCycle, template: CycleTemplate): BillingCycle`

- [ ] **Step 1:** Write failing tests for template Jan 19 15:40 → Feb 19 15:30 and next cycle Feb 19 15:40 → Mar 19 15:30 (Bangkok)

```ts
import { describe, expect, it } from 'vitest';
import { buildDefaultCycle, nextCycleFromPrevious } from './cycle';

describe('buildDefaultCycle', () => {
  it('builds Jan→Feb window in Asia/Bangkok', () => {
    const cycle = buildDefaultCycle(
      { year: 2026, month: 1 }, // month 1 = January
      { dayOfMonth: 19, startHour: 15, startMinute: 40, endHour: 15, endMinute: 30 },
    );
    expect(cycle.startAt).toBe(/* ms for 2026-01-19T15:40:00+07:00 */);
    expect(cycle.endAt).toBe(/* ms for 2026-02-19T15:30:00+07:00 */);
  });
});
```

- [ ] **Step 2:** Run `npm test -- src/billing/cycle.test.ts` — expect FAIL
- [ ] **Step 3:** Implement `cycle.ts` with dayjs + timezone (`Asia/Bangkok`) — ใช้ dayjs ที่มีอยู่แล้ว; ถ้ายังไม่มี plugin timezone ให้ใช้ offset +07:00 แบบชัดเจนโดยไม่เพิ่ม dep (ponytail)
- [ ] **Step 4:** Tests PASS
- [ ] **Step 5:** Commit `feat(billing): cycle template half-open windows`

### Task 1.3: Type 1.1 / 1.2 calculator + Ft resolve

**Files:**
- Create: `src/billing/money.ts`
- Create: `src/billing/tariffs/rates-type1.ts`
- Create: `src/billing/ft/table.ts` (ค่า Ft ตัวอย่าง + โครงสร้าง; อัปเดตจาก กฟน. ได้)
- Create: `src/billing/ft/resolve.ts`
- Create: `src/billing/calculator.ts`
- Create: `src/billing/calculator.test.ts`

**Produces:**
- `calculateBill({ tariffId: '1.1' | '1.2'; kWh: number; ftBahtPerKwh: number; demandKw?: number }): BillBreakdown`
- Breakdown รวม: energyLines[], serviceCharge, energySubtotal, baseTotal, ftCharge, vat, grandTotal, ftBahtPerKwh, tariffId

- [ ] **Step 1:** Failing test — Type 1.1 ที่ 120 kWh + Ft ที่รู้จัก ต้องได้ energy ตามขั้น + service 8.19 + Ft + VAT 7%

```ts
it('calculates type 1.1 progressive for 120 kWh', () => {
  const bill = calculateBill({
    tariffId: '1.1',
    kWh: 120,
    ftBahtPerKwh: 0.2,
  });
  expect(bill.energyLines.length).toBeGreaterThan(3);
  expect(bill.serviceCharge).toBe(8.19);
  expect(bill.vat).toBe(roundBaht((bill.baseTotal + bill.ftCharge) * 0.07));
  expect(bill.grandTotal).toBe(roundBaht(bill.baseTotal + bill.ftCharge + bill.vat));
});
```

- [ ] **Step 2:** Implement rates จากตาราง กฟน. Type 1.1 / 1.2 (ค่าใน `rates-type1.ts` คัดลอกจากเอกสารอัตราปัจจุบันตอน implement — อย่า hardcode ผิดยุค)
- [ ] **Step 3:** `getFtForTariff('1.1', '2026-07')` อ่านจาก table; UI จะเรียกตัวนี้เพื่อ **แสดง Ft**
- [ ] **Step 4:** Tests PASS + commit `feat(billing): MEA type 1.1/1.2 calculator and Ft resolve`

**Acceptance Phase 1:** `npm test` เขียวสำหรับ cycle + Type 1.1/1.2 + Ft resolve; ยังไม่มี UI บิลก็ได้

---

## Phase 2 — Storage + Billing profile UI (เลือกประเภท + แสดง Ft + ตั้งรอบ)

### Task 2.1: billing store

**Files:**
- Create: `src/billing/store.ts`
- Modify: `src/utils/storage.ts` (keys ร่วมถ้าจำเป็น — อย่าผสม token กับ billing)

**Produces:**
- `getBillingProfile()` / `setBillingProfile(profile)`
- `listCycles()` / `upsertCycle(cycle)`
- `getReport(cycleId)` / `saveReport(report)`

Profile fields: `deviceIds: string[]`, `tariffId`, `ftMonthKey`, `template`, `demandKwManual?: number`

- [ ] Implement + มือทดสอบใน Options/console ของ extension
- [ ] Commit `feat(billing): persist profile cycles reports`

### Task 2.2: Billing settings UI

**Files:**
- Create: `src/pages/billing/BillingSettings.tsx` (ใน Options)
- Create: `src/pages/billing/BillingPopupSummary.tsx` (สรุปรอบปัจจุบันใน popup + ลิงก์ประวัติ/PDF)
- Modify: `src/pages/options/Options.tsx` — แท็บ/ส่วนตั้งค่าบิล
- Modify: `src/pages/popup/PopupApp.tsx` — แสดงสรุปรอบ + ทางลัด (Grill Q5)
- Modify: `manifest.json` permissions ถ้าต้องเพิ่ม `alarms` และ host `mea.or.th` สำหรับดึง Ft

UI ต้องแสดงทันทีเมื่อเลือกประเภท:
- ชื่อประเภท
- **Ft ของประเภทนั้น** (บาทหรือสตางค์/หน่วย) + เดือน Ft
- รายการอุปกรณ์ทั้งหมดให้ติ๊กเอง (Grill Q3) — ไม่บังคับกรองเฉพาะ POWCT
- แก้ template + แก้ `startAt`/`endAt` ของรอบปัจจุบัน
- สถานะ Ft: `auto` (ดึงจาก กฟน. สำเร็จ) หรือ `manual-fallback` (วางมือเพราะ auto พัง)
Constraints ตอนเขียน UI:
- Direct imports (ไม่ barrel) ตาม vercel `bundle-barrel-imports`
- Derive Ft label ตอน render จาก `getFtForTariff` — ไม่เก็บซ้ำใน state โดยไม่จำเป็น (`rerender-derived-state-no-effect`)

- [ ] Commit `feat(billing): settings UI with Ft for selected tariff`

**Acceptance Phase 2:** ผู้ใช้บันทึก profile + เห็น Ft ตามประเภทได้โดยไม่ต้องคำนวณบิลจริง

---

## Phase 3 — Energy history + aggregate

### Task 3.1: Spike ยืนยัน API ของ POWCT (ทำก่อนเขียน aggregate จริง)

- [ ] ใช้บัญชีจริง / docs CoolKit ยืนยันว่าได้ข้อมูลช่วง `[start, end)` ระดับใด (รายชั่วโมง vs รายวัน `hundredDaysKwh`)
- [ ] อัปเดต `product.md` + ส่วน Grill resolutions ถ้าต้องเปลี่ยนวิธีตัดขอบวัน
- [ ] เลือก adapter เดียวใน `fetchHistory.ts`

### Task 3.2: Fetch + sum

**Files:**
- Create: `src/billing/energy/fetchHistory.ts`
- Create: `src/billing/energy/parseHundredDays.ts` (ถ้าใช้ daily)
- Create: `src/billing/aggregate.ts`
- Create: `src/billing/aggregate.test.ts`
- Modify: `src/utils/api.ts` หรือ `ewelink.ts` — เพิ่มคำสั่ง device ที่จำเป็น

**Produces:**
- `aggregateEnergy(deviceIds, startAt, endAt): Promise<{ perDevice: {deviceId, kWh}[]; totalKWh: number }>`
- Throttle ระหว่าง device (เช่น delay 300–500ms) เพื่อลด rate limit

- [ ] Unit test parse/sum ด้วย fixture hex หรือ hourly array
- [ ] Manual: รวม 2 เครื่องในช่วงสั้นแล้วเทียบกับแอป eWeLink โดยประมาณ
- [ ] Commit `feat(billing): aggregate POWCT energy for cycle window`

**Acceptance Phase 3:** ได้ `totalKWh` จากหลายเครื่องในช่วงรอบที่เลือก

---

## Phase 4 — Jobs: alarm + catch-up

### Task 4.1: Job runner interface + extension impl

**Files:**
- Create: `src/billing/jobs/runner.ts`
- Create: `src/billing/jobs/catchup.ts`
- Modify: `src/pages/background/index.ts`
- Modify: `manifest.json` — `"permissions": [..., "alarms"]`

Flow:
1. On SW start → `catchupPendingCycles()`
2. `chrome.alarms.create` สำหรับ `endAt` ของรอบปัจจุบัน
3. On alarm / catch-up → aggregate → `calculateBill` → `saveReport` → mark cycle `completed` หรือ `failed`

- [ ] Simulate: ตั้งรอบ `endAt` ในอดีต → เปิด extension → ได้ report
- [ ] Commit `feat(billing): alarms and catch-up job runner`

**Acceptance Phase 4:** เครื่องปิดแล้วเปิดทีหลัง ยังคำนวณรอบค้างได้

---

## Phase 5 — History UI + PDF

### Task 5.1: History list + detail

**Files:**
- Create: `src/pages/billing/BillingHistory.tsx`
- Create: `src/pages/billing/BillingDetail.tsx`

แสดง: สถานะ, ช่วงเวลา, total kWh, grandTotal, Ft ที่ใช้, แตกยอด  
ปุ่ม Export PDF บนรายละเอียดรอบ `completed`

### Task 5.2: PDF via print

**Files:**
- Create: `src/billing/pdf/printReport.ts`
- Create: `src/pages/billing/print.html` + `PrintReportApp.tsx` (หน้าบางๆ สำหรับพิมพ์)

เนื้อหาตาม `product.md` §7.2 รวม disclaimer

- [ ] ไม่เพิ่ม `jspdf` ในเฟสนี้ (ponytail) — ใช้ `window.print()`
- [ ] Commit `feat(billing): history and print PDF from snapshot`

**Acceptance Phase 5:** เปิดรอบเก่า + พิมพ์/บันทึก PDF ได้  
**MVP ship gate (Grill Q4):** Phase 1–5 ครบด้วย Type 1.1/1.2 = ใช้จริงได้; Phase 6 ทำหลังจากนี้

---

## Phase 6 — ขยายประเภทมิเตอร์ที่เหลือ (non-TOU)

### Task 6.1: Catalog + calculators ต่อประเภท

เรียงตามความถี่ใช้จริงหลัง Type 1:
1. Type 2 normal (non-TOU)
2. Type 8 temporary (สูตรเรียบ)
3. Type 6 / 7 ตามตาราง
4. Type 3–5 ที่ต้อง Demand — ใส่ `demandKw` จาก manual/max power + หมายเหตุประมาณการใน PDF

แต่ละ subtype:
- เพิ่ม rates file + tests เทียบตัวอย่างจากหน้า กฟน.
- ผูก Ft key ใน `ft/table.ts`
- โชว์ใน selector (ตัด TOU ออกจาก catalog)

- [x] Commit ทีละกลุ่ม `feat(billing): add MEA type N non-TOU rates`

**Acceptance Phase 6:** เลือกได้ทุกประเภท non-TOU ที่ catalog ประกาศ; TOU ไม่ปรากฏใน UI

---

## Out of scope (ยืนยันซ้ำ)

- TOU / On–Off Peak
- Always-on server
- ส่วนลดนโยบายรัฐ
- Relay control ของ POWCT
- Scraping เว็บ กฟน.

## Grill resolutions

| # | มติ |
|---|-----|
| Q1 | ถ้าประวัติได้แค่รายวัน: **สัดส่วนชั่วโมง** วันแรก/วันสุดท้ายตาม `[startAt, endAt)` + disclaimer ใน PDF; ถ้าระดับชั่วโมงใช้ได้ให้ใช้ชั่วโมงก่อน |
| Q2 | **Ft:** พยายามดึงจาก กฟน. อัตโนมัติเป็นหลัก (B); ถ้าพัง → fallback วาง/แก้มือใน Options (C) จนกว่า B จะใช้ได้ใหม่; เก็บค่าที่ดึง/วางล่าสุดใน storage เพื่อคำนวณต่อได้ |
| Q3 | **เลือกอุปกรณ์:** ผู้ใช้ติ๊กเองจากรายการอุปกรณ์ในบัญชีทั้งหมด (ไม่บังคับกรองเฉพาะ POWCT) |
| Q4 | **MVP รอบแรก:** Type **1.1 + 1.2** ครบ flow (รอบ→หน่วย→คำนวณ→ประวัติ→PDF + Ft auto/fallback); Phase 6 ค่อยขยายประเภทอื่น |
| Q5 | **UI:** Options = ตั้งค่าบิลเต็ม; **popup = สรุปรอบปัจจุบัน** + ทางลัด PDF / ประวัติย่อ |
## Spec coverage checklist

| product.md | Phase |
|------------|-------|
| รวมหลาย POWCT เป็นบิลเดียว | 3 |
| เลือกประเภท non-TOU | 2, 6 |
| แสดง Ft ตามประเภท | 1.3, 2.2 |
| Template + แก้รายรอบ | 1.2, 2.2 |
| Catch-up เมื่อเครื่อง/เน็ตกลับมา | 4 |
| ประวัติรอบ + PDF | 5 |
| สูตร ฐาน+Ft+VAT | 1.3 |
| ไม่ทำ TOU | catalog filter |
| Quality gates | Phase 0 + Global Constraints |
