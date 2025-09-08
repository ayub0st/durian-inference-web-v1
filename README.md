# Durian Health Inference – Web

เว็บอัปโหลดรูปเพื่อวิเคราะห์ด้วย **Roboflow API** หรือ API ภายใน พร้อมระบบล็อกอิน **Google (Firebase Auth)** และฐานข้อมูลคำแนะนำ **Firestore**

## คุณสมบัติ
- Sign in with Google (Firebase Auth)
- เลือกโมเดลได้ 3 แบบ: Roboflow / System API / Custom (hook สำหรับ ONNX/Web API)
- อัปโหลดรูป (Drag & Drop) หรือใส่ Image URL
- เรียกใช้งาน Roboflow Classify API แล้วแสดงผล JSON + สรุปความมั่นใจ
- ดึงคำแนะนำจาก Firestore (collection: `disease_advice`) และมี **fallback** ในไฟล์ local
- อัปโหลดฐานข้อมูลคำแนะนำจาก CSV/JSON เข้า Firestore ได้

## โครงสร้างไฟล์
```
durian-inference-web/
├─ public/
│  ├─ index.html      # หน้าเว็บหลัก
│  ├─ styles.css      # สไตล์
│  └─ app.js          # ลอจิก + Firebase + เรียก API
├─ firebase.json      # ตั้งค่า Firebase Hosting
├─ .firebaserc        # project alias
└─ README.md
```

## การตั้งค่า Firebase
1. สร้าง Project ใน Firebase Console
2. เปิดใช้งาน **Authentication → Sign-in method → Google**
3. เปิดใช้งาน **Firestore**
4. สร้าง Web App แล้วนำค่ามาใส่ใน `public/app.js`:
   ```js
   const firebaseConfig = {
     apiKey: '...',
     authDomain: 'YOUR_PROJECT.firebaseapp.com',
     projectId: 'YOUR_PROJECT',
     storageBucket: 'YOUR_PROJECT.appspot.com',
     messagingSenderId: '...',
     appId: '...',
   };
   ```

### Firestore Rules (เบื้องต้นสำหรับเดโม)
> โปรดปรับกฎให้เหมาะสมกับโปรดักชัน
```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /disease_advice/{docId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null;
    }
  }
}
```

## นำขึ้น Firebase Hosting
```bash
npm install -g firebase-tools
firebase login
firebase init hosting    # เลือก project, public dir = public, ไม่ใช้ SPA
firebase deploy
```
จะได้ URL โฮสต์ของคุณทันที

## นำขึ้น GitHub Pages
- สร้าง repo แล้วอัปโหลดโฟลเดอร์ `public/`
- ใช้ action หรือ GitHub Pages (ตั้งค่า Pages → Deploy from branch → /public)

## Roboflow Classify API
ส่งรูปแบบ base64 (data URL) แบบ `POST` ไปที่
```
https://classify.roboflow.com/{MODEL}/{VERSION}?api_key={API_KEY}
```
หรือส่งด้วย `image=` เป็น URL

## System API (โมเดลของระบบเอง)
- ระบุ endpoint ในหน้าเว็บ
- ระบบจะส่ง payload เป็น JSON
  - เมื่ออัปโหลดไฟล์: `{ "image": "data:image/jpeg;base64,..." }`
  - เมื่อใช้ URL: `{ "image_url": "https://..." }`
- ให้คุณทำ API ให้คืนโครงสร้างผลลัพธ์คล้าย Roboflow:
```json
{
  "predictions": [ {"class":"LeafBlight","confidence":0.93}, ... ]
}
```

## อัปโหลดฐานข้อมูลคำแนะนำ
รองรับไฟล์ JSON และ CSV
- JSON: อาร์เรย์ของอ็อบเจ็กต์
```json
[
  {"class":"Anthracnose","tips":["ตัดแต่งใบที่เป็นโรค"],"fertilizer":["NPK 15-15-15"]}
]
```
- CSV: คอลัมน์ `class,tips,fertilizer` โดย `tips/fertilizer` ใช้ `|` คั่นรายการ

## Dataflow (Mermaid)
> ดูได้บน GitHub หรือ Markdown viewer ที่รองรับ Mermaid
```mermaid
flowchart LR
  User-->UI[Web UI]
  UI--upload/img URL-->Inference
  subgraph ModelSelection
    Inference[Run Inference]
    RF[Roboflow API]
    SYS[System API]
  end
  Inference-->RF
  Inference-->SYS
  Inference-->Result[JSON Result]
  Result-->UI
  UI-->Firestore[(Firestore)]
  Firestore--advice-->UI
  Admin[Import CSV/JSON]-->Firestore
```

## หมายเหตุ
- ไม่ควร hardcode Roboflow API key ลงในโค้ดสาธารณะ
- สำหรับโหมด Custom ให้เชื่อม ONNX Runtime Web หรือ API ภายในเอง (มี hook พร้อม)
