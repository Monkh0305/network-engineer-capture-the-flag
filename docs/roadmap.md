# Roadmap: Network Engineer CTF

> ปรับตามสถานะจริงจาก `docs/codebase-audit.md` (2026-12-15) **ข้ามสิ่งที่เสร็จแล้ว**:
> login email/Google, dashboard, ภารกิจ 12 ข้อ (เนื้อหา), hint, XP/Level, achievement, leaderboard, ห้องแข่งขัน + bot, admin dashboard ส่วนใหญ่, TH/EN, dark/light
>
> ป้าย: **P0** ต้องทำก่อนเปิดใช้จริง · **P1** สำคัญ · **P2** ควรทำ · **P3** ทำได้ภายหลัง
> 🧑 = ต้องให้คนทำหรือตัดสินใจ · 🔒 = ต้องรอ PM อนุมัติก่อนเริ่ม

---

## Phase 0: Security & hygiene เร่งด่วน (ทำก่อนทุกอย่าง)

| # | งาน | P | เจ้าของ | หมายเหตุ |
|---|---|---|---|---|
| 0.1 | ตรวจว่า GitHub repo เป็น public หรือไม่ แล้ว **rotate รหัสผ่านและ session ของบัญชีที่เคย login ใน Chrome profile `.codex-preview/`** | P0 | 🧑 PM | ทำทันที ไม่ต้องรอการล้าง history |
| 0.2 | วางแผนล้าง `.codex-preview/` และ `network_ctf.db` ออกจาก git history (`git filter-repo`) + force-push + แจ้งคนที่ clone ไว้ | P0 | devops-engineer (แผน) → 🧑🔒 PM | เขียน history ใหม่จึงต้องได้รับอนุมัติ |
| 0.3 | ตรวจ grants และ RLS บน Supabase จริง (Security Advisor) แล้วเพิ่ม migration ใหม่ `010_enable_rls_all_tables`: เปิด RLS ทุกตารางใน `public` (ไม่มี policy) | P0 | db-auth-engineer → 🧑 รันบน Supabase | server เชื่อมต่อเป็น owner อยู่แล้วจึงไม่กระทบแอป |
| 0.4 | เลิกส่ง `target_flag` ไป client ใน `/api/missions`, `/api/missions/:id` และ response ของ `/complete` (ตัดฟิลด์ใน response และแก้ UI ที่ใช้) | P0 | backend-dev + frontend-dev | อัปเดต `api-contract.md` ก่อน |
| 0.5 | commit หรือ stash งานที่ค้างบน `main` (`src/App.tsx`, `package.json`, `.codex-preview` ที่ลบแล้ว) ให้เรียบร้อย | P0 | 🧑 PM ตัดสินใจ | `network_ctf.db` ไม่ควร commit เพิ่ม |
| 0.6 | เลิก track `network_ctf.db` (`git rm --cached`) + ย้าย seed flag จริงออกจาก `server/db.ts` ไปเป็นค่าจาก env หรือ seed ที่อยู่นอก git + เปลี่ยน flag ทั้ง 12 ค่าใหม่ | P0 | devops-engineer + db-auth-engineer 🔒 | กระทบ dev seed และ `netlify.toml included_files`; flag เดิมถือว่ารั่วแล้ว |

## Phase 1: Foundation (คุณภาพและความปลอดภัยพื้นฐาน)

| # | งาน | P | เจ้าของ |
|---|---|---|---|
| 1.1 | แก้ `tsc` 5 errors (`server/playerProfile.ts`, `LabDownloads.tsx`, `AdminLearningLabFile.tsx`): mount หรือลบโค้ดตายตามที่ PM เลือก | P1 | backend-dev + frontend-dev |
| 1.2 | เพิ่ม script `npm test` + GitHub Actions (`npm ci` → lint → test → build) | P1 | devops-engineer + qa-tester |
| 1.3 | เพิ่ม `learning_module_progress` ใน `supabase/schema.sql` ด้วย migration ใหม่ (ตอนนี้ฟีเจอร์ progress ของหน้าเรียนรู้น่าจะพังบน PG) | P1 | db-auth-engineer |
| 1.4 | rate limit ที่ `/api/auth/login`, `/api/missions/:id/complete`, `/answer` และ competition `/flag`, `/answer` | P1 | backend-dev 🔒 (ถ้าต้องเพิ่ม dependency) |
| 1.5 | ตรวจสถานะ `locked` ใน `/questions`, `/answer`, `/complete`; จำกัดการตอบ MCQ ซ้ำ (หรือหักคะแนน) | P1 | backend-dev (+ assessment-designer กำหนดกติกา) |
| 1.6 | ห่อการให้ XP/coins/achievement ใน `/complete` ด้วย transaction หรือ guard กันการให้ซ้ำ | P1 | backend-dev + db-auth-engineer |
| 1.7 | โค้ดใหม่หยุดส่ง `err.message` ภายในไป client (ใช้ helper กลางแบบ minimal) | P2 | backend-dev |
| 1.8 | ตัดสินใจแนวทาง migration ระยะยาว (คงแบบปัจจุบัน หรือย้ายไป `supabase/migrations/`) และขั้นตอน provision Supabase สำหรับ Netlify | P2 | db-auth-engineer → 🧑🔒 PM |

## Phase 2: Feature gaps

| # | งาน | P | เจ้าของ |
|---|---|---|---|
| 2.1 | **Pre/Post-test ให้ใช้งานได้:** ผูก route `AssessmentPage` (ผู้เรียน) + `/admin/assessments` (`AdminAssessmentsPage` + เมนูใน `adminNavigation.ts`) | P1 | frontend-dev |
| 2.2 | **คลังข้อสอบ Pre/Post:** blueprint + เพิ่มจาก 8 เป็นอย่างน้อย 20–30 ข้อครอบคลุม 6 โมดูล; ตัดสินใจว่าใช้ข้อคู่ขนานหรือชุดเดียวกัน | P1 | assessment-designer → 🧑 PM ตัดสินใจ |
| 2.3 | **Mission Variant:** ใช้ตาราง `variants`/`flags` ที่มีอยู่ เก็บ flag เป็น hash (HMAC พร้อม secret จาก env), สุ่มหรือกำหนด variant ต่อผู้ใช้, บันทึกทุกการส่งใน `flags`, admin จัดการ variant | P1 | db-auth-engineer + backend-dev + frontend-dev + content 🔒 (กระทบโครงสร้าง) |
| 2.4 | **แยก flag ของห้องแข่งขัน** ออกจากโหมดฝึก (ใช้ variant หรือ flag ต่อห้อง) และเอา `answerMask` ออกหรือลดข้อมูลที่เผย | P1 | backend-dev + db-auth-engineer |
| 2.5 | **ไฟล์ `.pka` จริง 12 ภารกิจ:** content เขียน Lab spec ต่อภารกิจ → คนสร้างและทดสอบใน Packet Tracer → อัปโหลดผ่าน Admin | P1 | network-content-designer (spec) → 🧑 คน |
| 2.6 | ที่เก็บไฟล์ `.pka` แบบถาวร (Supabase Storage) แทน tmp ของ Netlify; เลิกส่ง XML stub ปลอม (แสดง "ยังไม่มีไฟล์แล็บ" แทน) | P1 | backend-dev + devops-engineer 🔒 |

## Phase 3: Polish

| # | งาน | P | เจ้าของ |
|---|---|---|---|
| 3.1 | หน้าเรียนรู้แบบยาวของโมดูล 05 (DHCP/DNS) และ 06 (Troubleshooting) ให้เทียบเท่า 01–04 | P2 | network-content-designer + frontend-dev |
| 3.2 | Leaderboard: กรอง admin, limit/paginate, แสดงอันดับตัวเอง | P2 | backend-dev + frontend-dev |
| 3.3 | หน้า `/admin/settings` (หรือซ่อนเมนูถ้ายังไม่ใช้) | P3 | frontend-dev |
| 3.4 | แปลข้อความ error จาก server เป็น TH/EN ฝั่ง client | P2 | frontend-dev |
| 3.5 | ตรวจ a11y (keyboard, focus, contrast, reduced-motion) ตาม `PRODUCT.md` | P2 | frontend-dev + qa-tester |
| 3.6 | ทำความสะอาด repo: ไฟล์ขยะที่ root, ชื่อ package, README (ลบส่วน Railway), `docs/database-and-auth.md` ให้ตรงกับโค้ด | P3 | devops-engineer |
| 3.7 | ป้ายบอกใน UI ว่า bot ในห้องแข่งขันเป็นคะแนนจำลอง | P3 | frontend-dev |

## Phase 4: Ops & research

| # | งาน | P | เจ้าของ |
|---|---|---|---|
| 4.1 | Backup และ restore ของ Supabase + เอกสารขั้นตอน | P2 | devops-engineer + 🧑 |
| 4.2 | Monitoring และ health alert (`/api/health`), ลด log ที่มีข้อมูลส่วนบุคคล | P3 | devops-engineer |
| 4.3 | Export รายงานวิจัย (pre/post, normalized gain, เวลาเรียน, การใช้ hint) เป็น CSV จาก admin | P2 | backend-dev + assessment-designer |
| 4.4 | 🔒 พิจารณาลดความเปราะของ PG bridge (sync `Atomics.wait` + regex SQL) ในระยะยาว | P3 | db-auth-engineer (แผนเท่านั้น) |

---

## ลำดับที่แนะนำ (สัปดาห์แรก)
1. 0.1 rotate credential (คน) และ 0.3 ตรวจ RLS บน Supabase (ทำขนานกันได้)
2. 0.4 เลิกส่ง flag ไป client (งานเล็ก ความเสี่ยงต่ำ)
3. 0.5 จัดการงานที่ค้างบน main → 0.2/0.6 ล้าง history และย้าย flag (รออนุมัติ)
4. 1.1 + 1.2 ให้ lint และ CI เป็นสีเขียว เพื่อเป็นตาข่ายรองรับสำหรับงาน Phase 2
