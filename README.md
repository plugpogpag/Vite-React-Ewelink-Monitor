# eWeLink Monitor

Chrome extension สำหรับดูสถานะอุปกรณ์ eWeLink (CoolKit v2 API) แบบเรียลไทม์  
ประมาณการค่าไฟรอบมิเตอร์ตามอัตรา กฟน. (ไม่รวม TOU) และดูประวัติพลังงาน — เวอร์ชัน **1.0.0**

โครงสร้างตามต้นแบบ [Vite-React-Time-Sheet-IOT-Team-Extension](../Vite-React-Time-Sheet-IOT-Team-Extension) + theme **MegaMan.EXE**

นิยามผลิตภัณฑ์: [`product.md`](product.md) · นโยบายความเป็นส่วนตัว: [`PRIVACY.md`](PRIVACY.md) · สรุปรุ่นใน Options → แท็บ **เกี่ยวกับ**

## ฟีเจอร์หลัก

| พื้นที่ | สิ่งที่ทำได้ |
|---------|-------------|
| **Popup** — อุปกรณ์ \| บิล \| Monitor | สถานะเรียลไทม์ผ่าน WebSocket, ควบคุมสวิตช์, สรุปรอบบิลปัจจุบัน, มอนิเตอร์ทราฟฟิก WS |
| **Options** — เชื่อมต่อ \| บิล \| พลังงาน \| ประวัติ \| เกี่ยวกับ | App ID/Secret/Region, ตั้งรอบบิล/มิเตอร์/Ft, ประวัติหน่วย + กราฟ/heatmap, ประวัติรอบ + PDF, notes รุ่น |
| **Billing** | รวม kWh หลายเครื่องเป็นบิลเดียวตามอัตรา กฟน. non-TOU; catch-up เมื่อเครื่องกลับออนไลน์ |

### เรียลไทม์กับ `d_seq`

ข้อความวัดค่าจากอุปกรณ์มักมี `d_seq` ระดับบนของเฟรม WS:

| พื้นที่ | พฤติกรรม |
|---------|----------|
| **แท็บอุปกรณ์** | ถ้า `d_seq` เท่ากับครั้งก่อนของอุปกรณ์นั้น → **ไม่อัปเดต** การ์ด (กันค่าซ้ำกระพริบ) |
| **แท็บ Monitor** | โชว์**ทุก**เฟรมอยู่แล้ว; แถวที่ `d_seq` ซ้ำจะ**ไฮไลต์** (ป้าย `d_seq ซ้ำ`) เพื่อดีบัก |
| เฟรมไม่มี `d_seq` | อัปเดตสถานะตามปกติ (เช่น สวิตช์ / online) |

## Theme

ดู `design.md` และ `design-system/ewelink-monitor/MASTER.md`

| Token | Hex | ใช้กับ |
|-------|-----|--------|
| Deep Blue | `#1A3E8C` | Header / primary button |
| Mid Blue | `#2E5CB8` | Hover |
| Cyan | `#4FC3F7` | Focus / link / glow |
| Gold | `#FFC107` | Accent ใต้ header / ไฮไลต์ `d_seq` ซ้ำใน Monitor |
| Red Gem | `#E53935` | Logout / error |
| Off-White | `#F0F0F0` | พื้นหลัง popup |

## ความต้องการ

- Node.js >= 18
- Chrome
- บัญชี [eWeLink Developer](https://dev.ewelink.cc/) (OAuth 2.0 App — บัญชี Free มักสร้างได้ **แอปเดียว** และใส่ Redirect URI ได้ **ช่องเดียว**)

## ติดตั้ง & พัฒนา

```bash
npm install
npm run dev        # watch + build → dist_chrome/
```

หลัง build ใหม่ ให้กด **Reload** ที่ `chrome://extensions` แล้วรีเฟรชแท็บ Options ที่เปิดค้างไว้ (ถ้าไม่ reload extension จะเจอ error โหลด chunk เก่า)

โหลด extension (local):

1. เปิด `chrome://extensions`
2. เปิด Developer mode
3. Load unpacked → เลือกโฟลเดอร์ `dist_chrome`
4. คลิกไอคอน extension → **ตั้งค่า App ID / Secret** (Options → เชื่อมต่อ)
5. คัดลอก Redirect URL จากหน้า Options ไปใส่ใน eWeLink Developer Portal *(ดูข้อจำกัดด้านล่าง)*
6. กลับมา Login จาก popup

## สคริปต์

| คำสั่ง | คำอธิบาย |
|--------|----------|
| `npm run dev` | Watch + build Chrome extension |
| `npm run build` | Production build → `dist_chrome/` |
| `npm run pack:team` | Build + zip สำหรับแจกทีม → `release/ewelink-monitor-<ver>-team.zip` |
| `npm run pack:store` | Build + zip สำหรับ Chrome Web Store (ไม่มี `key`) → `release/ewelink-monitor-<ver>-store.zip` |
| `npm run typecheck` | ตรวจ TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Vitest (ครั้งเดียว) |
| `npm run test:watch` | Vitest watch |

## Extension ID และ OAuth Redirect

Chrome ให้ ID คนละค่าตามช่องทางติดตั้ง — โค้ดสร้าง Redirect จาก `chrome.runtime.id` อัตโนมัติ (`https://<id>.chromiumapp.org`)

| ช่องทาง | Extension ID | Redirect URI |
|---------|--------------|--------------|
| **Chrome Web Store** (ผู้ใช้จริง) | `djagojeiaclpncaokbconnjadlgcjmhm` | `https://djagojeiaclpncaokbconnjadlgcjmhm.chromiumapp.org` |
| **ทีม zip / Load unpacked** (`manifest.key`) | `kpenolfmimlingpcjpeiilpmjbkpjpic` | `https://kpenolfmimlingpcjpeiilpmjbkpjpic.chromiumapp.org` |

eWeLink Developer (Free) ใส่ Redirect ได้**ทีละช่อง** — ค่า default ที่แนะนำ:

```
https://djagojeiaclpncaokbconnjadlgcjmhm.chromiumapp.org
```

### Workflow ทีม / dev

1. **ใช้จริง / QA** — ติดตั้งจาก Chrome Web Store (Login ได้เมื่อ Redirect ชี้ Store)
2. **พัฒนา UI / บิล** — `npm run dev` + Load unpacked ได้โดยไม่ต้อง Login ใหม่ทุกครั้ง
3. **ดีบัก OAuth บน unpacked** — สลับ Redirect ใน portal เป็น URI ของ unpacked ชั่วคราว แล้ว**เปลี่ยนกลับ Store** ทันทีหลังเทส (อย่าปล่อยค้าง)
4. ต้องการทั้งสองช่องทางถาวร → ติดต่อ `dev@coolkit.cn` ขอหลาย redirect / app เพิ่ม

## แจกจ่ายให้ทีม (Load unpacked จาก zip)

Extension ID คงที่ด้วย `"key"` ใน `manifest.json` — ไม่ขึ้นกับ path โฟลเดอร์บนเครื่องใคร  
**หมายเหตุ:** Login จะสำเร็จเฉพาะเมื่อ Redirect ใน portal ตรงกับ ID ทีม (หรือใช้เวอร์ชัน Store แทนถ้า portal ชี้ Store)

### ผู้สร้างแพ็กเกจ

```bash
npm run pack:team
# ได้ไฟล์ release/ewelink-monitor-<version>-team.zip
```

- ส่งแค่ `.zip` — **อย่าส่ง** `extension.pem`
- ดูรายละเอียดเพิ่มใน [`release/README.md`](release/README.md)

### ผู้รับ

1. แตก zip ได้โฟลเดอร์ที่มี `manifest.json`
2. `chrome://extensions` → Developer mode → **Load unpacked** → เลือกโฟลเดอร์นั้น
3. ตรวจ ID ต้องเป็น `kpenolfmimlingpcjpeiilpmjbkpjpic`
4. ตั้งค่า App ID / Secret แล้ว Login *(เมื่อ Redirect ใน portal ตรงกับทีม)*

## โครงสร้าง

```
Vite-React-Ewelink-Monitor/
├── manifest.json
├── vite.config.chrome.ts      # @crxjs/vite-plugin
├── public/                    # icons
├── design.md                  # MegaMan.EXE palette
├── product.md                 # นิยามผลิตภัณฑ์
├── PRIVACY.md                 # privacy policy
├── src/
│   ├── pages/
│   │   ├── popup/             # Dashboard + WS monitor 560×600
│   │   ├── options/           # เชื่อมต่อ / บิล / พลังงาน / ประวัติ / เกี่ยวกับ
│   │   ├── billing/           # UI ค่าไฟ + ประวัติพลังงาน + พิมพ์ PDF
│   │   └── background/        # service worker (alarms, OAuth)
│   ├── billing/               # MEA tariff / FT / aggregate / import
│   ├── components/            # Device cards, AppShell, providers
│   ├── hooks/                 # TanStack Query + realtime sync
│   ├── lib/                   # queryClient
│   ├── theme/                 # Ant Design + MegaMan tokens
│   └── utils/                 # eWeLink API / WS / storage / d_seq dedupe
├── scripts/                   # pack-team-zip.sh
├── release/                   # zip แจกทีม (`npm run pack:team`)
└── dist_chrome/               # load unpacked จากที่นี่
```

## Auth

- OAuth ผ่าน `chrome.identity.launchWebAuthFlow` (รันใน background service worker)
- Redirect = `https://<chrome.runtime.id>.chromiumapp.org` (ดูตาราง ID ด้านบน)
- Token + credentials เก็บใน `chrome.storage.local`
- ไม่มี Express server แล้ว (ต่างจากเวอร์ชันเว็บเดิม)

## ข้อจำกัด eWeLink API

- Rate limit: **300 calls / 5 นาที** ต่อ IP
- OAuth quota: **50,000 calls / เดือน** (Free tier)
- สถานะอุปกรณ์ใน popup อัปเดตสดผ่าน WebSocket (seed จากรายการอุปกรณ์เมื่อเปิด; ข้ามอัปเดตการ์ดเมื่อ `d_seq` ซ้ำ)
- ปิดรอบบิลใช้ `getHoursKwh` (~31 วันล่าสุด) + ไฟล์ import จาก eWeLink ถ้ามี — ช่วงนอกหน้าต่างสดอาจ `incomplete`
- ประมาณการบิล **ไม่ใช่** ใบแจ้งหนี้ทางการของ กฟน. และยังไม่รวมส่วนลดตามนโยบายรัฐ / TOU

## License

MIT
