# Network Engineer Capture the Flag

เว็บฝึกวิเคราะห์และแก้ไขปัญหาเครือข่ายแบบ Capture the Flag พัฒนาด้วย React 19, TypeScript, Vite, Tailwind CSS, Node.js และ Express

## เริ่มใช้งานบนเครื่อง

1. คัดลอก `.env.example` เป็น `.env`
2. รัน `npm install`
3. รัน `npm run dev`

หากยังไม่กำหนด `DATABASE_URL` ระบบจะใช้ `network_ctf.db` สำหรับการพัฒนาบนเครื่อง

## Supabase และ PostgreSQL

กำหนดตัวแปรต่อไปนี้ใน `.env` หรือ Railway:

- `DATABASE_URL` เป็น PostgreSQL connection string ของ Supabase
- `SUPABASE_URL` และ `SUPABASE_SERVICE_ROLE_KEY` สำหรับ Server Admin API
- `VITE_SUPABASE_URL` และ `VITE_SUPABASE_PUBLISHABLE_KEY` สำหรับ Browser Client
- `AUTH_PROVIDER=supabase` เพื่อให้การสมัครและเข้าสู่ระบบตรวจสอบผ่าน Supabase Auth

เมื่อเชื่อม PostgreSQL ครั้งแรก เซิร์ฟเวอร์จะใช้ `supabase/schema.sql` สร้างตาราง และถ้าฐานข้อมูลยังไม่มีภารกิจ จะนำข้อมูลเริ่มต้นจาก `network_ctf.db` เข้า PostgreSQL โดยไม่ลบข้อมูลที่มีอยู่

## Gemini AI

กำหนด `GEMINI_API_KEY` เพื่อเปิดผู้ช่วยวิเคราะห์ในระบบคำใบ้ของแต่ละภารกิจ คีย์ถูกใช้งานเฉพาะฝั่ง Express และไม่ถูกส่งไปยังเบราว์เซอร์

ตรวจการตั้งค่าบริการด้วย `npm run db:check`

## Railway

`railway.json` กำหนดให้ Railway build หน้าเว็บด้วย `npm run build`, เริ่ม Express ด้วย `npm start` และตรวจสถานะที่ `/health`

## Netlify + Supabase

`netlify.toml` กำหนดให้ Netlify build frontend และรัน Express API ผ่าน Netlify Functions โดยไม่ต้องมี Railway

เพิ่ม Environment variables ต่อไปนี้ใน Netlify:

- `DATABASE_URL` ใช้ Supabase Transaction pooler connection string (port 6543)
- `SUPABASE_URL` และ `SUPABASE_SERVICE_ROLE_KEY`
- `VITE_SUPABASE_URL` และ `VITE_SUPABASE_PUBLISHABLE_KEY`
- `AUTH_PROVIDER=supabase`
- `NODE_ENV=production`
- `GEMINI_API_KEY` ถ้าต้องการเปิด AI tutor

ไม่ต้องกำหนด `VITE_API_URL` เพราะ frontend และ API อยู่บน Netlify domain เดียวกัน หลังเพิ่มตัวแปรให้ Trigger deploy ใหม่

หมายเหตุ: ไฟล์ Packet Tracer ที่อัปโหลดจากหน้า Admin ยังถูกเก็บในพื้นที่ชั่วคราวของ Function และจะไม่คงอยู่ถาวร ควรย้ายส่วนนี้ไปใช้ Supabase Storage ก่อนใช้งาน production จริง

## PostgreSQL ในเครื่องและระบบยืนยันตัวตน

ดู [คู่มือตั้งค่า PostgreSQL และ Auth](docs/database-and-auth.md) สำหรับการรัน PostgreSQL ด้วย Docker Compose, การตั้ง Supabase Cloud, Email/Google Login และการกำหนดผู้ดูแลระบบ
