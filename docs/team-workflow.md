# Team Workflow: Network Engineer CTF

> ผู้ตัดสินใจ: **Project Manager (PM)** · ผู้วางแผนและกระจายงาน: **Tech Lead / Orchestrator** · ผู้ลงมือทำ: **AI subagents** ใน `.claude/agents/` + **คน** (สำหรับงานที่ AI ทำไม่ได้)

## 1. ทีม

| Agent | ขอบเขต | Tools |
|---|---|---|
| `network-content-designer` | เนื้อหาบทเรียนและภารกิจ, คำแปล, Lab spec (`src/content/learning/*`, seed ใน `server/db.ts`, `contentLocalization.ts`) | Read, Write, Edit, Grep, Glob |
| `frontend-dev` | UI React + **UI/UX** (design system, a11y, TH/EN, dark/light) (`src/**`, `DESIGN.md`, `PRODUCT.md`); ใช้ skill `frontend-design` ได้ แต่ต้องยึด `DESIGN.md` เป็นหลัก | Read, Write, Edit, Bash, Grep, Glob, Skill |
| `backend-dev` | Express API และ logic (`server/*.ts`, `server.ts`, `netlify/functions`) | Read, Write, Edit, Bash, Grep, Glob |
| `db-auth-engineer` | schema/migration, PG bridge, RLS, Auth/session, Variant และการ hash flag | Read, Write, Edit, Bash, Grep, Glob |
| `qa-tester` | lint, build, tests, flow checklist | Read, Write, Edit, Bash, Grep, Glob |
| `devops-engineer` | Netlify, CI, env, docker, ความสะอาดของ repo | Read, Write, Edit, Bash, Grep, Glob |
| `assessment-designer` | ข้อสอบ Pre/Post-test และคำถามในภารกิจ, blueprint, เกณฑ์วิจัย | Read, Write, Edit, Grep, Glob |
| `security-reviewer` | ตรวจความปลอดภัยแบบอ่านอย่างเดียว | Read, Grep, Glob |

**การตัดสินใจเรื่องบทบาท (2026-12-15):**
- `ui-ux-designer` ถูก**รวมเข้ากับ `frontend-dev`** เพราะโปรเจกต์มี design system แล้ว (`DESIGN.md`, `PRODUCT.md`, skill `impeccable` ใน `.agents/skills/`) และ UI ถูก redesign ไปมากแล้ว งาน UX ที่เหลือส่วนใหญ่ผูกกับโค้ด
- ถ้าในอนาคตมีงาน redesign ใหญ่ ให้เสนอ PM เพื่อแยกบทบาทกลับมา

**งานที่ต้องให้คนทำ (AI ห้ามทำ):**
- สร้างและทดสอบไฟล์ `.pka`/`.pkt` ใน Cisco Packet Tracer
- ตั้งค่า dashboard ของ Supabase, Netlify และ Google Cloud (OAuth)
- rotate credential และรหัสผ่าน
- อนุมัติการเขียน git history ใหม่และการ force-push
- รัน migration บน Supabase production
- ตัดสินใจเรื่องข้อสอบชุดจริงที่ใช้เก็บข้อมูลวิจัย

## 2. Flow มาตรฐานของงาน 1 ชิ้น

```
PM ส่งงาน
  │
  ▼
① Tech Lead: อ่านโค้ดที่เกี่ยวข้อง → แตกงาน → ประเมินขนาด
  │   งานใหญ่หรือกระทบโครงสร้าง?  ──ใช่──► เสนอแผนให้ PM → รออนุมัติ
  ▼
② สร้าง branch (feat/… fix/… chore/…) จาก main ที่สะอาด (ไม่แตะงานที่ยังไม่ commit ของคนอื่น)
  ▼
③ อัปเดต docs/api-contract.md (ถ้ามีการแตะ API) → ติดป้าย (planned)
  ▼
④ db-auth-engineer   : migration ใหม่ (schema.sql ต่อท้าย + migrateXxx + schema_migrations), RLS
⑤ backend-dev        : route/logic + test ใน scripts/*.test.mjs
⑥ frontend-dev       : api.ts + types + หน้า/คอมโพเนนต์ (TH/EN, dark/light, a11y)
⑦ network-content-designer / assessment-designer : เนื้อหาและข้อสอบ (ถ้าเกี่ยว)
  ▼
⑧ qa-tester          : lint (ห้ามมี error เพิ่ม), build, tests, flow checklist
  ▼
⑨ security-reviewer  : checklist ความปลอดภัย → ผ่าน / ผ่านแบบมีเงื่อนไข / ไม่ผ่าน
  │   ไม่ผ่าน → กลับไปขั้น ④–⑦
  ▼
⑩ Tech Lead: เอาป้าย (planned) ออกจาก contract → รายงาน PM → commit/PR เมื่อ PM สั่ง
```

- ขั้น ④–⑦ ทำเฉพาะส่วนที่งานเกี่ยวข้อง
- ถ้าไม่ขึ้นต่อกันให้ทำขนานกันได้ (เช่น เนื้อหากับ UI)
- **ทุก agent ต้องอ่านโค้ดที่เกี่ยวข้องก่อนแก้ และแก้แบบน้อยที่สุดให้เข้ากับสไตล์เดิม** ห้าม refactor ใหญ่โดยไม่ได้รับอนุมัติ

## 3. งานแบบไหนต้องรออนุมัติจาก PM
- เปลี่ยน schema ที่กระทบข้อมูลเดิม, เปลี่ยน DB layer (เช่น async, เลิก SQLite) หรือย้ายไปใช้ `supabase/migrations/`
- เปลี่ยน auth หรือ session flow, เพิ่ม OAuth provider
- เพิ่มหรือลบ dependency, เปลี่ยน build/deploy platform
- refactor ข้ามหลายไฟล์, แตกไฟล์ใหญ่ (`server/api.ts`, `server/db.ts`), reformat
- ลบฟีเจอร์ route หรือ endpoint
- ทุกอย่างที่เขียน git history ใหม่, force-push, แก้ข้อมูลหรือ env บน production

## 4. RACI (ย่อ)
R = ลงมือทำ · A = รับผิดชอบผลลัพธ์ · C = ต้องปรึกษา · I = แจ้งให้ทราบ

| งาน | Content | Frontend | Backend | DB/Auth | QA | DevOps | Assess. | Security | Tech Lead | PM |
|---|---|---|---|---|---|---|---|---|---|---|
| API contract | | C | R | C | I | | | C | A | I |
| Schema / RLS / migration | | | C | R | C | C | | C | A | A* |
| Endpoint / logic | | C | R | C | C | | | C | A | I |
| หน้า UI / UX | C | R | C | | C | | C | | A | I |
| เนื้อหาภารกิจ / บทเรียน | R | C | C | | C | | C | C | A | I |
| ข้อสอบ Pre/Post | C | C | C | | C | | R | C | A | A* |
| CI / Deploy / env | | | C | C | C | R | | C | A | A* |
| ไฟล์ `.pka` | C (spec) | | | | | | | | A | R (คน) |

\* PM อนุมัติเมื่อเป็นงานใหญ่หรือกระทบโครงสร้าง

## 5. Definition of Done
- [ ] `docs/api-contract.md` ตรงกับโค้ด (ถ้ามีการแตะ API)
- [ ] ไม่มี flag หรือเฉลยใน response ของ learner, ในซอร์สฝั่ง client หรือในไฟล์ที่ commit
- [ ] ไม่มี secret hardcode; env ใหม่อยู่ใน `.env.example`
- [ ] schema เปลี่ยนด้วย migration ใหม่เท่านั้น (ทั้ง `schema.sql` และ `db.ts`); ทดสอบทั้ง SQLite และ PG ถ้าแตะ SQL
- [ ] ข้อความใหม่มีทั้ง TH และ EN; UI ใช้ได้ทั้ง dark และ light
- [ ] `npm run lint` ไม่มี error เพิ่มจาก baseline, `npm run build` ผ่าน, test ผ่าน
- [ ] `qa-tester` ผ่าน และ `security-reviewer` ให้ผล ✅ หรือ ⚠️
- [ ] รายงาน PM แล้ว

## 6. Template รายงาน PM (สั้น)
```
งาน: <ชื่อ> · branch: <ชื่อ branch>
✅ เสร็จ: <สิ่งที่ทำ 1–3 บรรทัด>  (QA: lint x→y, build ✓, tests n/n · Security: ✅/⚠️/⛔)
⛔ ติด: <ถ้ามี>
❓ ต้องตัดสินใจ: <ตัวเลือก + ข้อเสนอแนะ>
```

## 7. Branch และ commit
- ห้ามทำงานบน `main` ตรง ๆ ก่อนแก้ต้องสร้าง branch ใหม่ (หรือ commit งานที่ค้างก่อน ตามที่ PM สั่ง)
- รูปแบบชื่อ branch: `feat/<เรื่อง>`, `fix/<เรื่อง>`, `chore/<เรื่อง>`, `docs/<เรื่อง>`, `security/<เรื่อง>`
- commit และ PR ทำเมื่อ PM สั่งเท่านั้น; ข้อความ commit เป็นภาษาอังกฤษแบบสั้นตามรูปแบบเดิมใน `git log` (เช่น "Handle PostgreSQL dashboard dates safely")
