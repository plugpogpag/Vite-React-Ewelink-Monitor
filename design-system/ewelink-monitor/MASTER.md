# Design System — eWeLink Monitor (stub)

> **Canonical doc:** [`design.md`](../../design.md) — อ่านไฟล์นี้ก่อนเสมอ  
> ไฟล์นี้เป็น index สั้น ๆ สำหรับ agent / tooling เท่านั้น (ไม่ duplicate รายละเอียด)

## Quick ref

| หัวข้อ | ค่า / ไฟล์ |
|--------|------------|
| Theme | MegaMan.EXE (Deep Blue `#1A3E8C`, Cyan `#4FC3F7`, Gold `#FFC107`) |
| Tokens | `src/theme/theme.ts` → `tokens`, `antdTheme` |
| Popup | 560×600 — `src/pages/popup/index.css` |
| Font | Noto Sans Thai (+ Chakra Petch display) |
| UI lib | Ant Design 6, Tailwind 4 |
| Billing math | **decimal.js** via `src/billing/money.ts`; UI format ผ่าน `moneyFormat.ts` |
| Icons | Ant Design Icons (direct import, no barrel) |
| Product scope | [`product.md`](../../product.md) |

## ก่อนเขียน UI

1. ใช้ `tokens` จาก `@/theme/theme` — ห้าม hardcode hex ซ้ำ
2. ข้อความ UI ภาษาไทย; ลิงก์ภายนอก `rel="noopener noreferrer"`
3. ดูรายละเอียดสี, spacing, components, billing UI, anti-patterns → **[`design.md`](../../design.md)**
