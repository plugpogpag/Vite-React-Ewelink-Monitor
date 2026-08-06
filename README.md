# eWeLink Monitor

Chrome extension สำหรับดูสถานะอุปกรณ์ eWeLink (CoolKit v2 API) แบบเรียลไทม์  
ประมาณการค่าไฟรอบมิเตอร์ตามอัตรา กฟน. (ไม่รวม TOU) และดูประวัติพลังงาน — เวอร์ชัน **1.0.0**

โครงสร้างตามต้นแบบ [Vite-React-Time-Sheet-IOT-Team-Extension](../Vite-React-Time-Sheet-IOT-Team-Extension) + theme **MegaMan.EXE**

นิยามผลิตภัณฑ์: [`product.md`](product.md) · สรุปรุ่นใน Options → แท็บ **เกี่ยวกับ**

## Theme

ดู `design.md` และ `design-system/ewelink-monitor/MASTER.md`

| Token | Hex | ใช้กับ |
|-------|-----|--------|
| Deep Blue | `#1A3E8C` | Header / primary button |
| Mid Blue | `#2E5CB8` | Hover |
| Cyan | `#4FC3F7` | Focus / link / glow |
| Gold | `#FFC107` | Accent ใต้ header |
| Red Gem | `#E53935` | Logout / error |
| Off-White | `#F0F0F0` | พื้นหลัง popup |

## ความต้องการ

- Node.js >= 18
- Chrome
- บัญชี [eWeLink Developer](https://dev.ewelink.cc/) (OAuth 2.0 App)

## ติดตั้ง & พัฒนา

```bash
npm install
npm run dev        # watch + build → dist_chrome/
```

หลัง build ใหม่ ให้กด **Reload** ที่ `chrome://extensions` แล้วรีเฟรชแท็บ Options ที่เปิดค้างไว้ (ถ้าไม่ reload extension จะเจอ error โหลด chunk เก่า)

โหลด extension:

1. เปิด `chrome://extensions`
2. เปิด Developer mode
3. Load unpacked → เลือกโฟลเดอร์ `dist_chrome`
4. คลิกไอคอน extension → **ตั้งค่า App ID / Secret**
5. คัดลอก Redirect URL จากหน้า Options ไปใส่ใน eWeLink Developer Portal
6. กลับมา Login จาก popup

## สคริปต์

| คำสั่ง | คำอธิบาย |
|--------|----------|
| `npm run dev` | Watch + build Chrome extension |
| `npm run build` | Production build → `dist_chrome/` |
| `npm run pack:team` | Build + zip สำหรับแจกทีม → `release/ewelink-monitor-<ver>-team.zip` |
| `npm run typecheck` | ตรวจ TypeScript |

## แจกจ่ายให้ทีม (Load unpacked จาก zip)

Extension ID คงที่ด้วย `"key"` ใน `manifest.json` — ไม่ขึ้นกับ path โฟลเดอร์บนเครื่องใคร

| | ค่า |
|---|---|
| Extension ID | `kpenolfmimlingpcjpeiilpmjbkpjpic` |
| eWeLink Redirect URI | `https://kpenolfmimlingpcjpeiilpmjbkpjpic.chromiumapp.org` |

### ผู้สร้างแพ็กเกจ

```bash
npm run pack:team
# ได้ไฟล์ release/ewelink-monitor-<version>-team.zip
```

- ส่งแค่ `.zip` — **อย่าส่ง** `extension.pem`
- ใส่ Redirect URI ด้านบนใน eWeLink Developer Portal (ครั้งเดียว ใช้ร่วมกันทั้งทีม)

### ผู้รับ

1. แตก zip ได้โฟลเดอร์ที่มี `manifest.json`
2. `chrome://extensions` → Developer mode → **Load unpacked** → เลือกโฟลเดอร์นั้น
3. ตรวจ ID ต้องเป็น `kpenolfmimlingpcjpeiilpmjbkpjpic`
4. ตั้งค่า App ID / Secret แล้ว Login

## โครงสร้าง

```
Vite-React-Ewelink-Monitor/
├── manifest.json
├── vite.config.chrome.ts      # @crxjs/vite-plugin
├── public/                    # icons
├── design.md                  # MegaMan.EXE palette
├── src/
│   ├── pages/
│   │   ├── popup/             # UI หลัก 560×600
│   │   ├── options/           # App ID / Secret / Region
│   │   └── background/        # service worker
│   ├── components/
│   ├── hooks/                 # TanStack Query
│   ├── theme/                 # Ant Design + MegaMan tokens
│   └── utils/                 # eWeLink client + chrome.storage
└── dist_chrome/               # load unpacked จากที่นี่
```

## Auth

- OAuth ผ่าน `chrome.identity.launchWebAuthFlow`
- Redirect: `https://kpenolfmimlingpcjpeiilpmjbkpjpic.chromiumapp.org` (คงที่จาก manifest `key`)
- Token + credentials เก็บใน `chrome.storage.local`
- ไม่มี Express server แล้ว (ต่างจากเวอร์ชันเว็บเดิม)

## ข้อจำกัด eWeLink API

- Rate limit: **300 calls / 5 นาที** ต่อ IP
- OAuth quota: **50,000 calls / เดือน** (Free tier)
- สถานะอุปกรณ์ใน popup อัปเดตสดผ่าน WebSocket (seed จากรายการอุปกรณ์เมื่อเปิด)

## License

MIT
