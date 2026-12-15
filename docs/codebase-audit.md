# Codebase Audit: Network Engineer CTF

> วันที่สำรวจ: 2026-12-15 · branch ฐาน: `main` @ `e69645e` · สำรวจแบบ read-only (ไม่ได้แก้โค้ดแอป)
> ทุกข้อในเอกสารนี้อ้างอิงจากไฟล์จริงใน repo ข้อที่ยังต้องยืนยันภายนอก repo จะติดป้าย **(ต้องยืนยัน)**

---

## 1. สรุปสำหรับผู้บริหาร

| ตัวชี้วัด | ค่าประมาณ |
|---|---|
| ความครบของฟีเจอร์เทียบกับรายการเป้าหมาย 16 ข้อ | **~75%**: เสร็จ 12 ข้อ, ทำได้ครึ่งเดียว 3 ข้อ, ยังไม่เริ่ม 1 ข้อ |
| ความพร้อมใช้งานจริง (security, test, CI, deploy) | **~50%** |
| **สถานะรวมโดยประมาณ** | **~65%** |

ปัญหาที่ต้องแก้ก่อนเปิดใช้จริง:
1. **Chrome browser profile ถูก commit และ push ขึ้น GitHub** อยู่ในโฟลเดอร์ `.codex-preview/` และมีไฟล์ `Login Data`, `History`, `Local Storage`
2. **Flag เก็บแบบ plaintext** ทั้งในซอร์สโค้ด (`server/db.ts`) และในไฟล์ฐานข้อมูล `network_ctf.db` ที่ commit ไว้
3. **RLS ของ Supabase เปิดแค่ 4 ตาราง** ทำให้ตาราง `missions` ที่มี `target_flag` อาจถูกอ่านผ่าน REST ด้วย publishable key **(ต้องยืนยัน)**
4. Flag ใช้ค่าเดียวกันทุกคน ถูกส่งกลับไป client หลังทำภารกิจเสร็จ และใช้ซ้ำในห้องแข่งขัน
5. `npm run lint` ไม่ผ่าน (5 errors), ไม่มี CI และไม่มี `npm test`

---

## 2. Stack และเวอร์ชัน (จาก `package.json`, `tsconfig.json`, configs)

| ชั้น | เทคโนโลยี | เวอร์ชัน |
|---|---|---|
| Runtime | Node.js | `>=22.13.0` (`engines`); Netlify ใช้ `NODE_VERSION=22` |
| ภาษา | TypeScript | `~5.8.2`; server รัน `.ts` ตรงด้วย `node --experimental-strip-types` (ไม่มีขั้น compile) |
| Frontend | React / React DOM | `^19.0.1` |
| Routing | react-router-dom | `^7.18.3` |
| Build/dev | Vite + `@vitejs/plugin-react` | `^6.2.3` / `^5.0.4` |
| CSS | Tailwind CSS (`@tailwindcss/vite`) | `^4.1.14` |
| UI libs | lucide-react, motion | `^0.546.0`, `^12.23.24` |
| Backend | Express | `^4.21.2` (+ `multer ^2.3.0` สำหรับอัปโหลด, `serverless-http ^3.2.0`) |
| DB (prod) | PostgreSQL ผ่าน `pg` | `^8.23.0`; Supabase หรือ Docker `postgres:16-alpine` |
| DB (dev fallback) | SQLite builtin `node:sqlite` | ไฟล์ `network_ctf.db` ที่ root |
| Auth | Supabase Auth (`@supabase/supabase-js`) + session cookie ของแอปเอง | `^2.115.0` |
| AI | `@google/genai` (Gemini tutor) | `^2.4.0`; default model `gemini-2.5-flash` |
| Deploy | Netlify (static + Functions) | `netlify.toml` |

`tsconfig.json`:
- `moduleResolution: bundler`, `allowImportingTsExtensions`, `noEmit`, `jsx: react-jsx`
- alias `@/*` → `./*`
- **ไม่เปิด `strict`**

ชื่อ package ยังเป็น `"react-example"` ซึ่งตกค้างจาก template

---

## 3. โครงสร้างโฟลเดอร์จริง

```
/
├─ server.ts                  # Express standalone (prod แบบ Node): CORS, /health, apiRouter, เสิร์ฟ dist/
├─ vite.config.ts             # dev server + plugin mount apiRouter ในตัว Vite (dev ใช้ port 3000 ตัวเดียว)
├─ netlify.toml               # build → dist, functions → netlify/functions, redirects /api/*
├─ netlify/functions/
│  ├─ api.ts                  # serverless-http ห่อ apiRouter
│  └─ health.ts
├─ server/                    # backend ทั้งหมด (Express Router แยกตามโดเมน)
│  ├─ api.ts                  # router หลัก: auth, missions, progress, leaderboard, assessment, download, mount sub-routers
│  ├─ auth.ts                 # session cookie, requireAuth, requireAdmin, getAuthenticatedUser
│  ├─ security.ts             # scrypt password hash, session token (sha256)
│  ├─ supabase.ts             # Supabase admin/auth client (server-side)
│  ├─ db.ts                   # เลือก DB + SQLite schema + migrate*() inline + seed (missions/flags/users)
│  ├─ postgres.ts             # PostgresSyncDatabase: bridge แบบ sync ผ่าน worker_threads + Atomics.wait
│  ├─ postgres-worker.ts      # pg Client + translateSql (SQLite→PG ด้วย regex) + import seed จาก SQLite
│  ├─ database-provider.ts    # health check
│  ├─ activity.ts             # logActivity, learning sessions
│  ├─ admin*.ts               # Users, Missions, PacketTracer, LearningPaths, Achievements, Assessments, Analytics, Reports
│  ├─ competitions.ts         # ห้องแข่งขัน + bot
│  ├─ competition-scoring.ts  # helper คะแนน (ใช้ใน test)
│  ├─ gemini.ts               # AI tutor
│  ├─ learning-activity.ts    # helper วันเรียน (ใช้ใน test)
│  ├─ learningLabs.ts         # ⚠ router ที่ไม่ได้ mount
│  └─ playerProfile.ts        # ⚠ router ที่ไม่ได้ mount + type error
├─ src/
│  ├─ main.tsx, App.tsx       # routing หลัก, theme, user state
│  ├─ pages/                  # หน้า learner (*Page.tsx) + dashboardModel.ts
│  ├─ pages/admin/            # หน้า admin
│  ├─ components/{admin,competition,illustrations,layout,learning,mission,topology,ui}/
│  ├─ content/learning/       # เนื้อหาบทเรียน (TS data)
│  ├─ context/                # LanguageContext.tsx, contentLocalization.ts
│  ├─ services/               # api.ts (fetch wrapper), supabase.ts (browser client)
│  ├─ styles/                 # platform.css, workspace.css
│  ├─ types/index.ts          # type กลางทั้งหมด
│  └─ index.css               # global + theme
├─ supabase/schema.sql        # schema PostgreSQL ไฟล์เดียว (รันซ้ำได้) ไม่มีโฟลเดอร์ migrations
├─ scripts/                   # *.test.mjs (node:test), seed/extract/build scripts, check-services.ts
├─ public/learning-materials/ # PDF บทเรียน
├─ public/learning-labs/      # zip แบบฝึก module-01..17 + index.json
├─ lab/                       # ต้นฉบับ PDF/zip
├─ storage/                   # ที่เก็บไฟล์อัปโหลด (gitignored บางส่วน)
├─ docs/                      # เอกสารออกแบบ/ฐานข้อมูล/curriculum
├─ DESIGN.md, PRODUCT.md      # design system + product brief (ใช้กับ skill impeccable)
├─ docker-compose.yml         # Postgres 16 สำหรับ dev
└─ network_ctf.db             # ⚠ SQLite seed DB ที่ถูก commit (แม้อยู่ใน .gitignore)
```

ไฟล์ขยะหรือไฟล์ชั่วคราวที่ root:
- `({status` (ไฟล์ว่าง)
- `.cloudflared-error.log`, `.dev-server*.log`
- `.tmp-module01-finalqa.mjs`, `module01-browser-check.mjs`
- `backup/`, `tmp/`, `.chrome-module01-*`

---

## 4. สถานะฟีเจอร์เทียบกับรายการเป้าหมาย

สัญลักษณ์: ✅ เสร็จ · ◐ ทำได้ครึ่งเดียว · ❌ ยังไม่เริ่ม

| # | ฟีเจอร์ | สถานะ | หลักฐาน / หมายเหตุ |
|---|---|---|---|
| 1 | Login ด้วย email | ✅ | `POST /api/auth/register`, `/login` (`server/api.ts`); รหัสผ่านใช้ scrypt (`server/security.ts`); session cookie แบบ httpOnly 7 วัน (`server/auth.ts`); มี reset password ผ่าน token ที่ admin สร้าง |
| 2 | Login ด้วย Google | ✅ (ต้องตั้งค่า) | `LoginPage.tsx` เรียก `supabase.auth.signInWithOAuth({provider:'google'})` → `GoogleAuthCallbackPage` → `POST /api/auth/oauth/supabase` ตรวจ token ฝั่ง server; ต้องตั้ง `AUTH_PROVIDER=supabase` + Google provider ใน Supabase (`docs/google-login-setup.md`) |
| 3 | Dashboard ผู้เรียน | ✅ | `DashboardPage.tsx`, `dashboardModel.ts`, `GET /api/progress` |
| 4 | หน้าเรียนรู้ | ◐ | มี 6 โมดูลใน `src/content/learning/modules.ts`; หน้าแบบยาวที่ออกแบบเต็มมีแค่ 01–04 (`Module01LongPage`…`Module04LongPage`); progress ใช้ `/api/learning/modules/:id/progress` (validate เฉพาะ `01`–`06`) |
| 5 | ภารกิจ 12 ข้อ | ✅ เนื้อหา / ◐ ไฟล์แล็บ | seed 12 ภารกิจใน `server/db.ts` (`seedMissions`) พร้อม tasks, questions, hints, topology; หน้า `MissionRoomPage.tsx` + `CiscoTerminal` (จำลอง); ถ้า admin ยังไม่ได้อัปโหลด `.pka` จะส่ง **ไฟล์ XML ปลอม** (`sendLegacyLab`) แทน |
| 6 | Mission Variant | ❌ | ตาราง `variants`, `flags` มีอยู่ทั้งใน `server/db.ts` และ `supabase/schema.sql` แต่ **ไม่มีโค้ด query เลย**; `docs/database-and-auth.md` เขียนว่า flag เก็บเป็น SHA-256 ซึ่ง **ไม่ตรงกับโค้ดจริง** |
| 7 | ตรวจ Flag | ✅ (มีช่องโหว่) | ตรวจฝั่ง server ที่ `POST /api/missions/:id/complete` (case-insensitive) และ `POST /api/competitions/rooms/:code/flag`; ดูข้อ 7 |
| 8 | Hint | ✅ | `POST /api/missions/:id/hint`; ข้อความ hint ส่งเฉพาะเมื่อเปิดแล้ว; หัก XP ตอน complete (ขั้นต่ำ 30 XP) |
| 9 | XP / Level | ✅ | `calculateLevel()` hardcode 5 ระดับ (0/500/1200/2000/3000) ใน `server/api.ts`; มี coins ด้วย |
| 10 | Achievement | ✅ | `checkAndAwardAchievements()` รองรับ 8 condition types; admin CRUD ที่ `/api/admin/achievements` |
| 11 | Leaderboard | ✅ | `GET /api/leaderboard`; รวม admin ด้วยและไม่ limit/paginate |
| 12 | โหมดห้องแข่งขัน + Bot | ✅ | `server/competitions.ts` (lobby/countdown/running/finished, bot easy/medium/hard จำลองเวลาแก้); UI ที่ `/competition` (`LearningPathPage.tsx` + `components/competition/*`) |
| 13 | Admin dashboard | ✅ ส่วนใหญ่ | `/admin/*` ครบ: users, missions + editor, packet-tracer, learning-paths, achievements, analytics, reports, activity; `/admin/settings` เป็น placeholder |
| 14 | Pre/Post-test | ◐ | API ครบ (`/api/assessment/*`, `/api/admin/assessments/*`); **`src/pages/AssessmentPage.tsx` และ `src/pages/admin/AdminAssessmentsPage.tsx` ไม่ถูก import หรือผูก route** ผู้เรียนจึงเข้าทำข้อสอบไม่ได้; seed มีเพียง **8 ข้อ**; Profile แสดงคะแนน pre/post ได้ |
| 15 | TH/EN | ✅ | `src/context/LanguageContext.tsx` (dictionary + `useLanguage`), `contentLocalization.ts`, รูปแบบ `tr(th,en)` แบบ inline; ข้อความ error จาก server เป็นอังกฤษล้วน (ยกเว้นบางจุดใน competitions) |
| 16 | Dark/Light mode | ✅ | state ใน `App.tsx` เก็บใน localStorage key `network-ctf-theme`; style ใน `src/index.css` |

ฟีเจอร์ที่มีแต่ไม่ได้อยู่ในรายการ:
- Gemini AI tutor (`/api/ai/tutor`)
- Learning paths/stages
- Activity tracking และ heartbeat
- Admin analytics/reports สำหรับงานวิจัย
- Lab zip download (`public/learning-labs`)

หน้าและโมดูลที่มีไฟล์แต่ไม่ได้ใช้งาน:
- `src/pages/AssessmentPage.tsx`
- `src/pages/PacketTracerLabsPage.tsx` (route `/packet-tracer` redirect ไป `/missions`)
- `src/pages/admin/AdminAssessmentsPage.tsx`
- `server/learningLabs.ts`
- `server/playerProfile.ts`
- `src/components/learning/LabDownloads.tsx`, `AdminLearningLabFile.tsx` (อ้าง API ที่ไม่มี)

---

## 5. DB schema, migrations และ Supabase / RLS

### 5.1 ตัวเลือก DB
`server/db.ts`:
- มี `DATABASE_URL` หรือ `SUPABASE_DATABASE_URL` → ใช้ PostgreSQL ผ่าน `PostgresSyncDatabase` (`server/postgres.ts`)
- ไม่มีทั้งสองตัว → ใช้ SQLite `network_ctf.db`
- ทุกจุดในโค้ดเรียกแบบ **sync** `db.prepare(sql).get/all/run()`

### 5.2 ตาราง (PostgreSQL: `supabase/schema.sql`)
- **ผู้ใช้/สิทธิ์:** `users` (role `user|admin`, `supabase_user_id`), `auth_sessions`, `password_reset_tokens`
- **เนื้อหา:** `learning_paths`, `learning_path_stages`, `missions` (**มีคอลัมน์ `target_flag` เป็น plaintext**), `mission_tasks`, `questions` (มี `correct_answer`), `hints`, `achievements`, `assessment_questions`, `assessments`, `assessment_question_assignments`, `packet_tracer_labs`
- **ความคืบหน้า:** `user_progress`, `user_answers`, `user_hints`, `user_achievements`, `assessment_results`, `learning_module_progress`*, `user_learning_sessions`, `activity_logs` (+ view `logs`)
- **Variant (ยังไม่ใช้):** `variants` (`flag_hash`), `flags` (`submitted_flag_hash`)
- **แข่งขัน:** `competition_rooms`, `competition_members`, `competition_room_missions`, `competition_mission_solves`, `competition_bots`, `competition_room_questions`, `competition_answers`, `competition_hint_usage`
- `schema_migrations`

\* `learning_module_progress` มีใน SQLite (`db.ts`) แต่ **หาไม่พบใน `supabase/schema.sql`** ทำให้ endpoint `/api/learning/modules/*` บน PostgreSQL น่าจะ error **(ต้องยืนยันบน Supabase จริง)**

### 5.3 Migrations
- **ไม่มีไฟล์ migration แยก** schema ถูกดูแลอยู่ 2 ที่ ซึ่งอาจไม่ตรงกัน (drift):
  1. `supabase/schema.sql`: ใช้ `CREATE TABLE IF NOT EXISTS` + `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` ต่อท้าย
  2. `server/db.ts`: SQLite schema + ฟังก์ชัน `migrate*()` (เช่น `migrateCompetitionSchema`) และบันทึก id `001`–`009` ลง `schema_migrations`
- **ตอน dev ที่ใช้ PG:** `postgres-worker.ts` จะรัน `schema.sql` ทั้งไฟล์ตอนเชื่อมต่อ และถ้าไม่มี missions จะ import เนื้อหาจาก `network_ctf.db` (ไม่ import users)
- **บน Netlify:** ข้ามทั้งสองขั้นนี้ (`LAMBDA_TASK_ROOT`) ต้อง provision schema และ seed เองด้วย `scripts/seed-supabase-content.ts` / `.ps1`

### 5.4 RLS
- `schema.sql` เปิด RLS เพียง `users`, `variants`, `flags`, `activity_logs` และไม่มี policy (deny-all สำหรับ anon/authenticated)
- **ตารางอื่นทั้งหมดไม่ได้เปิด RLS** รวมถึง `missions` (target_flag), `questions` (correct_answer), `hints`, `assessment_questions`, `auth_sessions` (token hash), `password_reset_tokens`
- browser ได้ `VITE_SUPABASE_PUBLISHABLE_KEY` ไปด้วย ดังนั้นถ้า role `anon` ยังมี grant ค่าเริ่มต้นบน schema `public` ใครก็อ่านตารางเหล่านี้ผ่าน `https://<project>.supabase.co/rest/v1/missions` ได้ **(ต้องยืนยันด้วย Supabase Security Advisor หรือ query grants)**
- Server เชื่อม PG ตรงด้วย connection string ของ owner/service ซึ่ง bypass RLS อยู่แล้ว การเปิด RLS ครบทุกตารางจึงไม่กระทบแอป

---

## 6. API endpoints ที่มีอยู่

รายละเอียดเต็มอยู่ใน [`docs/api-contract.md`](./api-contract.md) ด้านล่างเป็นภาพรวม

| กลุ่ม | ไฟล์ | จำนวน | Auth |
|---|---|---|---|
| Health | `server.ts`, `netlify/functions/*` | 1 (`/health`, `/api/health`) | public |
| Auth | `server/api.ts` | 6 | public 5, user 1 (`/me`) |
| Learning progress / heartbeat | `server/api.ts` | 3 | user |
| Missions / progress / paths / achievements / leaderboard | `server/api.ts` | 10 | user |
| Assessment | `server/api.ts` | 4 | user |
| Lab download | `server/api.ts` | 2 | user |
| Competitions | `server/competitions.ts` | 16 | user |
| AI tutor | `server/gemini.ts` | 2 | user |
| Admin (dashboard, access-check, users, missions, packet-tracer, learning-paths, achievements, assessments, analytics, reports) | `server/api.ts`, `server/admin*.ts` | 59 | admin |

Router ที่ไม่ได้ mount: `learningLabsRouter` (3 routes) และ `playerProfileRouter` (2 routes)

---

## 7. การจัดการ Flag: ตรวจฝั่งไหน และรั่วไปไหนได้บ้าง

**ตรวจฝั่ง server เท่านั้น** ที่ `server/api.ts` `POST /api/missions/:id/complete`:
- บังคับให้ตอบคำถามถูกครบทุกข้อก่อน
- เทียบ `submittedFlag.trim().toLowerCase()` กับ `missions.target_flag`

ห้องแข่งขันตรวจที่ `server/competitions.ts` `POST /rooms/:code/flag`

| # | จุดที่รั่ว / ความเสี่ยง | ระดับ | ไฟล์ |
|---|---|---|---|
| F1 | ค่า flag จริงทั้ง 12 ค่าอยู่ในซอร์สแบบ plaintext (`target_flag: 'FLAG{...}'`) | Critical | `server/db.ts` (`seedMissions`) |
| F2 | `network_ctf.db` ถูก commit (แม้อยู่ใน `.gitignore`) มีทั้ง flag, `correct_answer` และ user demo พร้อม hash; ยังถูก bundle เข้า Netlify Function (`included_files`) | Critical | `network_ctf.db`, `netlify.toml` |
| F3 | RLS ไม่ครบ ทำให้ `missions.target_flag` / `questions.correct_answer` อาจอ่านได้ผ่าน Supabase REST **(ต้องยืนยัน)** | Critical | `supabase/schema.sql` |
| F4 | หลังทำภารกิจเสร็จ server ส่ง `target_flag` กลับไปใน `GET /api/missions`, `GET /api/missions/:id` และ response ของ `/complete` (`flag`) | High | `server/api.ts` |
| F5 | ห้องแข่งขันใช้ `missions.target_flag` ตัวเดียวกับโหมดฝึก ใครทำภารกิจนั้นในโหมดฝึกมาแล้ว (หรือได้ flag จากเพื่อน) ส่งคำตอบได้ทันที | High | `server/competitions.ts` |
| F6 | flag ตายตัวต่อภารกิจ (ไม่มี Variant หรือ flag ต่อผู้ใช้) จึงแชร์กันได้ | High | ทั้งระบบ |
| F7 | ไม่มี rate limit ที่ `/complete`, `/answer`, competition `/flag` และ `/answer`; MCQ เปลี่ยนคำตอบได้ไม่จำกัด จึงไล่เดา A–D ได้ | High | `server/api.ts`, `server/competitions.ts` |
| F8 | `/complete`, `/questions`, `/answer` ไม่ตรวจสถานะ `locked` ทำให้ข้ามลำดับภารกิจได้ถ้ารู้ flag | Medium | `server/api.ts` |
| F9 | competition `GET /rooms/:code/questions` ส่ง `answerMask` ที่เผยความยาวและรูปแบบของคำตอบ | Low | `server/competitions.ts` |
| F10 | `sendLegacyLab` ใส่ `<TARGET_FLAG>FLAG{CHECK_MISSION_ROOM_FOR_VALIDATION}</TARGET_FLAG>` (เป็นค่าหลอก ไม่ใช่ flag จริง) | Info | `server/api.ts` |

จุดที่ทำได้ดีแล้ว:
- `/api/missions`, `/api/progress`, `/api/learning-paths` ตัด `target_flag` ออกก่อนทำเสร็จ
- `/questions` ไม่ส่ง `correct_answer`
- Gemini tutor ไม่ส่ง `target_flag` เข้า prompt
- Assessment ไม่ส่ง `correct_answer`

---

## 8. Test, CI/CD, Netlify และ env vars

### Test
มี test 5 ไฟล์ใน `scripts/` (ใช้ `node:test`):
- `competition.test.mjs`
- `dashboard-model.test.mjs`
- `learning-activity.test.mjs`
- `learning-curriculum.test.mjs`
- `learning-progress.test.mjs`

วิธีรัน:
- **ไม่มี script `npm test`** ให้รันด้วย `node --experimental-strip-types --test scripts/*.test.mjs`
- test ที่แตะ DB จะ `chdir` ไปยัง temp dir และสร้าง SQLite ใหม่ จึงไม่แตะข้อมูลจริง
- **ยังไม่ได้รันในขั้น audit นี้**
- `competition.test.mjs` import `server/playerProfile.ts` ซึ่งมี type error จึงอาจ fail **(ต้องยืนยัน)**

ขอบเขตที่ยังไม่ครอบคลุม:
- ไม่มี test ฝั่ง UI หรือ e2e
- ไม่มี test บน PostgreSQL

### Lint / typecheck
`npm run lint` (`tsc --noEmit`) **ไม่ผ่าน มี 5 errors**:
- `server/playerProfile.ts`: import `roomState` ที่ไม่ได้ export
- `src/components/learning/AdminLearningLabFile.tsx`: อ้าง type `LearningLabFile` และ `api.uploadLearningLab` ที่ไม่มี
- `src/components/learning/LabDownloads.tsx`: อ้าง `LearningLabFile` และ `api.getLearningLabs` ที่ไม่มี

ไม่มี ESLint หรือ Prettier

### CI/CD
- **ไม่มี `.github/`** และไม่มี CI
- deploy แบบ build อัตโนมัติจาก Netlify (ไม่มี gate ทดสอบก่อน deploy)

### Netlify (`netlify.toml`)
- build ด้วย `npm run build` → `dist`; functions อยู่ที่ `netlify/functions`; ใช้ `NPM_FLAGS=--include=dev`
- redirects:
  - `/api/health` → function `health`
  - `/api/*` → function `api`
  - SPA fallback
- `included_files = ["supabase/schema.sql", "network_ctf.db", "server/postgres-worker.ts"]`
- `SECRETS_SCAN_OMIT_KEYS = "AUTH_PROVIDER"`
- ไฟล์ `.pka` ที่อัปโหลดบน Netlify เก็บใน `os.tmpdir()` (`server/adminPacketTracer.ts`) **และจะหายเมื่อ function instance ถูกทิ้ง**
- `competitions.ts` ใช้ `setInterval` เป็น clock ซึ่งไม่ทำงานบน serverless (แต่ทุก request ก็อัปเดต clock อยู่แล้ว)

### Env vars (`.env.example`)
| ตัวแปร | ใช้ที่ |
|---|---|
| `NODE_ENV`, `PORT` | `server.ts`, `server/auth.ts` (cookie secure) |
| `DATABASE_URL`, `SUPABASE_DATABASE_URL` | เลือก DB (`server/postgres.ts`) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | server-side admin (`server/supabase.ts`) |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | browser + server |
| `VITE_API_URL` | client base URL (ว่างได้ถ้าใช้ domain เดียวกัน) |
| `AUTH_PROVIDER` | `local` หรือ `supabase` |
| `POSTGRES_PASSWORD`, `POSTGRES_PORT` | `docker-compose.yml` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | `server/gemini.ts` |
| `APP_ORIGINS`, `CROSS_SITE_COOKIES` | CORS ใน `server.ts` และ cookie SameSite |
| `DISABLE_HMR` | `vite.config.ts` |

ไม่พบ secret hardcode ในโค้ด (ค่า `local_dev_password` เป็นค่าสำหรับ dev ใน docker-compose)
`.gitignore` ครอบ `.env*` ไว้แล้ว

เอกสารที่ไม่ตรงกับของจริง:
- README อ้าง `railway.json` ซึ่งถูกลบไปแล้วใน commit `d7d6e2b`

---

## 9. Code conventions ที่ใช้อยู่จริง

### Backend (`server/`)
- **Router ต่อโดเมน:** `export const xxxRouter = Router()` แล้ว mount ใน `server/api.ts`
  - mount admin ด้วย `requireAdmin`
  - route สาธารณะ (auth) อยู่ก่อนบรรทัด `apiRouter.use('/api', requireAuth)` ส่วนทุกอย่างหลังจากนั้นต้อง login
- **ชื่อไฟล์:** ปนกันระหว่าง camelCase (`adminUsers.ts`, `playerProfile.ts`) และ kebab-case (`competition-scoring.ts`, `database-provider.ts`) ไฟล์ admin ใช้ `adminXxx.ts`
- **DB access:** `db.prepare(sql).get(...)` / `.all(...)` / `.run(...)` แบบ sync
  - เขียน **SQL dialect ของ SQLite** ใช้ placeholder `?`
  - บน PG จะถูกแปลงโดย `translateSql()` ใน `server/postgres-worker.ts` ด้วย regex เช่น `datetime(...)`, `date('now','localtime')`, `INSERT OR IGNORE`, alias `AS camelCase` → `AS "camelCase"`, `user.` → `app_user.`
  - `run()` บน PG จะเติม `RETURNING id` ให้ตารางใน `serialTables`
  - **SQL ใหม่ต้องอยู่ในรูปที่ translator รองรับ และต้องทดสอบทั้ง SQLite และ PG**
- **Naming ใน SQL:** คอลัมน์เป็น snake_case; response มักใช้ alias camelCase (`AS missionId`) แต่ route เก่าบางตัวยังส่ง snake_case ดิบ (เช่น `/api/missions`)
- **ชนิดข้อมูล:** boolean เป็น `INTEGER 0/1`, เวลาเป็น ISO string ใน `TEXT` (`new Date().toISOString()`), JSON เก็บเป็น `TEXT` (`topology_json`, `checklists_json`) แล้วค่อย `JSON.parse` ใน route
- **Error handling:** ห่อแต่ละ route ด้วย `try { ... } catch (err: any) { res.status(500).json({ error: err.message }) }`; validation คืน `400`/`403`/`404`/`409` ในรูป `{ error: string }`
- **Auth helpers:** `getAuthenticatedUser(req)` / `getCurrentUserId(req)`
- **Audit:** `logActivity(userId, 'EVENT_TYPE', entityType?, entityId?, metadata?)` (`server/activity.ts`)
- **ความลับ:** ใช้ destructuring ตัดฟิลด์ลับ เช่น `const { target_flag: _f, ...publicMission } = m`

### Frontend (`src/`)
- **Component:** function component ชื่อไฟล์ PascalCase
  - หน้าใช้ suffix `Page` ใน `src/pages/` และ `src/pages/admin/`
  - component แยกโฟลเดอร์ตามโดเมน
  - ส่วนใหญ่ใช้ named export (`export const XPage: React.FC<Props>` หรือ `export function`)
- **State:** `useState`/`useEffect`/`useRef` ภายในหน้า + context เดียวคือ `LanguageContext` (ไม่มี Redux/Zustand/React Query)
  - `user` และ `theme` อยู่ใน `App.tsx` แล้วส่งผ่าน props
- **เรียก API:** ผ่าน object `api` ใน `src/services/api.ts` เท่านั้น
  - ทุก method ใช้ `request<T>(endpoint, options)` ที่แนบ cookie (`credentials`) และ throw `Error(error)` เมื่อ `!ok`
  - type ของ response อยู่ใน `src/types/index.ts`
- **i18n:**
  - `const { language } = useLanguage()`
  - helper `tr(th, en)` แบบ inline หรือ `language === 'th' ? ... : ...`
  - dictionary กลางอยู่ใน `translations` ของ `LanguageContext.tsx`
  - เนื้อหาภารกิจและแข่งขันแปลผ่าน `contentLocalization.ts`
- **Styling:**
  - Tailwind utility ใน JSX + CSS แยกต่อฟีเจอร์ (`CompetitionLanding.css`, `Module01.css`, `LearningQuiz.css`) + global ใน `src/index.css` และ `src/styles/*.css`
  - icon ใช้ `lucide-react`, animation ใช้ `motion`
- **Design system:** `DESIGN.md` + `PRODUCT.md` (สัดส่วน Linear 70% / Hack The Box 30%, พื้นหลังโทน charcoal/graphite, accent สีเขียวมะนาว) มี skill `impeccable` ใน `.agents/skills/` และ hook ใน `.codex/hooks.json`
- **Path alias:** มี `@/` แต่โค้ดส่วนใหญ่ใช้ relative import
- **Format:** หลายไฟล์ (`LearningPathPage.tsx`, `competitions.ts`) เขียนเป็นบรรทัดยาวบีบอัด ไม่มี formatter กลาง ให้ทำตามสไตล์ของไฟล์นั้น

---

## 10. หนี้เทคนิคและความเสี่ยง (เรียงตามความรุนแรง)

### Critical
1. **มี Chrome profile ใน git history และถูก push ขึ้น remote แล้ว**
   - โฟลเดอร์ `.codex-preview/chrome-*/Default/` มี `Login Data`, `Login Data For Account`, `History`, `Local Storage`
   - ตอนนี้ไฟล์ถูกลบใน working tree แต่ยังไม่ commit และยังอยู่ใน history ของ `origin`
   - สิ่งที่ต้องทำ:
     - ตรวจว่า repo เป็น public หรือไม่
     - เปลี่ยนรหัสผ่านทุกบัญชีที่เคย login ใน profile นั้น
     - ล้าง history ด้วย `git filter-repo` (ต้อง force-push และต้องได้รับอนุมัติ)
2. **Flag/คำตอบ plaintext ใน repo** (F1, F2): `server/db.ts` + `network_ctf.db` ถ้า repo เป็น public ถือว่า flag ทั้ง 12 ค่ารั่วแล้ว
3. **RLS ไม่ครบใน Supabase** (F3)

### High
4. Flag ตายตัว ถูกส่งไป client หลังทำเสร็จ และใช้ซ้ำในห้องแข่งขัน (F4–F6); ไม่มี Mission Variant
5. ไม่มี rate limiting ทั้ง login (brute-force รหัสผ่าน), flag และ answer; ข้ามการตรวจ lock ได้ (F7, F8)
6. **คุณภาพ build:** `tsc` ไม่ผ่าน, ไม่มี CI, ไม่มี `npm test`, มีงานที่ยังไม่ commit บน `main` (`src/App.tsx` cache user ใน sessionStorage + `useEffect` ที่ตอนนี้เรียก `getMe()` ทุกครั้งที่เปลี่ยน path, `package.json` เพิ่ม `supabase` CLI, `network_ctf.db`)
7. **Schema drift:** `learning_module_progress` อาจไม่มีใน PG ทำให้ฟีเจอร์ progress ของหน้าเรียนรู้บน production อาจพัง **(ต้องยืนยัน)**

### Medium
8. **สถาปัตยกรรม DB:**
   - PG ใช้ bridge แบบ sync (`Atomics.wait` บล็อก event loop ทุก query) + แปลง SQL ด้วย regex จึงเปราะ
   - schema ซ้ำ 2 ที่
   - ไม่มีระบบ migration ที่แท้จริง
   - Netlify ไม่ provision schema
9. **การให้ XP ไม่อยู่ใน transaction:** `/complete` ถ้าส่งพร้อมกัน 2 request อาจได้ XP ซ้ำ
10. **ไฟล์ `.pka` ไม่ถาวรบน Netlify** และระบบส่งไฟล์ `.pka` ปลอมเมื่อยังไม่มีไฟล์จริง
11. **`err.message` ภายในถูกส่งกลับ client** (เปิดเผยรายละเอียด SQL หรือ infrastructure)
12. **Leaderboard ไม่กรอง admin และไม่แบ่งหน้า;** เปิดเผย username ของผู้ใช้ทั้งหมด
13. **Room code ใช้ `Math.random`** (6 ตัวอักษร) และ bot เป็นคะแนนจำลอง (ยอมรับได้แต่ควรระบุใน UI)

### Low
14. **โค้ดตาย:** router ที่ไม่ได้ mount, หน้าที่ไม่ได้ผูก route, component ที่อ้าง API ที่ไม่มี
15. **ความสะอาดของ repo:** ไฟล์ขยะที่ root, ชื่อ package `react-example`, เอกสาร (README และ `docs/database-and-auth.md`) ไม่ตรงกับโค้ด
16. **ไม่เปิด TypeScript `strict`** และใช้ `any` มาก
17. **Level threshold และ coin reward hardcode** อยู่ใน route

---

## 11. ภาคผนวก: คำสั่งที่ใช้ในการสำรวจ
- `git ls-files`, `git status`, `git log`, `git diff --stat`
- `grep` หา route และ `req.body` / `req.query`
- `npx tsc --noEmit` (พบ 5 errors)
- อ่านไฟล์ `server/*.ts`, `supabase/schema.sql`, `netlify.toml`, `vite.config.ts`, `src/App.tsx`, `src/services/*`
