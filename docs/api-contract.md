# API Contract: Network Engineer CTF

> สร้างจาก endpoint ที่มีอยู่จริงใน repo ณ 2026-12-15 (`main` @ `e69645e`)
> แหล่งข้อมูล: `server/api.ts`, `server/admin*.ts`, `server/competitions.ts`, `server/gemini.ts`, `server.ts`, `netlify/functions/*`
> client wrapper: `src/services/api.ts` · type ของ response: `src/types/index.ts`

## กติกาการใช้เอกสารนี้

- **ทุกฟีเจอร์ใหม่ต้องเริ่มที่ไฟล์นี้:** เขียนหรืออัปเดต contract ก่อน แล้วค่อยแก้ server และ client
- ทุก endpoint ที่เพิ่มหรือแก้ ต้องระบุให้ครบ: method, path, auth, input, output และ error codes
  - ถ้าเป็น endpoint ใหม่ ให้ติดป้าย `(planned)` จนกว่าจะ merge
- **ห้ามมีฟิลด์ลับใน response ของ learner:** `target_flag`, `flag_hash`, `correct_answer`, `password_hash`, `token_hash`, `supabase_user_id`
  - ถ้าจำเป็นต้องส่ง ต้องเขียนเหตุผลไว้ในหัวข้อ "ข้อยกเว้นที่รู้แล้ว"
- เมื่อแก้ endpoint ต้องอัปเดต 3 ที่ให้ตรงกัน: ไฟล์นี้, `src/services/api.ts`, `src/types/index.ts`

## ข้อตกลงร่วม

| หัวข้อ | ค่า |
|---|---|
| Base URL | ใช้ domain เดียวกับ frontend (`/api/...`); ถ้าแยก domain ให้ตั้ง `VITE_API_URL` |
| Auth | ใช้ cookie `network_ctf_session` (httpOnly, SameSite=lax หรือ none เมื่อ `CROSS_SITE_COOKIES=true`, อายุ 7 วัน); client ส่ง `credentials` อัตโนมัติผ่าน `request<T>()` |
| ระดับสิทธิ์ | **public** = ไม่ต้อง login · **user** = ผ่าน `requireAuth` (global ที่ `apiRouter.use('/api', requireAuth)`) · **admin** = `requireAuth` + `requireAdmin` (role `admin`) |
| Body | `application/json` ยกเว้นการอัปโหลดไฟล์ Packet Tracer (`multipart/form-data`) |
| Error | `{ "error": string }` พร้อม status `400` (validation), `401` (ยังไม่ login / credential ผิด), `403` (ไม่มีสิทธิ์ / ถูกปิด), `404`, `409` (สถานะขัดแย้ง), `410` (ไฟล์หาย), `429` (rate limit, มีแค่ AI), `500` (ส่ง `err.message` ภายในกลับมาด้วย ⚠), `502/503` (AI / Supabase); error ที่หลุดจาก route (รวม JSON body ผิดรูปแบบ) ได้ `{ error: 'Invalid request' }` (คง 4xx เดิม) หรือ 500 `{ error: 'Internal error' }` ไม่มี stack trace |
| Naming | route เก่าส่งคอลัมน์ snake_case ดิบ (เช่น `/api/missions`) ส่วน route ใหม่และ admin ใช้ camelCase **endpoint ใหม่ให้ใช้ camelCase** |
| เวลา | ISO-8601 string |

---

## 1. Health

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/health` (standalone `server.ts`) | public | `{ status: 'ok'\|'degraded', service, database: { provider: 'postgresql'\|'sqlite', status, error? }, timestamp }`; คืน 503 เมื่อ DB ล่ม |
| GET | `/api/health` (Netlify → `netlify/functions/health.ts`) | public | เหมือนข้างบน |

## 2. Auth (`server/api.ts`)

| Method | Path | Auth | Input | Response / หมายเหตุ |
|---|---|---|---|---|
| POST | `/api/auth/register` | public | `{ username (≥3), email, password (≥8) }` | `{ user }` + ตั้ง cookie; 409 เมื่อซ้ำ; ถ้า `AUTH_PROVIDER=supabase` จะสร้าง user ใน Supabase ด้วย; ปลดล็อกภารกิจลำดับ 1 |
| POST | `/api/auth/login` | public | `{ email (หรือ username), password }` | `{ user }` + cookie; 401/403 |
| POST | `/api/auth/oauth/supabase` | public | Header `Authorization: Bearer <supabase access token>` | `{ user }` + cookie; email ต้อง verified; 409 เมื่อ email ผูกกับ identity อื่น; 503 เมื่อยังไม่ได้ตั้งค่า Supabase |
| POST | `/api/auth/logout` | public (อ่าน cookie) | – | `{ success: true }` |
| POST | `/api/auth/reset-password` | public | `{ token, password (8–72) }` | `{ success: true }`; token มาจาก admin (`/api/admin/users/:id/password-reset`); ถ้า `AUTH_PROVIDER=supabase` และบัญชีผูก Supabase แล้ว จะเปลี่ยนรหัสใน Supabase Auth ด้วย; ลบ session เดิมทั้งหมด |
| POST | `/api/auth/forgot-password` | public | `{ email }` (อีเมลหรือ username) | `{ success: true }` เสมอ ไม่บอกว่ามีบัญชีหรือไม่; ให้ Supabase ส่งอีเมลลิงก์ไป `<APP_ORIGINS ตัวแรก>/reset-password`; 400 input ผิด, 429 ขอถี่เกิน (5 ครั้ง/15 นาที ต่อ IP และต่อบัญชี; limiter เป็น in-memory แยกตาม instance บน Netlify จึงกันได้ไม่เต็มที่), 503 เมื่อไม่ได้ใช้ `AUTH_PROVIDER=supabase` หรือไม่มี `PASSWORD_RESET_REDIRECT_URL`/origin https ใน `APP_ORIGINS`; ตอบช้าอย่างน้อย 1.2 วินาทีเสมอเพื่อไม่ให้เดาบัญชีจากเวลา |
| POST | `/api/auth/reset-password/supabase` | public | Header `Authorization: Bearer <supabase recovery access token>`, `{ password (8–72) }` | `{ success: true }`; 403 บัญชีถูกปิด; token ต้องเป็น session จากลิงก์ recovery (`amr` มี `recovery`) มิฉะนั้น 403; 401 token ไม่ถูกต้อง, 404 ไม่มีบัญชีที่ผูกกับ identity นี้, 400 Supabase ปฏิเสธรหัส, 503 ไม่ได้ใช้ Supabase; เปลี่ยนรหัสทั้ง Supabase Auth และ `users.password_hash` (scrypt) แล้วลบ session เดิม |
| GET | `/api/auth/me` | user | – | `{ user: User }` |

`User` = `{ id, username, email, role, is_active, last_activity, level, xp, coins, streak, created_at }`

**`streak` (วันต่อเนื่อง, migration 017):**
- ผู้ใช้ใหม่เริ่มที่ `0` (response ของ register ยังเป็น 0 จนกว่าจะมี request แรกที่ผ่าน `requireAuth`; การ sign-in ด้วย OAuth นับเป็นกิจกรรม จึงได้ 1 ทันที)
- "วันที่มีกิจกรรม" = วันที่มี request ที่ผ่าน `requireAuth` (รวม `/api/auth/me`, `/api/progress`) หรือ login/OAuth สำเร็จ นับตามปฏิทิน **Asia/Bangkok (UTC+7)**
- อัปเดตได้ไม่เกินวันละครั้ง (คอลัมน์ภายใน `users.last_active_date` = `YYYY-MM-DD` ไม่ส่งไป client): วันเดียวกัน = ไม่เปลี่ยน, วันถัดไป = +1, ห่าง ≥ 2 วัน = กลับเป็น 1, ค่า 0 (ใหม่/ถูก reset) = 1
- ผู้ใช้เก่าที่ยังไม่มี `last_active_date` ใช้วันของ `last_activity` แทนในครั้งแรก
- ค่า streak ของผู้ใช้ที่ไม่ได้เข้าใช้จะถูก reset แบบ lazy ตอนมีกิจกรรมครั้งถัดไป (leaderboard จึงอาจแสดงค่าเก่าของคนที่หายไป)

## 3. Learning progress / activity (`server/api.ts`)

| Method | Path | Auth | Input | Response |
|---|---|---|---|---|
| GET | `/api/learning/modules/progress` | user | – | `{ progress: [{ moduleId, status, progressPercent, completedAt }] }` |
| PUT | `/api/learning/modules/:moduleId/progress` | user | `{ progressPercent: 0–100 }`; `moduleId` ต้องเป็น `01`–`17` (planned: เดิม `01`–`06` ทำให้บท 07–17 บันทึกความคืบหน้าไม่ได้) | `{ moduleId, status, progressPercent, completedAt }` ⚠ ตาราง `learning_module_progress` ไม่มีใน `supabase/schema.sql` |
| POST | `/api/learning/heartbeat` | user | `{ active: boolean, sessionType: 'mission'\|'learning_path'\|'assessment'\|'packet_tracer'\|'other_learning', missionId? }` | `{ active, sessionId?, activeSeconds? }` |
| GET | `/api/learning/labs` | user | – | `{ labs: [{ moduleId, filename, size, updatedAt, downloadUrl }] }` (`server/learningLabs.ts`, mount ที่ `/api/learning/labs`); แสดงเฉพาะบทที่มีไฟล์อยู่จริงบน storage, ยังไม่มีไฟล์ = `{ labs: [] }` (ไม่ใช่ error) |
| GET | `/api/learning/labs/:moduleId/download` | user | `moduleId` `01`–`17` | ไฟล์ `.pkt`/`.pka` แบบ attachment (ชื่อไฟล์เดิม); 400 moduleId ผิด, 404 ยังไม่มีไฟล์; log `PACKET_TRACER_DOWNLOADED` |
| PUT | `/api/learning/labs/:moduleId/file` | admin | `multipart/form-data` field `file` (`.pkt`/`.pka`, ≤ 25 MB, ไม่ใช่ text/XML) | `{ lab: LearningLabFile }` แทนที่ไฟล์เดิมของบทนั้น; 400 moduleId/ชื่อไฟล์/ชนิดไฟล์ผิดหรือไฟล์ว่าง, 403 ไม่ใช่ admin, 413 ใหญ่เกิน, 500 บันทึกไม่ได้; log `PACKET_TRACER_UPLOADED`/`PACKET_TRACER_REPLACED`; ตาราง `learning_module_labs` (migration 015) ⚠ บน Netlify ไฟล์อยู่ใน `os.tmpdir()` ซึ่งไม่ถาวร; ข้อความ error ของ upload เป็นข้อความทั่วไป (ไม่เผย path), 500 `{ error: 'Unable to save the lesson file' }` |

## 4. Missions / progress / gamification (`server/api.ts`)

| Method | Path | Auth | Input | Response / หมายเหตุ |
|---|---|---|---|---|
| GET | `/api/missions` | user | – | `{ missions: Mission[] }` (เฉพาะ `published`) พร้อม `status`, `score`, `xp_earned`, `topology`, `checklists`, `completionPercentage` ⚠ ส่ง `target_flag` เมื่อ `status==='completed'` |
| GET | `/api/missions/:id` | user | – | `{ mission, tasks, hints }`; ถ้า `unlocked` จะเปลี่ยนเป็น `in_progress` และ log `MISSION_STARTED`; `hints[].hint_text` เป็น null จนกว่าจะเปิด ⚠ ส่ง `target_flag` เมื่อ completed ⚠ ไม่ตรวจ `locked` |
| GET | `/api/missions/:id/questions` | user | – | `{ questions: [{ id, mission_id, question, option_a..d, selected_answer, is_correct, root_cause?, explanation? }] }` (root_cause/explanation ส่งเฉพาะเมื่อตอบถูก) ไม่ส่ง `correct_answer` |
| POST | `/api/missions/:id/answer` | user | `{ questionId, selectedAnswer: 'A'..'D' }` | `{ isCorrect, rootCause, explanation, selectedAnswer }` ⚠ ตอบใหม่ได้ไม่จำกัด |
| POST | `/api/missions/:id/hint` | user | `{ hintId }` | `{ hintId, hintOrder, hintText, xpPenalty }`; log `HINT_USED` |
| POST | `/api/missions/:id/complete` | user | `{ submittedFlag }` | สำเร็จ: `{ success: true, message, flag, xpEarned, coinsEarned, penalty, user, nextMissionId }`; 403 เมื่อยังตอบคำถามไม่ครบ; 400 เมื่อ flag ผิด (`{ success:false, error }`); XP = `max(30, xp_reward − hint penalty)` ให้ครั้งแรกครั้งเดียว ⚠ คืน `flag` ใน response ⚠ ไม่ตรวจ `locked` ⚠ ไม่มี transaction และไม่มี rate limit |
| GET | `/api/progress` | user | – | `{ user, stats: { level, totalXp, completedMissions, totalMissions, flagsCaptured, currentStreak (= `user.streak`, ไม่ fallback เป็น 1) }, continueMission, categories[], recommendedMissions[] }` |
| GET | `/api/learning-paths` | user | – | `{ paths: UserLearningPath[] }` (stages + missions + `prerequisiteMet`) |
| GET | `/api/achievements` | user | – | `{ achievements: (Achievement & { is_unlocked, unlocked_at })[] }` |
| GET | `/api/leaderboard` | user | – | `{ leaderboard: [{ rank, id, username, level, xp, flags, completedMissions, isCurrentUser }] }` ⚠ รวม admin และไม่ limit |

## 5. Assessment: Pre/Post-test (`server/api.ts`)

| Method | Path | Auth | Input | Response |
|---|---|---|---|---|
| GET | `/api/assessment/questions?type=pretest\|posttest` | user | – | `{ assessment: { id, title, assessmentType, description } \| null, questions: [{ id, category, question, option_a..d }] }` (ไม่ส่ง `correct_answer`) |
| POST | `/api/assessment/pretest` | user | `{ answers: { [questionId]: 'A'..'D' } }` (ต้องตอบครบทุกข้อ) | `{ assessmentType, assessmentId, score (%), correctCount, totalQuestions }` |
| POST | `/api/assessment/posttest` | user | เหมือน pretest | เหมือน pretest |
| GET | `/api/assessment/results` | user | – | `{ pretest: { score, completedAt } \| null, posttest: … \| null, improvement: number \| null }` |

> UI ของผู้เรียน (`src/pages/AssessmentPage.tsx`) ยังไม่ได้ผูก route

## 6. Packet Tracer lab download (`server/api.ts`)

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/api/download/lab/mission/:missionId` | user | ไฟล์ `.pka`/`.pkt` ที่ admin อัปโหลด หรือ **XML stub ปลอม** ถ้ายังไม่มีไฟล์; 404, 410; log `PACKET_TRACER_DOWNLOADED` |
| GET | `/api/download/lab/:filename` | user | เหมือนข้างบน แต่ค้นจาก `missions.packet_tracer_file` |

## 7. Competitions (`server/competitions.ts`, mount ที่ `/api/competitions`, ทุก route ต้องเป็น user)

`CompetitionRoomState` = `{ room: { id, code, missionId, missionTitle, …, status: 'waiting'|'lobby'|'countdown'|'running'|'finished'|'cancelled', durationSeconds, startedAt, remainingSeconds, roomName, maxParticipants }, missions[], members[] (รวม bot ที่ `userId` ติดลบ), isHost, serverTime, solvedMissionIds }`

กติกาการแข่งขัน:
- **host ไม่ใช่ผู้แข่งขัน:** สร้างห้องแล้ว `members` ว่าง, host ไม่นับในความจุ `maxParticipants`, host ที่ไม่มีแถวสมาชิกเรียก variant / lab / flag / hint / answer / finish ได้ 409 `The host is not a participant in this competition` (ไม่มีทางเข้าร่วมแข่งเอง). ห้องเก่าที่ host มีแถวสมาชิกอยู่แล้ว (ก่อนการเปลี่ยนนี้) ถือว่า host เป็นผู้เล่น: เห็นอันดับสดแบบผู้เล่น (ไม่เห็นฟิลด์ละเอียดของคนอื่นจนจบ) และเรียก `/end` ได้ 403
- **(planned) อันดับสดระหว่างแข่ง (proposal 2.3.1.7 / 2.4.4):** ทุกสถานะห้อง ทั้งผู้เล่นและ host เห็น `score`/`rank` และ `members` เรียงตามอันดับ (ไม่ใช่ตามเวลาเข้าห้อง); `missions[].scoreValue`, `hints[].penalty`, `totalPenalty` และ `score/awardedScore/penalty` ใน response ของ flag ส่งให้ผู้เล่นด้วย
  - ก่อนห้อง `finished`/`cancelled` แถวของผู้เล่นอื่น/bot (`CompetitionLiveMember`) มีเฉพาะ `{ userId, username, joinedAt, isBot, avatar, isCurrentUser, rank, score, solvedCount, status: 'active'\|'finished'\|'disqualified' }` (ไม่มี correctCount, lastSolvedAt, hintsUsed, elapsedMs, finishedAt, botDifficulty, isDisqualified); `avatar` = ชื่อไอคอนของ bot, ผู้เล่นจริง = `null` (ไม่ส่งรูปโปรไฟล์ใน state เพื่อไม่ให้ payload ใหญ่)
  - แถวของตัวเองและมุมมองของ host ที่ไม่ได้แข่ง มีทุกฟิลด์ (`CompetitionMember`); ห้องที่จบแล้วทุกคนเห็นทุกฟิลด์ (เหมือนเดิม)
  - ไม่มี response ใดของห้องที่ส่ง flag, variant id/ชื่อ ของคนอื่น, คำตอบที่ส่ง หรือข้อความ hint ของคนอื่น
- `solvedMissionIds: number[]` = ภารกิจที่ผู้เรียกแก้แล้วในห้องนี้
- **คะแนน:** ภารกิจละ `scoreValue` = 1000 + โบนัสเวลา `floor(500 × เวลาห้องที่เหลือ/เวลาห้องทั้งหมด)` − penalty ของ hint ของภารกิจนั้น (หักครั้งเดียวต่อภารกิจ, ไม่ต่ำกว่า 0); hint ของภารกิจที่ยังไม่แก้ไม่หักคะแนน; `/answer` และ `/finish` ไม่เปลี่ยนคะแนน; timeout เก็บคะแนนที่ได้ไว้
- **อันดับ:** เรียง score → solvedCount → lastSolvedAt เร็วกว่า; ค่าเท่ากันได้อันดับร่วมกัน; ผู้ถูกตัดสิทธิ์อยู่ท้าย
- **จบอัตโนมัติ (`endReason: 'all_finished'`):** เมื่อมีผู้แข่งขันอย่างน้อย 1 (สมาชิกที่ไม่ได้ออก หรือ bot) และไม่มีสมาชิก/bot ที่ยัง `active` (ผู้ถูกตัดสิทธิ์ไม่ขวาง, bot ต้องจบก่อน); ห้องที่มีแต่ host จะ running จนหมดเวลา. response ของ flag ข้อสุดท้ายคืน `state` ที่ `finished` พร้อมคะแนนครบ
- `endReason`: `'all_finished' | 'timeout' | 'host_ended' | 'host_cancelled'`; ห้องที่จบแล้วมี `remainingSeconds: 0`

| Method | Path | Input | Response / กติกา |
|---|---|---|---|
| GET | `/api/competitions/missions` | – | `{ missions: CompetitionMission[] }` |
| GET | `/api/competitions/current` | – | `{ code: string \| null }` ห้องที่ยังไม่จบของผู้ใช้ (รวมห้องที่ผู้ใช้เป็น host) |
| POST | `/api/competitions/rooms` | `{ missionIds: number[] (1–20), durationMinutes (5–120), roomName?, maxParticipants? (2–200 \| null) }` | 201 `CompetitionRoomState`; ผู้สร้างเป็น host; (planned) **409 `{ error, code: 'INSUFFICIENT_VARIANTS', missionIds }`** ถ้ามีภารกิจที่มี variant active น้อยกว่า 2 |
| POST | `/api/competitions/rooms/:code/join` | – | `CompetitionRoomState`; 409 เมื่อเริ่มไปแล้วหรือห้องเต็ม; host เรียกแล้วไม่ถูกเพิ่มเป็นสมาชิก |
| GET | `/api/competitions/rooms/:code` | – | `CompetitionRoomState` (เฉพาะสมาชิก) |
| POST | `/api/competitions/rooms/:code/start` | – | host เท่านั้น → `countdown` 4 วินาที → `running`; (planned) 409 `INSUFFICIENT_VARIANTS` เหมือนตอนสร้าง (เผื่อ admin ปิด variant ระหว่างรอ) |
| POST | `/api/competitions/rooms/:code/bots` | `{ count (1–10), difficulty: 'easy'\|'medium'\|'hard'\|'mixed', displayName?, avatar? }` | host เท่านั้น, ทำได้ใน lobby |
| DELETE | `/api/competitions/rooms/:code/bots/:botId` | – | host เท่านั้น, ทำได้ใน lobby |
| POST | `/api/competitions/rooms/:code/cancel` | – | host → ยกเลิกห้อง; คนอื่น → ออกจากห้อง; `{ success: true }`; ห้องที่ `finished`/`cancelled` แล้วไม่เปลี่ยนอะไร; host ที่มีแถวสมาชิก (ห้องเก่า) → 403 เหมือน `/end` |
| POST | `/api/competitions/rooms/:code/end` | – | host ที่ไม่ได้แข่งเท่านั้น (host ที่มีแถวสมาชิกในห้องเก่า → 403), ทำได้ตอน countdown หรือ running → `status: 'finished'`, `endReason: 'host_ended'` (เดิม `cancelled`/`host_cancelled`); เรียกซ้ำเมื่อจบแล้วได้ 200 พร้อม state เดิม (ผลไม่เปลี่ยน); 409 ใน lobby |
| GET | `/api/competitions/rooms/:code/leaderboard` | – | `{ leaderboard: (CompetitionMember \| CompetitionLiveMember)[] }` เรียงตามอันดับ = `members` ของ `CompetitionRoomState`; (planned) สมาชิกทุกคนเรียกได้ทุกสถานะ (เลิก 403 ระหว่างแข่ง); 403 ไม่ใช่สมาชิก, 404 |
| GET | `/api/competitions/rooms/:code/hints?missionId=` | – | `{ hints: [{ id, hintOrder, penalty, hintText \| null, isUnlocked }] }`; (planned) ผู้เล่นได้ `penalty` ด้วย; `hintText` เฉพาะ hint ที่ผู้เรียกเปิดเอง |
| POST | `/api/competitions/rooms/:code/hints/:hintId` | – | ต้องเป็น running; `{ id, hintOrder, hintText, penalty, totalHintsUsed, totalPenalty }` ((planned) ส่งให้ผู้เล่นครบทุกฟิลด์); 409 ถ้าภารกิจของ hint แก้ไปแล้ว |
| POST | `/api/competitions/rooms/:code/flag` | `{ missionId, flag }` | ต้องเป็น running; ถูก: `{ success: true, score, awardedScore, penalty, elapsedMs, completed, state }` ((planned) ส่ง `score/awardedScore/penalty` ทุกครั้ง); ผิด: `{ success: false, message }` (status 200); 409 เมื่อแก้ไปแล้ว; ตรวจกับ variant ของห้องเท่านั้น ดู 10A.2 |
| GET | `/api/competitions/rooms/:code/questions` | – | `{ questions: [{ id, question, orderIndex, submittedAnswer, isCorrect, inputType: 'ip'\|'text', answerMask }] }` ⚠ `answerMask` เผยรูปร่างของคำตอบ |
| POST | `/api/competitions/rooms/:code/answer` | `{ questionId, answer }` | `{ isCorrect }` (เทียบกับข้อความของตัวเลือกที่ถูก); ไม่เปลี่ยนคะแนน |
| POST | `/api/competitions/rooms/:code/finish` | – | ต้องตอบถูกครบทุกข้อ → `CompetitionRoomState`; ไม่เปลี่ยนคะแนน |
| GET | `/api/competitions/profile` | – | (`server/playerProfile.ts`) `{ profile: { displayName, bio, avatar: string\|null }, stats: { completedMissions, competitions, bestRank: number\|null }, history: [{ code, name, endedAt, rank, score, solved, missions, elapsedMs, hintsUsed, participants }] }`; history = เฉพาะห้องที่ `finished` และผู้ใช้ไม่ได้เป็น host/ไม่ได้ออก; ไม่มี flag/คำตอบ |
| PUT | `/api/competitions/profile` | `{ displayName (1–40 หลัง trim), bio (≤ 200), avatar: data URL png/jpeg/webp base64 (≤ 70000 ตัวอักษร, ตรวจ magic bytes) \| null }` | `{ profile, user: User & { displayName, avatar } }`; แก้ได้เฉพาะโปรไฟล์ตัวเอง (ฟิลด์อื่นใน body ถูกละเลย); 400 input ผิด; ตาราง `user_profiles` (migration 016); 429 เมื่อแก้เกิน 10 ครั้ง/นาที; ตัด control characters (`\p{Cc}`) และ bidi override (U+202A–U+202E, U+2066–U+2069) ออกจาก displayName/bio ก่อนตรวจ |

## 8. AI tutor (`server/gemini.ts`, mount ที่ `/api/ai`)

| Method | Path | Auth | Input | Response |
|---|---|---|---|---|
| GET | `/api/ai/status` | user | – | `{ enabled, model }` |
| POST | `/api/ai/tutor` | user | `{ missionId, question (3–800 ตัวอักษร), language: 'th'\|'en' }` | `{ answer }`; 429 เมื่อถามถี่เกิน 1 ครั้งต่อ 4 วินาทีต่อ IP+mission; 503 เมื่อไม่มี key; context ที่ส่งให้ AI ไม่รวม flag |

## 9. Admin (role `admin` ทั้งหมด)

### 9.1 ทั่วไป (`server/api.ts`)
| Method | Path | Response |
|---|---|---|
| GET | `/api/admin/access-check` | `{ authorized: true, user }` |
| GET | `/api/admin/dashboard` | `AdminDashboardData`: `{ generatedAt, kpis, dataAvailability, activityTrend[7d], learningPerformance, missionPerformance[≤6], recentActivity[≤8] }` |

### 9.2 Users (`server/adminUsers.ts` → `/api/admin/users`)
| Method | Path | Input | Response |
|---|---|---|---|
| GET | `/` | query `page, pageSize(≤100), search, role(all\|user\|admin), status(all\|active\|inactive), sortBy, sortOrder` | `AdminUsersResponse` |
| GET | `/:id` | – | `AdminUserDetailData` |
| PATCH | `/:id/status` | `{ isActive: boolean }` | `{ user }` |
| PATCH | `/:id/role` | `{ role: 'user'\|'admin' }` | `{ user }` |
| PATCH | `/:id/xp` | `{ xp: number }` | `{ user }` |
| POST | `/:id/password-reset` | – | `{ resetUrl, expiresAt }` |
| POST | `/:id/progress/reset` | – | `{ success, user }`; ตั้ง `streak = 0` และล้าง `last_active_date` |

### 9.3 Missions (`server/adminMissions.ts` → `/api/admin/missions`)
| Method | Path | Input | Response |
|---|---|---|---|
| GET | `/` | query `page, pageSize, search, category, difficulty, status, sortBy, sortOrder` | `AdminMissionsResponse` |
| GET | `/:id` | – | `{ mission: AdminMission, tasks: AdminMissionTask[] }` (มี `flag`: admin เท่านั้น) |
| POST | `/` | `AdminMission` body: `missionNumber, title, slug?, description, scenario, category, difficulty, status, estimatedMinutes, xpReward, coinReward, orderIndex, learningPathId?, packetTracerFile?, flag (FLAG{...})` | `{ mission }` |
| PUT | `/:id` | เหมือน POST | `{ mission }` |
| POST | `/:id/duplicate` | – | `{ mission }` (status `draft`) |
| PATCH | `/:id/status` | `{ status }` | `{ mission }` |
| POST | `/:id/reorder` | `{ direction: 'up'\|'down' }` | `{ changed }` |
| DELETE | `/:id` | – | `{ success }` |
| POST | `/:id/tasks` | `{ taskType, title, content, isEnabled? }` | `{ taskId }` |
| PUT | `/:id/tasks/:taskId` | `{ taskType, title, content, isEnabled }` | `{ success }` |
| PATCH | `/:id/tasks/:taskId/enabled` | `{ isEnabled: boolean }` | `{ success }` |
| POST | `/:id/tasks/:taskId/reorder` | `{ direction }` | `{ changed }` |
| DELETE | `/:id/tasks/:taskId` | – | `{ success }` |

### 9.4 Packet Tracer labs (`server/adminPacketTracer.ts` → `/api/admin/packet-tracer`)
| Method | Path | Input | Response |
|---|---|---|---|
| GET | `/` | – | `AdminPacketTracerLabsResponse` |
| POST | `/upload` | multipart: field `file` (`.pka`/`.pkt` เท่านั้น, 1 ไฟล์) + `missionId` | `{ replaced }` ⚠ บน Netlify เก็บใน tmp ไฟล์จึงไม่ถาวร |
| GET | `/:missionId/download` | – | ไฟล์ |
| DELETE | `/:missionId` | – | `{ success }` |

### 9.5 Learning paths (`server/adminLearningPaths.ts` → `/api/admin/learning-paths`)
| Method | Path | Input |
|---|---|---|
| GET | `/` | – → `AdminLearningPathsResponse` |
| POST | `/` | `{ name, slug?, description, status: 'draft'\|'published' }` |
| PUT | `/:id` | เหมือน POST |
| PATCH | `/:id/status` | `{ status }` |
| DELETE | `/:id` | – |
| POST | `/:id/stages` | `{ name, description, icon, accent }` |
| PUT | `/:id/stages/:stageId` | เหมือนข้างบน |
| PATCH | `/:id/stages/:stageId/prerequisite` | `{ prerequisiteStageId: number \| null }` |
| POST | `/:id/stages/:stageId/reorder` | `{ direction }` |
| DELETE | `/:id/stages/:stageId` | – |
| POST | `/:id/stages/:stageId/missions` | `{ missionId }` |
| DELETE | `/:id/stages/:stageId/missions/:missionId` | – |
| POST | `/:id/stages/:stageId/missions/:missionId/reorder` | `{ direction }` |

ส่วนใหญ่คืน `{ path: AdminLearningPath }` ส่วน reorder คืน `{ changed }`

### 9.6 Achievements (`server/adminAchievements.ts` → `/api/admin/achievements`)
| Method | Path | Input |
|---|---|---|
| GET | `/` | – → `{ achievements, conditionTypes }` |
| POST | `/` | `{ name, description, icon, conditionType, conditionValue, isActive }` |
| PUT | `/:id` | เหมือน POST |
| PATCH | `/:id/active` | `{ isActive: boolean }` |
| DELETE | `/:id` | – |

`conditionType` ∈ `mission_count, category_routing, category_vlan, category_ip_addressing, no_hint_completion, perfect_score_count, packet_tracer_download_count, xp_total`

`packet_tracer_download_count` = จำนวน **แล็บไม่ซ้ำ** ที่ผู้ใช้ดาวน์โหลด (distinct `(entity_type, entity_id)` ของ event `PACKET_TRACER_DOWNLOADED`: `mission`+missionId หรือ `learning_module`+moduleId; ดาวน์โหลดแล็บเดิมซ้ำ/โหมดฝึกกับห้องแข่งของภารกิจเดียวกันนับเป็น 1; log ทุกครั้งยังคงอยู่สำหรับ audit); (planned) ตรวจ/มอบ achievement ทุกครั้งที่ดาวน์โหลดแล็บสำเร็จ: โหมดฝึก, ห้องแข่งขัน (รวม 302 ไป Drive) และแล็บบทเรียน `/api/learning/labs/:moduleId/download`; ตัวอย่าง seed: `packet_tracer_pro` (3 แล็บไม่ซ้ำ)

### 9.7 Assessments (`server/adminAssessments.ts` → `/api/admin/assessments`)
| Method | Path | Input |
|---|---|---|
| GET | `/` | – → `{ assessments, categories }` |
| POST | `/` | `{ title, slug?, description, assessmentType: 'pretest'\|'posttest', isActive }` |
| PUT | `/:id` | เหมือน POST |
| PATCH | `/:id/active` | `{ isActive: boolean }` (active ได้ทีละ 1 ชุดต่อ type) |
| GET | `/results/aggregate` | – → `{ metrics }` |
| GET | `/results` | query `type, assessmentId` → `{ results }` |
| GET | `/:id/questions` | – → `{ assessment, questions }` (มี `correctAnswer`: admin เท่านั้น) |
| POST | `/:id/questions` | `{ category, question, optionA..D, correctAnswer, explanation }` |
| PUT | `/:id/questions/:questionId` | เหมือน POST |
| DELETE | `/:id/questions/:questionId` | – |
| POST | `/:id/questions/:questionId/reorder` | `{ direction }` |

> หน้า `src/pages/admin/AdminAssessmentsPage.tsx` ยังไม่ได้ผูก route

### 9.8 Analytics / Reports
| Method | Path | Input | Response |
|---|---|---|---|
| GET | `/api/admin/analytics` | – | `AdminAnalyticsData` |
| GET | `/api/admin/options` | – | `AdminReportOptions` |
| GET | `/api/admin/reports` | query `from, to, userId, missionId, category` | `AdminReportsData` |
| GET | `/api/admin/activity` | query `page, pageSize(≤100), search, eventType, userId, from, to` | `AdminActivityResponse` |

---

## 10. Router ที่มีโค้ดแต่ไม่ได้ mount (ยังใช้งานไม่ได้)
| ไฟล์ | Routes | หมายเหตุ |
|---|---|---|
| ~~`server/learningLabs.ts`~~ | mount แล้วที่ `/api/learning/labs` ดูหัวข้อ 3 | |
| ~~`server/playerProfile.ts`~~ | mount แล้วที่ `/api/competitions` ดูหัวข้อ 7 | client ยังไม่มี method เรียก |

## 10A. Mission variants & anti-cheat (planned)

> data layer: migration `010_mission_variants_anti_cheat` (`variants`, `flags`, `variant_assignments`, `competition_disqualifications`)
> flag ของ variant เก็บเป็น `flag_hash` (HMAC-SHA256 ด้วย `FLAG_HASH_PEPPER`, ดู `server/flags.ts`) เท่านั้น ไม่มี response ใดส่ง `flag_hash` หรือ flag ดิบ
> ทุกการส่ง flag (โหมดฝึกและห้องแข่งขัน) ถูกบันทึกใน `flags` พร้อม `result` = `correct` | `incorrect` | `other_variant` (เก็บเฉพาะ hash ของสิ่งที่ส่ง)
> **config:** ใน production (`NODE_ENV=production`, `NETLIFY` หรือ `LAMBDA_TASK_ROOT`) ถ้าไม่ได้ตั้ง `FLAG_HASH_PEPPER` server จะไม่สร้างหรือตรวจ flag ของ variant: route ที่เกี่ยวข้องตอบ **503 `{ error: 'Flag verification is not configured' }`** (dev ใช้ SHA-256 ได้)
> flag ที่รูปแบบไม่ใช่ `FLAG{...}` จะไม่ถูกบันทึกใน `flags` (แต่ยังนับ rate limit)
> rate limit การส่ง flag: 10 ครั้ง/นาที ต่อผู้ใช้ต่อ scope (ฝึก: ต่อภารกิจ, แข่ง: ต่อห้อง) ⚠ เป็น in-memory แยกตาม instance บน Netlify จึงกันได้ไม่เต็มที่

`MissionVariantPublic` = `{ id, name, description, scenarioText, topology: object|null, checklists: string[], hasLabFile: boolean }` (ไม่มี `flag_hash`); (planned) `hasLabFile` = มีไฟล์ **หรือ** มี `driveUrl` (ไม่ส่ง URL ใน object นี้ client ใช้ลิงก์ lab route เดิมซึ่งจะ redirect); (planned) เพิ่ม `labUnavailable: boolean` = true เมื่อ variant อื่นของภารกิจมีแล็บของตัวเองแต่ variant นี้ไม่มี (lab route จะตอบ 404 `VARIANT_LAB_MISSING`) client ต้องซ่อนปุ่มดาวน์โหลดและแสดงข้อความ TH/EN แทน แม้ภารกิจจะมี `packetTracerFile`

### 10A.1 โหมดฝึก (`server/api.ts`, user)
| Method | Path | Input | Response / กติกา |
|---|---|---|---|
| GET | `/api/missions` | – | เหมือนเดิม แต่ **ไม่ส่ง `target_flag` อีกต่อไป** (แม้ `completed`) |
| GET | `/api/missions/:id` | – | `{ mission, tasks, hints, variant: MissionVariantPublic \| null }`; ถ้าภารกิจมี variant ที่ active จะสุ่ม variant ให้ผู้ใช้ครั้งแรก (คงที่ตลอด, request พร้อมกันได้ตัวเดียวกัน); `mission` **ไม่มี `target_flag`** |
| POST | `/api/missions/:id/complete` | `{ submittedFlag }` | สำเร็จ: `{ success: true, message, xpEarned, coinsEarned, penalty, user, nextMissionId }` (**ไม่มี `flag`**); ถ้ามี variant: ตรวจกับ hash ของ variant ที่ได้รับ, flag ของ variant อื่นในภารกิจเดียวกัน = `other_variant` (ถือว่าผิดในโหมดฝึก); ถ้าไม่มี variant: ตรวจกับ `target_flag` เดิม; 400 flag ผิด `{ success:false, error }`; 403 ตอบคำถามไม่ครบ; 404; 429 ส่งถี่เกิน |
| GET | `/api/download/lab/mission/:missionId` | – | (planned) ลำดับ: variant ที่ได้รับ (โหมดฝึก, สุ่มให้ถ้ายังไม่มี) มี `driveUrl` → **302** `Location: <driveUrl>` + `Cache-Control: no-store`; มีไฟล์ `.pka` → ส่งไฟล์ของ variant; ถ้ามี variant อื่นของภารกิจนี้ที่มีแล็บของตัวเอง (ลิงก์หรือไฟล์) แต่ variant ที่ได้ไม่มี → **404 `{ error, code: 'VARIANT_LAB_MISSING' }`** (ไม่ส่งแล็บของภารกิจแทน เพราะอาจเป็นของ variant อื่น); ไม่เช่นนั้นทำงานเหมือนเดิม; ทุกการดาวน์โหลดที่สำเร็จ (รวม 302) log `PACKET_TRACER_DOWNLOADED` (meta `{ filename, variantId, source: 'drive'\|'file'\|'mission' }`, ไม่เก็บ URL) แล้วตรวจ achievement |
| GET | `/api/download/lab/:filename` | – | เหมือนข้างบน (ค้นภารกิจจาก `packet_tracer_file`) |

### 10A.2 ห้องแข่งขัน (`server/competitions.ts`, user + สมาชิกห้อง)
| Method | Path | Input | Response / กติกา |
|---|---|---|---|
| GET | `/api/competitions/rooms/:code/missions/:missionId/variant` | – | `{ variant: MissionVariantPublic \| null }`; ห้องต้อง `running`; สุ่ม variant ต่อ (ผู้ใช้, ภารกิจ, ห้อง) ครั้งแรก โดย **เลี่ยง variant ที่ผู้ใช้เคยได้ (โหมดฝึกหรือห้องอื่น)** ถ้ายังมีตัวอื่นที่ active; 403 ไม่ใช่สมาชิก/ถูกตัดสิทธิ์, 404 ไม่มีภารกิจในห้อง, 409 ห้องไม่ได้ running |
| GET | `/api/competitions/rooms/:code/missions/:missionId/lab` | – | (planned) variant ของห้องมี `driveUrl` → **302** ไป Drive (`Cache-Control: no-store`); มีไฟล์ → ไฟล์ `.pka` ของ variant; ไม่เช่นนั้นไฟล์ที่ admin อัปโหลดให้ภารกิจ **เฉพาะเมื่อไม่มี variant ใดของภารกิจมีแล็บของตัวเอง** (ไม่งั้น 404 `{ error, code: 'VARIANT_LAB_MISSING' }`); ได้แต่ลิงก์ของ variant ตัวเองในห้องนี้เท่านั้น; (planned) log `PACKET_TRACER_DOWNLOADED` (meta `{ roomId, variantId, source }`) + ตรวจ achievement; 404 ไม่มีไฟล์ (client **ห้าม** fallback ไป `/api/download/lab/mission/:id` เพราะจะได้ไฟล์ของ variant โหมดฝึก ไม่ใช่ของห้อง), 409, 410 |
| POST | `/api/competitions/rooms/:code/flag` | `{ missionId, flag }` | ตรวจกับ variant ของห้องเท่านั้น: flag ของ variant ตัวเอง → ให้คะแนนตามเดิม; flag ของ variant **อื่นใดก็ตาม** ในภารกิจนั้น (รวม variant ที่ผู้ใช้เคยได้ในโหมดฝึก/ห้องอื่น — กติกา PM) → บันทึก `competition_disqualifications`, สมาชิกได้ `status: 'disqualified'` และตอบ **403 `{ error: 'COMPETITION_DISQUALIFIED', disqualified: true }`**; อย่างอื่น → `{ success:false, message }` (200); **ห้องแข่งไม่รับ `target_flag` เลย**; 503 ไม่ได้ตั้ง pepper; สมาชิกที่ถูกตัดสิทธิ์ส่งต่อไม่ได้ (403 `COMPETITION_DISQUALIFIED`); 429 ส่งถี่เกิน |

> `CompetitionRoomState.members[].status` อาจเป็น `'disqualified'` (client แปล TH/EN เอง) · route อื่นที่ต้อง running (hint, questions, answer, finish) คืน 409 สำหรับสมาชิกที่ถูกตัดสิทธิ์

### 10A.3 Admin (`server/adminVariants.ts` → `/api/admin/variants`, admin)

`AdminVariant` = `{ id, missionId, missionTitle, name, description, scenarioText, topology, checklists, isActive: boolean, hasFlag: boolean, pkaFilename, pkaFileSize, pkaUploadedAt, driveUrl: string \| null, assignmentCount, createdAt, updatedAt }` (ไม่มี hash); (planned) `driveUrl` = ลิงก์ Google Drive ของไฟล์ `.pka` (migration 018 `variants.pka_drive_url`)

| Method | Path | Input | Response / กติกา |
|---|---|---|---|
| GET | `/` | query `missionId?` | `{ variants: AdminVariant[] }` |
| GET | `/:id` | – | `{ variant }`; 404 |
| POST | `/` | `{ missionId, name (1–120), description?, scenarioText?, topology? (object), checklists? (string[]), isActive? (boolean, default true), flag (FLAG{...}), driveUrl? (string \| null) }` | 201 `{ variant }`; เก็บ flag เป็น `hashFlag()` เท่านั้น; (planned) `driveUrl`: ว่าง/`null` = ไม่มี, ต้องเป็น `https://` host `drive.google.com` หรือ `docs.google.com` ตรงตัว, ไม่มี user/password/port/ช่องว่าง, ≤ 500 ตัวอักษร ไม่งั้น 400 `{ error: 'Drive link must be an https://drive.google.com or https://docs.google.com URL' }`; 400, 404 mission, 409 flag ซ้ำกับ variant อื่น หรือชื่อซ้ำในภารกิจเดียวกัน |
| PUT | `/:id` | เหมือน POST (`flag` ไม่ส่ง = คงเดิม, `missionId` เปลี่ยนไม่ได้; (planned) `driveUrl` ไม่ส่ง = คงเดิม, `null`/`''` = ลบลิงก์) | `{ variant }`; 400/404/409 |
| DELETE | `/:id` | – | `{ success: true }`; 409 ถ้ามีผู้ใช้ได้รับ variant แล้ว (ให้ปิดด้วย `isActive:false` แทน) |
| POST | `/:id/pka` | multipart: `file` (`.pka`/`.pkt`, ≤25 MB, กติกาเดียวกับ `/api/admin/packet-tracer/upload`) | 201/200 `{ variant, replaced }`; 400, 404, 413 ⚠ บน Netlify เก็บใน tmp |
| GET | `/:id/pka` | – | ไฟล์; 404, 410 |
| DELETE | `/:id/pka` | – | `{ success: true }`; 404 |
| GET | `/submissions` | query `missionId?, roomId?, userId?, result? (correct\|incorrect\|other_variant), page, pageSize (≤200, default 50)` | `{ submissions: [{ id, userId, username, missionId, missionTitle, variantId, variantName, matchedVariantId, matchedVariantName, roomId, roomCode, result, submittedAt }], total, page, pageSize }` (ไม่มี hash) |
| GET | `/disqualifications` | query `roomId?` | `{ disqualifications: [{ id, roomId, roomCode, userId, username, missionId, missionTitle, assignedVariantId, submittedVariantId, reason, createdAt }] }` |
| DELETE | `/disqualifications/:id` | – | `{ success: true, memberStatus: 'active'\|'finished', roomReopened: boolean }`; ยกเลิกการตัดสิทธิ์: ลบแถว, คืนสถานะสมาชิกเป็น `active` (หรือ `finished` ถ้าแก้ครบทุกข้อแล้ว), log `COMPETITION_DISQUALIFICATION_REVOKED` (meta `roomReopened`); ถ้าห้องจบเพราะ `all_finished` (เช่น ผู้ถูกตัดสิทธิ์เป็นสมาชิก active คนสุดท้าย) และยังไม่หมดเวลา จะเปิดห้องกลับเป็น `running` ใน transaction เดียวกัน; ห้องที่จบเพราะหมดเวลา/host จบ/ยกเลิก จะไม่เปิดใหม่; 404 |

> POST/PUT variant ตอบ 503 เมื่อไม่ได้ตั้ง `FLAG_HASH_PEPPER` ใน production

## 10B. Module pre/post-test (planned)

> data layer: migration `011_module_pre_post_tests` (`module_id` บน `assessments`, `assessment_questions`, `assessment_results`)
> ชุดข้อสอบต่อบท = `assessments` ที่ `module_id` = `'01'..'17'` และ `assessment_type` = `module_pretest` | `module_posttest` (import ด้วย `scripts/import-assessment-bank.mjs` จาก `private/assessment-bank.json` ที่ไม่อยู่ใน git)
> ทุกบท 01–17 มี pre-test 5 ข้อ (ทำก่อนเรียน, ครั้งเดียว) และ post-test 5 ข้อ (ทำหลังเรียนจบ)
> **post-test ครั้งแรกคือคะแนนวิจัย** (คืนผลรายข้อ `results`); ครั้งต่อไปทำได้เพื่อทบทวน แต่คืนแค่คะแนนรวม และ `isScoring: false` (ไม่นับใน `/results` และ admin aggregate)
> ลำดับบังคับฝั่ง server: pre-test → เรียนจบ (`learning_module_progress.status='completed'`) → post-test; ตรวจเงื่อนไขก่อนตรวจคำตอบ
> rate limit การส่ง: 10 ครั้ง/นาที ต่อผู้ใช้ต่อบท (429, in-memory)
> เก็บข้อสอบตาม migration `013_assessment_bilingual_bank`: ภาษาไทยในคอลัมน์เดิม (`question`, `option_a..d`, `explanation`), อังกฤษใน `*_en`, id จากคลังใน `external_id`, `objective`/`difficulty` แยกคอลัมน์; ผลสอบบันทึก `bank_version` (มาจาก `version` ของคลัง ที่ importer ใส่ไว้ใน `assessments.description` เป็น `bank v<N>`)
> ข้อความโจทย์ส่งเป็น 2 ภาษา `LocalizedText` = `{ th, en }` (ถ้าไม่มี `*_en` ใช้ภาษาไทยแทน); endpoint global เดิม (`/api/assessment/*` ข้อ 5) ทำงานเหมือนเดิมและไม่ปนกับชุดต่อบท

| Method | Path | Auth | Input | Response / กติกา |
|---|---|---|---|---|
| GET | `/api/assessment/modules/status` | user | – | `{ modules: [{ moduleId ('01'–'17'), hasPretest, hasPosttest, pretest: { done, score } \| null, posttest: { done, firstScore, attempts } \| null }] }` (ครบ 17 บทใน 1 request; ไม่มีโจทย์/เฉลย; `pretest`/`posttest` = null ถ้าบทนั้นไม่มีชุดข้อสอบ) |
| GET | `/api/assessment/modules/:moduleId/results` | user | – | `{ moduleId, pretest: { score, correctCount, totalQuestions, completedAt } \| null, posttest: (**ครั้งแรก**) \| null, posttestAttempts, improvement: number \| null, normalizedGain: number \| null }` |
| GET | `/api/assessment/modules/:moduleId/:phase` | user | `phase` = `pretest` \| `posttest` | `{ assessment: { id, title, moduleId, phase, description } \| null, questions: [{ id, objective, difficulty, question: LocalizedText, options: { A..D: LocalizedText } }], submitted: { score, completedAt } \| null }` (**ไม่ส่ง `correctAnswer` และ `explanation`**); `submitted` = ครั้งแรก; 400 moduleId/phase ผิด; **posttest: 409 `{ error, code: 'PRETEST_REQUIRED' }` ถ้ายังไม่ทำ pre-test และ 409 `{ error, code: 'LESSON_NOT_COMPLETED' }` ถ้ายังเรียนบทนั้นไม่จบ (ไม่ส่งโจทย์ให้ดูก่อน)** |
| POST | `/api/assessment/modules/:moduleId/:phase` | user | `{ answers: { [questionId]: 'A'..'D' } }` (ต้องตอบครบ) | `{ moduleId, phase, assessmentId, score (%), correctCount, totalQuestions, isScoring, results? }`; `results` = `[{ questionId, selectedAnswer, isCorrect, explanation: LocalizedText }]` มีเฉพาะ **posttest ครั้งแรก** (pretest และ posttest ครั้งต่อไปไม่คืนผลรายข้อ/คำอธิบาย; ไม่ส่งตัวอักษรคำตอบที่ถูก); ตรวจตามลำดับ: 404 ไม่มีชุดข้อสอบ → **409 `PRETEST_ALREADY_SUBMITTED`** / **409 `PRETEST_REQUIRED`** / **409 `LESSON_NOT_COMPLETED`** → 400 ตอบไม่ครบ; 429 |
| GET | `/api/admin/assessments/modules/results` | admin | query `moduleId?` | `{ modules: [{ moduleId, pretestParticipants, posttestParticipants, pairedParticipants, averagePreTest, averagePostTest, averageImprovement, normalizedGain }] }`; `normalizedGain` = (avgPost − avgPre) / (100 − avgPre) ของผู้ที่มีทั้ง pre และ post (null ถ้าไม่มีคู่); ใช้ **post-test ครั้งแรก** ของแต่ละคน |

## 11. ข้อยกเว้นที่รู้แล้ว (ต้องแก้ ดู `docs/roadmap.md`)
- ~~`target_flag` ถูกส่งไป learner หลังทำภารกิจเสร็จ~~ แก้แล้ว (ดู 10A.1)
- `answerMask` ใน competition questions
- `500` ส่ง `err.message` ภายในกลับไป client

## 12. Changelog
| วันที่ | การเปลี่ยนแปลง | ผู้แก้ |
|---|---|---|
| 2026-12-15 | สร้างเอกสารจากโค้ดจริง (baseline) | Tech Lead |
| 2026-12-15 | เพิ่ม `forgot-password`, `reset-password/supabase`; `reset-password` อัปเดต Supabase Auth ด้วย | Tech Lead |
| 2026-12-15 | (planned) Mission variants & anti-cheat (10A), Module pre/post-test (10B); เลิกส่ง `target_flag` และ `flag` ใน `/api/missions*` และ `/complete` | backend-dev |
| 2026-12-15 | (planned) 10B: ใช้คอลัมน์ 2 ภาษาจาก migration 013 แทน JSON, บันทึก `bank_version`, posttest ต้องทำ pretest ก่อน (409) | backend-dev |
| 2026-12-16 | (planned) security fixes: room variant เลี่ยงตัวที่เคยได้, flag ของ variant ที่เคยได้เอง = ผิดไม่ตัดสิทธิ์, admin ยกเลิกการตัดสิทธิ์, ห้องแข่งต้องมี variant ≥ 2 ต่อภารกิจ และไม่รับ `target_flag`, 503 เมื่อไม่มี pepper ใน production; module test: post-test ครั้งแรกเป็นคะแนน, ต้องทำ pre-test + เรียนจบก่อน (รวม GET), `GET /api/assessment/modules/status`, rate limit; progress รับบท 01–17 | backend-dev |
| 2026-12-16 | (planned) ยกเลิกการตัดสิทธิ์: เปิดห้องที่จบแบบ `all_finished` กลับเป็น `running` ถ้ายังไม่หมดเวลา, response เพิ่ม `roomReopened` | backend-dev |
| 2026-12-16 | mount `learningLabsRouter` (`/api/learning/labs`, PUT เฉพาะ admin) และ `playerProfileRouter` (`/api/competitions/profile`); migration 015 `learning_module_labs`, 016 `user_profiles` | db-auth-engineer |
| 2026-12-16 | (planned) อันดับสดระหว่างแข่ง (ข้อ 7: ผู้เล่นเห็น score/rank/solvedCount/status ของทุกคน, `/leaderboard` ไม่ 403); ลิงก์ Google Drive ต่อ variant (migration 018 `variants.pka_drive_url`, `AdminVariant.driveUrl`, lab route ตอบ 302, 404 `VARIANT_LAB_MISSING`); ดาวน์โหลดแล็บห้องแข่ง/บทเรียน นับ achievement `packet_tracer_download_count` | backend-dev |
| 2026-12-16 | streak จริงรายวัน (Asia/Bangkok): ผู้ใช้ใหม่ 0, admin reset = 0, migration 017 `users.last_active_date` | db-auth-engineer |
| 2026-12-16 | `packet_tracer_download_count` นับแล็บไม่ซ้ำ (distinct mission/learning module) แทนจำนวนคลิก กันการฟาร์มผ่าน 302 Drive (ตัดสินใจโดย PM) | backend-dev |
