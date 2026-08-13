# Design System — eWeLink Monitor (MegaMan.EXE Theme)

เอกสารอ้างอิง UI/UX สำหรับ Chrome extension **eWeLink Monitor** v1.1.0  
ธีมสีจาก MegaMan.EXE (Mega Man Battle Network / Rockman.EXE) — ใช้กับ popup, Options, และหน้าพิมพ์ PDF

| รายการ | ค่า |
|--------|-----|
| ผลิตภัณฑ์ | eWeLink Monitor — มอนิเตอร์อุปกรณ์ eWeLink + ประมาณการค่าไฟรอบมิเตอร์ |
| ความหนาแน่น | Dense / dashboard (spacing 4–24px) |
| Motion | Micro-interactions 150–300ms; เคารพ `prefers-reduced-motion` |
| Implementation | `src/theme/theme.ts`, Ant Design 6, Tailwind CSS 4, **decimal.js** (billing) |
| Transport UI (1.1.0) | Segmented ออโต / cloud / LAN บน popup และ Options → แท็บ LAN (token สีเดิม) |

รายละเอียดผลิตภัณฑ์: [`product.md`](product.md)  
Index สั้นสำหรับ agent: [`design-system/ewelink-monitor/MASTER.md`](design-system/ewelink-monitor/MASTER.md) (ชี้กลับมาที่เอกสารนี้)

---

## 1. Color Palette

### 1.1 Brand (MegaMan.EXE)

| Name | Hex | Token (`tokens.brand`) | Usage |
|------|-----|------------------------|-------|
| Deep Blue | `#1A3E8C` | `primary` | Header, nav, primary buttons, section titles |
| Mid Blue | `#2E5CB8` | `primaryMid` | Gradient mid-tone, hover on primary |
| Cyan Highlight | `#4FC3F7` | `highlight` | Links, focus ring, glow, brand label |
| Gold Accent | `#FFC107` | `accent` | Header underline, badges, Monitor `d_seq` ซ้ำ highlight |
| Red Gem | `#E53935` | `emphasis` | Destructive / logout / critical alerts (ใช้น้อย) |
| Success Green | `#0D9F6E` | `success` | Online status, live indicator |

### 1.2 Neutrals & Surfaces

| Name | Hex | Token | Usage |
|------|-----|-------|-------|
| Off-White | `#F0F0F0` | `bg` | Page background |
| Card White | `#FFFFFF` | `surface` | Cards, elevated panels |
| Border Blue-Gray | `#C5D0E6` | `border` | Card borders, dividers |
| Text | `#111827` | `text` | Body text |
| Slate 700 | `#334155` | `brand.slate700` | Secondary emphasis |
| Slate 500 | `#64748B` | `brand.slate500` | Muted / secondary text |

### 1.3 CSS Variables

ใช้ใน `src/pages/popup/index.css` และ `src/pages/options/index.css`:

```css
:root {
  --color-primary: #1a3e8c;
  --color-primary-mid: #2e5cb8;
  --color-highlight: #4fc3f7;
  --color-accent: #ffc107;
  --color-emphasis: #e53935;
  --color-surface: #f0f0f0;
}
```

### 1.4 Background Atmosphere

อย่าใช้พื้นเรียบสีเดียว — ใส่ radial wash โทน cyan/blue:

```css
/* Popup */
background:
  radial-gradient(ellipse 80% 50% at 100% 0%, rgba(79, 195, 247, 0.18), transparent 55%),
  radial-gradient(ellipse 60% 40% at 0% 100%, rgba(26, 62, 140, 0.12), transparent 50%),
  var(--color-surface);
```

---

## 2. Typography

| Role | Font | Notes |
|------|------|-------|
| UI / Body (Thai-first) | **Noto Sans Thai** | โหลดผ่าน `@fontsource/noto-sans-thai` |
| Display (optional EN) | **Chakra Petch** | ชื่อแบรนด์ / label เล็ก |
| Fallback | system UI stack | `-apple-system`, `Segoe UI`, Roboto |

```ts
// src/theme/theme.ts
export const FONT_STACK =
  `"Noto Sans Thai", "Chakra Petch", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif`;
```

**กฎ**
- ข้อความ UI ภาษาไทยเป็นหลัก — ใช้ฟอนต์เดียวกับ Ant Design `fontFamily`
- วันที่ใน UI บิล: ปี พ.ศ. ผ่าน `formatMonthKeyBE` / `formatBangkokRange` (dayjs + Buddhist Era)
- หน้าพิมพ์ PDF: Noto Sans Thai 400/600

---

## 3. Spacing & Shape

จาก `tokens` ใน `src/theme/theme.ts`:

| Token | px | Typical use |
|-------|-----|-------------|
| `space.xs` | 4 | Tight inline gaps |
| `space.sm` | 8 | Tag padding, icon gaps |
| `space.md` | 12 | Card body (compact), form gaps |
| `space.lg` | 16 | Content padding, section spacing |
| `space.xl` | 24 | Options page sections |
| `radius` | 8 | Cards, buttons, inputs (Ant Design `borderRadius`) |

Logo / app icon: `border-radius` 10–12px, cyan ring `box-shadow: 0 0 0 1px rgba(79,195,247,0.45)`

---

## 4. Effects & Interaction

| Effect | Value |
|--------|-------|
| Focus visible | `outline: 2px solid #4FC3F7; outline-offset: 2px` |
| Logo glow | `0 0 16px rgba(79, 195, 247, 0.45)` |
| Header gradient | `linear-gradient(120deg, #1A3E8C 0%, #2E5CB8 70%, #4FC3F7 160%)` |
| Header accent bar | `border-bottom: 3px solid #FFC107` |
| Primary button shadow | `0 2px 0 rgba(79, 195, 247, 0.25)` |
| Online badge | `success` green Tag |
| Offline badge | muted gray Tag |

**Ant Design mapping** (`antdTheme`):

- `colorPrimary` → Deep Blue
- `colorLink` / `colorInfo` → Cyan Highlight
- `colorWarning` → Gold Accent
- `colorError` → Red Gem
- `colorSuccess` → Success Green

---

## 5. Extension Surfaces

### 5.1 Popup (`560×600`)

- Entry: `src/pages/popup/PopupApp.tsx`
- Layout: `AppShell` + device grid + `BillingPopupSummary`
- Header: gradient + logo + title + actions (refresh, settings, logout)
- Content: scrollable `padding: 16px`
- Empty state: centered login CTA + logo glow

**Billing summary card (popup)**
- `Card size="small"`, `borderColor: tokens.border`, body padding 12px
- Title สี `tokens.brand.primary`
- ปุ่ม `size="small"`: ตั้งค่าบิล → Options; ประวัติ/PDF → Options + scroll flag

### 5.2 Options (full tab)

- Entry: `src/pages/options/Options.tsx`
- Max width ~640px, centered, padding 32px
- ส่วนบน: logo 48px + brand label (cyan) + title (primary)
- แบ่งเป็น Cards: OAuth config, Billing settings (`BillingSettings`), History (`BillingHistory`)

**Billing settings**
- `DeviceSelector` — checkbox รายการอุปกรณ์ทั้งหมด
- `TariffSelector` — Select + search
- `FtSettingsPanel` — แสดง Ft ตามประเภท + ปุ่ม refresh / manual override
- `CycleTemplateForm` — วัน/เวลา template + แก้รอบปัจจุบัน
- `DemandInput` — แสดงเมื่อ tariff ต้องการ Demand
- `BillingActions` — สรุป + ปุ่มคำนวณรอบ

**ประวัติรอบ**
- List + Tag สถานะ (`pending` processing / `completed` success / `failed` error)
- รายละเอียดรอบ + ปุ่ม PDF (`FilePdfOutlined`)

### 5.3 Print / PDF

- Entry: `src/pages/billing/print.tsx`
- Max width 800px, padding 24px, พื้นหลังขาว
- ปุ่ม "พิมพ์ / บันทึก PDF" → `window.print()`
- Table แบบ `size="small"` สำหรับหน่วยต่ออุปกรณ์
- Disclaimer ท้ายรายงาน (ประมาณการ, ไม่ใช่ใบ กฟน., prorate รายวัน)

---

## 6. Components

### 6.1 AppShell

`src/components/AppShell.tsx` — header มาตรฐานทุกหน้าใน popup

- Props: `title`, `subtitle?`, `extra?`, `children`
- Header: gradient + gold bottom border + logo 36px
- Eyebrow: "eWeLink Monitor" สี `rgba(255,255,255,0.75)` ขนาด 11px

### 6.2 DeviceCard

`src/components/DeviceCard.tsx`

- แสดงชื่อ + Tag ออนไลน์/ออฟไลน์
- `Descriptions` สำหรับพารามิเตอร์ (กำลังไฟ, แรงดัน, ฯลฯ) — label ภาษาไทย
- Loading: `Spin` ขณะดึงสถานะ

### 6.3 Billing UI

| Component | ไฟล์ | บทบาท |
|-----------|------|--------|
| BillingPopupSummary | `BillingPopupSummary.tsx` | สรุปรอบปัจจุบันใน popup |
| BillingSettings | `BillingSettings.tsx` | ฟอร์มตั้งค่าบิลเต็ม |
| BillingHistory | `BillingHistory.tsx` | รายการรอบ + รายละเอียด |
| DeviceSelector | `DeviceSelector.tsx` | เลือกอุปกรณ์รวมบิล |
| TariffSelector | `TariffSelector.tsx` | เลือกประเภทมิเตอร์ กฟน. |
| FtSettingsPanel | `FtSettingsPanel.tsx` | Ft auto/manual + เดือน |
| CycleTemplateForm | `CycleTemplateForm.tsx` | Template รอบบิล |
| DemandInput | `DemandInput.tsx` | ค่า Demand kW (manual) |

### 6.4 Icons

- ใช้ **Ant Design Icons** (direct import ต่อไฟล์ — ไม่ barrel)
- ห้ามใช้ emoji เป็นไอคอนหลัก
- ตัวอย่าง: `SettingOutlined`, `FileTextOutlined`, `FilePdfOutlined`, `LoginOutlined`, `ReloadOutlined`

---

## 7. Status & Feedback

| สถานะ | การแสดงผล |
|--------|-----------|
| Loading | `Spin`, ข้อความ "กำลังโหลด…" ขนาด 12px |
| Success | `message.success` (Ant Design) |
| Warning | `Alert type="warning"` หรือ `message.warning` |
| Error | `message.error`, `ErrorBoundary` พร้อม title ภาษาไทย |
| Device online | Tag สี success |
| Cycle pending | Tag `processing` |
| Cycle completed | Tag `success` |
| Cycle failed | Tag `error` |

---

## 8. Brand Assets

| Asset | Path | Notes |
|-------|------|-------|
| Logo SVG | `public/logo.svg` | Helm + energy pulse; โทน plate gradient |
| Favicon | `public/favicon-*.png` | 16–128px |
| App icons | `public/icon-*.png`, `dev-icon-*.png` | Chrome extension |

สีใน logo: `#1A3E8C`, `#2E5CB8`, `#4FC3F7`, `#FFC107`, `#0D9F6E`

---

## 9. Anti-patterns

- ธีมม่วง/indigo แบบ AI default
- พื้นเรียบไม่มี atmosphere
- Emoji แทน icon set
- Red Gem ใช้มากเกินไป (สำรองให้ destructive/critical)
- Barrel imports จาก `@ant-design/icons` (กระทบ bundle)
- อัปเดตสถานะช้าโดยไม่มี loading feedback
- ข้อความ error ภาษาอังกฤษล้วนในจุดที่ผู้ใช้เป็นไทย

---

## 10. Implementation Checklist

เมื่อเพิ่ม UI ใหม่:

1. ใช้ `tokens` จาก `@/theme/theme` — อย่า hardcode hex ซ้ำ
2. ห่อด้วย `AntdProvider` + `QueryProvider` (มีอยู่แล้วที่ entry)
3. ข้อความ UI ภาษาไทย; ลิงก์ภายนอกใส่ `rel="noopener noreferrer"`
4. Popup: คงขนาด 560×600 และ scroll ใน Content
5. การเงิน/หน่วย: คำนวณผ่าน `@/billing/money` (decimal.js); แสดงผลผ่าน `@/billing/moneyFormat` — ห้าม `toFixed` ตรง ๆ ใน billing UI
6. ทดสอบ focus ring และ reduced-motion

---

## 11. อ้างอิงโค้ด

| หัวข้อ | ไฟล์ |
|--------|------|
| Design tokens + Ant Design theme | `src/theme/theme.ts` |
| Popup styles | `src/pages/popup/index.css` |
| Options styles | `src/pages/options/index.css` |
| Shell layout | `src/components/AppShell.tsx` |
| Billing UI | `src/pages/billing/*` |
| Billing math | `src/billing/money.ts` (**decimal.js**), `moneyFormat.ts` (UI), `calculator.ts`, `aggregate.ts` |
| Print report | `src/pages/billing/print.tsx`, `src/billing/printReport.ts` |
