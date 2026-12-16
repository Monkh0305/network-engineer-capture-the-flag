# CLAUDE.md: Network Engineer CTF

แพลตฟอร์มเรียน Network Engineering แบบ Capture-the-Flag (TH/EN) สำหรับงาน capstone มหาวิทยาลัย
เนื้อหาไฟล์นี้อ้างอิงจากโค้ดจริง ดูรายละเอียดเพิ่มเติมใน `docs/codebase-audit.md`

## Stack (เวอร์ชันจาก `package.json`)
- **Frontend:** React 19, React Router 7, Vite 6, Tailwind CSS 4 (`@tailwindcss/vite`), TypeScript 5.8, lucide-react, motion
- **Backend:** Express 4 รันไฟล์ `.ts` ตรงด้วย `node --experimental-strip-types` (Node ≥ 22.13, ไม่มีขั้น compile ฝั่ง server)
- **DB:**
  - ถ้ามี `DATABASE_URL` / `SUPABASE_DATABASE_URL` ใช้ PostgreSQL (Supabase หรือ Docker)
  - ถ้าไม่มี ใช้ SQLite `node:sqlite` → `network_ctf.db`
- **Auth:** session cookie ของแอป (`network_ctf_session`) + Supabase Auth (email/Google) เมื่อ `AUTH_PROVIDER=supabase`
- **AI:** Gemini (`@google/genai`) ฝั่ง server เท่านั้น
- **Deploy:**
  - Netlify: static `dist/` + Functions `netlify/functions/api.ts` (serverless-http)
  - standalone: `server.ts`

## คำสั่ง
```bash
npm install
npm run dev          # Vite :3000 + mount Express apiRouter ใน dev server (vite.config.ts)
npm run build        # vite build → dist/
npm start            # node --experimental-strip-types server.ts (ต้อง build ก่อน)
npm run lint         # tsc --noEmit  ⚠ ตอนนี้มี 2 errors (ดู audit) ห้ามเพิ่ม error ใหม่
npm run db:check     # ตรวจการเชื่อมต่อ DB/Supabase/Gemini
node --experimental-strip-types --test scripts/*.test.mjs   # test ทั้งหมด (ยังไม่มี npm test)
docker compose up -d # PostgreSQL 16 สำหรับ dev (schema จาก supabase/schema.sql)
```
- คัดลอก `.env.example` → `.env`
- ถ้าไม่กำหนด `DATABASE_URL` ระบบจะใช้ SQLite

## โครงสร้าง
```
server.ts, vite.config.ts, netlify.toml, netlify/functions/{api,health}.ts
server/   api.ts (router หลัก + mount), auth.ts, security.ts, supabase.ts,
          db.ts (เลือก DB + SQLite schema + migrate*() + seed), postgres.ts + postgres-worker.ts (PG bridge + translateSql),
          activity.ts, admin{Users,Missions,PacketTracer,LearningPaths,Achievements,Assessments,Analytics,Reports}.ts,
          competitions.ts, competition-scoring.ts, gemini.ts, learning-activity.ts
src/      App.tsx (routes, user, theme), pages/, pages/admin/, components/{admin,competition,learning,mission,ui,layout,topology,illustrations}/,
          content/learning/, context/{LanguageContext.tsx,contentLocalization.ts}, services/{api.ts,supabase.ts}, types/index.ts, styles/, index.css
supabase/schema.sql   # schema PostgreSQL (idempotent)
scripts/*.test.mjs    # node:test
public/learning-materials, public/learning-labs, lab/   # PDF และไฟล์แล็บ
docs/                 # codebase-audit.md, api-contract.md, team-workflow.md, roadmap.md, …
DESIGN.md, PRODUCT.md # design system และ product brief
```

## Conventions (ทำตามของเดิม)

### Backend
- **Router:** หนึ่ง Express `Router()` ต่อหนึ่งโดเมน (`export const xxxRouter`) แล้ว mount ใน `server/api.ts`
  - admin router ต้อง mount พร้อม `requireAdmin`
  - route ที่ไม่ต้อง login ต้องอยู่ **ก่อน** `apiRouter.use('/api', requireAuth)`
- **DB:** เรียกแบบ sync `db.prepare(sql).get/all/run(...)` และเขียน **SQL dialect ของ SQLite** ใช้ placeholder `?`
  - บน PG จะถูกแปลงด้วย `translateSql()` ใน `server/postgres-worker.ts` (regex)
  - **SQL ใหม่ต้องอยู่ในรูปที่ translator รองรับ และทดสอบทั้ง SQLite และ PostgreSQL**
  - ห้ามใช้ฟีเจอร์เฉพาะ DB ใด DB หนึ่งโดยไม่เพิ่มการแปลง
  - alias แบบ camelCase เขียนเป็น `AS camelCase` (worker จะใส่ quote ให้)
- **ชนิดข้อมูล:** boolean เป็น `INTEGER 0/1`, เวลาเป็น ISO string (`new Date().toISOString()`), JSON เป็น `TEXT` แล้ว `JSON.parse` ใน route
- **Error:** ห่อแต่ละ route ด้วย `try { … } catch (err: any) { res.status(500).json({ error: err.message }) }` และ validation คืน `{ error }` พร้อม 400/403/404/409
- **Helper ที่มีอยู่แล้ว:**
  - ใช้ `getAuthenticatedUser(req)` สำหรับดึงผู้ใช้
  - ใช้ `logActivity(userId, 'EVENT', entityType, entityId, meta)` สำหรับ audit log
  - ตัดฟิลด์ลับด้วย destructuring ก่อน `res.json`
- **Response ใหม่:** ใช้ camelCase (route เก่าบางตัวส่ง snake_case อยู่แล้ว ห้ามเปลี่ยนโดยไม่อัปเดต client)

### Frontend
- **Component:** function component ชื่อไฟล์ PascalCase
  - หน้าใช้ suffix `Page` อยู่ใน `src/pages/` หรือ `src/pages/admin/`
  - component แยกโฟลเดอร์ตามโดเมน
- **State:** `useState`/`useEffect` ภายในหน้า + `LanguageContext` เท่านั้น
  - **ห้ามเพิ่ม state library** โดยไม่ได้รับอนุมัติ
  - `user` และ `theme` อยู่ใน `App.tsx`
- **API:** เรียกผ่าน object `api` ใน `src/services/api.ts` (`request<T>()`) เท่านั้น ห้าม `fetch` ตรงในหน้า (ยกเว้น multipart ที่มีอยู่แล้ว)
  - type ใส่ใน `src/types/index.ts`
- **i18n:** ใช้ `const { language } = useLanguage()` + `tr(th, en)` หรือ `translations`; เนื้อหาภารกิจแปลผ่าน `contentLocalization.ts`
  - **ทุกข้อความที่ผู้ใช้เห็นต้องมีทั้ง TH และ EN**
- **Style:** Tailwind utility + CSS แยกตามฟีเจอร์ + `src/index.css`
  - ต้องรองรับ dark/light (localStorage key `network-ctf-theme`)
  - ทำตาม `DESIGN.md` และ `PRODUCT.md`
- **Format:** ไม่มี formatter กลาง ให้เขียนตามสไตล์ของไฟล์ที่แก้ (บางไฟล์เขียนเป็นบรรทัดยาว ห้าม reformat ทั้งไฟล์)

### Schema และ migration (การตีความกติกา "ห้ามแก้ migration เก่า" ในโปรเจกต์นี้)
- ตอนนี้ยังไม่มีโฟลเดอร์ migrations มี schema 2 ที่ที่ต้องแก้ให้ตรงกัน:
  - `supabase/schema.sql` (PostgreSQL)
  - `server/db.ts` (SQLite: `initDatabase` + `migrate*()`)
- **ห้ามแก้หรือลบ** statement `CREATE`/`ALTER` เดิม และฟังก์ชัน `migrate*()` เดิม ให้ถือว่าส่วนเหล่านี้ frozen
- การเปลี่ยน schema ให้ **เพิ่มใหม่เท่านั้น** ครบ 3 ส่วน:
  1. ต่อท้าย `supabase/schema.sql` ด้วย statement ที่รันซ้ำได้ (`IF NOT EXISTS`)
  2. เพิ่มฟังก์ชัน `migrateXxx()` ใหม่ใน `server/db.ts`
  3. บันทึก id ใหม่ (`010_…`, `011_…`) ลง `schema_migrations`
- ถ้าจะย้ายไปใช้ `supabase/migrations/` ต้องเสนอแผนและรอ PM อนุมัติ
- Netlify **ไม่รัน** schema และ seed ให้ ต้อง provision Supabase แยก

## กติกาทีม (บังคับ)
1. **เริ่มฟีเจอร์ใหม่ด้วย API contract:** เขียนหรืออัปเดต `docs/api-contract.md` ก่อนแก้ server/client
2. **ห้ามส่ง Flag และเฉลยไป client และห้าม commit เข้า repo สาธารณะ** (รวมถึง `target_flag`, `flag_hash`, `correct_answer`, ไฟล์ `.db` ที่มีข้อมูลจริง)
   - flag ใหม่ต้องมาจาก env หรือ seed ที่ไม่อยู่ใน git
   - ห้ามเพิ่ม flag จริงลงใน `server/db.ts`
3. **ห้าม hardcode secret** ใช้ env vars เท่านั้น ตัวแปรใหม่ต้องเพิ่มใน `.env.example` (ใส่ค่าว่างหรือค่าตัวอย่าง) และค่า `VITE_*` ต้องไม่ใช่ความลับ
4. **ห้ามแก้ migration เก่า** ให้เพิ่ม migration ใหม่เสมอ (ดูหัวข้อด้านบน)
5. **ก่อนแก้โค้ดต้อง commit หรือสร้าง branch ใหม่ทุกครั้ง** ใช้รูปแบบ `feat/…`, `fix/…`, `chore/…` และห้ามทำงานบน `main` ตรง ๆ
6. **งานที่เสร็จต้องผ่าน `qa-tester` และ `security-reviewer`** ก่อนรายงานว่าเสร็จ
7. **ไฟล์ `.pka` ต้องสร้างและทดสอบโดยคนจริงใน Cisco Packet Tracer** AI เขียนได้เฉพาะ spec หรือคำอธิบายแล็บ ห้ามสร้างหรือแก้ไฟล์ `.pka`/`.pkt`
8. **งานขนาดใหญ่หรืองานที่กระทบโครงสร้างต้องเสนอแผนและรอ PM อนุมัติก่อน** เช่น schema, auth, DB layer, deploy, เพิ่ม dependency, refactor ข้ามหลายไฟล์, ลบฟีเจอร์
9. **รายงาน PM แบบสั้น** 3 หัวข้อ: ✅ ทำอะไรเสร็จ · ⛔ ติดอะไร · ❓ ต้องการการตัดสินใจอะไร

## กติกาการแก้โค้ด (ทุก agent)
- **อ่านโค้ดส่วนที่เกี่ยวข้องก่อนแก้ทุกครั้ง** (ไฟล์ที่จะแก้ + ผู้เรียกใช้ + type และ contract ที่เกี่ยวข้อง)
- **แก้ให้น้อยที่สุดและเข้ากับสไตล์เดิม** ห้าม refactor ใหญ่ ห้ามเปลี่ยนชื่อหรือย้ายไฟล์ และห้าม reformat โดยไม่ได้รับอนุมัติ
- **ห้ามแตะไฟล์ที่ไม่เกี่ยวกับงาน** โดยเฉพาะงานที่ยังไม่ commit ของคนอื่น และ `network_ctf.db`
- **ห้ามรัน** `git push --force`, `git filter-repo`, คำสั่งลบข้อมูลใน DB จริง หรือคำสั่ง deploy โดยไม่ได้รับอนุมัติ

## ทีม AI (`.claude/agents/`)
- `network-content-designer`
- `frontend-dev` (รวมงาน UI/UX)
- `backend-dev`
- `db-auth-engineer`
- `qa-tester`
- `devops-engineer`
- `assessment-designer`
- `security-reviewer` (อ่านอย่างเดียว)

ขั้นตอนการทำงานดูที่ `docs/team-workflow.md` และแผนงานดูที่ `docs/roadmap.md`

## ปัญหาที่รู้แล้ว (อย่าทำให้แย่ลง)
- **Flag:** `target_flag` ถูกส่งไป client หลังทำภารกิจเสร็จ และใช้ flag ซ้ำในห้องแข่งขัน
- **RLS:** Supabase เปิด RLS ไม่ครบ
- **Lint:** `tsc` มี 2 errors (`server/playerProfile.ts`: `roomState` ไม่ได้ export, `src/components/learning/AdminLearningLabFile.tsx` ซึ่งมีแผนจะลบ)
- **Schema:** `learning_module_progress` ไม่มีใน `supabase/schema.sql`
- **หน้าที่ไม่ได้ผูก route:** `src/pages/AssessmentPage.tsx` และ `src/pages/admin/AdminAssessmentsPage.tsx`
