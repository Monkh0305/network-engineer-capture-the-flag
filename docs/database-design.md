# การออกแบบฐานข้อมูลระบบ Network Engineer Capture the Flag

ฐานข้อมูลหลัก: **PostgreSQL / Supabase**  
ฐานข้อมูลสำหรับพัฒนาในเครื่อง: **SQLite**  
แหล่งอ้างอิงโครงสร้างจริง: `supabase/schema.sql` และ `server/db.ts`

ระบบแบ่งข้อมูลเป็น 5 โมดูล ได้แก่ ผู้ใช้และการยืนยันตัวตน, เส้นทางการเรียน, ภารกิจ CTF, แบบประเมินและรางวัล และการติดตามกิจกรรม

## ER Diagram

> เปิดไฟล์นี้ด้วย GitHub, VS Code ที่รองรับ Mermaid หรือ Mermaid Live Editor เพื่อดูเป็นแผนภาพ

```mermaid
erDiagram
    USERS {
        bigint id PK
        text username UK
        text email UK
        text password_hash
        uuid supabase_user_id UK
        text role
        integer is_active
        text last_activity
        integer level
        integer xp
        integer coins
        integer streak
        text last_active_date
        text created_at
    }

    AUTH_SESSIONS {
        bigint id PK
        bigint user_id FK
        text token_hash UK
        text created_at
        text expires_at
    }

    PASSWORD_RESET_TOKENS {
        bigint id PK
        bigint user_id FK
        text token_hash UK
        text created_at
        text expires_at
        text used_at
    }

    LEARNING_PATHS {
        bigint id PK
        text name
        text slug UK
        text description
        text status
        integer order_index
        text created_at
        text updated_at
    }

    LEARNING_PATH_STAGES {
        bigint id PK
        bigint learning_path_id FK
        bigint prerequisite_stage_id FK
        text name
        text description
        text icon
        text accent
        integer order_index
        text created_at
        text updated_at
    }

    MISSIONS {
        bigint id PK
        bigint learning_path_id FK
        bigint learning_path_stage_id FK
        text title
        text slug UK
        text difficulty
        integer xp_reward
        integer coin_reward
        text category
        integer mission_number
        integer path_order_index
        text status
        text target_flag
        text topology_json
        text checklists_json
    }

    MISSION_TASKS {
        bigint id PK
        bigint mission_id FK
        text task_type
        text title
        text content
        integer order_index
        integer is_enabled
    }

    QUESTIONS {
        bigint id PK
        bigint mission_id FK
        text question
        text option_a
        text option_b
        text option_c
        text option_d
        text correct_answer
        text root_cause
        text explanation
    }

    HINTS {
        bigint id PK
        bigint mission_id FK
        integer hint_order
        text hint_text
        integer xp_penalty
    }

    PACKET_TRACER_LABS {
        bigint id PK
        bigint mission_id FK,UK
        text original_filename
        text stored_filename UK
        text mime_type
        integer file_size
        text uploaded_at
        text updated_at
    }

    USER_PROGRESS {
        bigint id PK
        bigint user_id FK
        bigint mission_id FK
        text status
        integer score
        integer xp_earned
        text completed_at
    }

    USER_ANSWERS {
        bigint id PK
        bigint user_id FK
        bigint question_id FK
        text selected_answer
        integer is_correct
    }

    USER_HINTS {
        bigint id PK
        bigint user_id FK
        bigint hint_id FK
        text used_at
    }

    ACHIEVEMENTS {
        bigint id PK
        text slug UK
        text name
        text description
        text icon
        text category
        text condition_type
        integer condition_value
        integer is_active
    }

    USER_ACHIEVEMENTS {
        bigint id PK
        bigint user_id FK
        bigint achievement_id FK
        text unlocked_at
    }

    ASSESSMENTS {
        bigint id PK
        text title
        text slug UK
        text assessment_type
        text description
        integer is_active
        text created_at
        text updated_at
    }

    ASSESSMENT_QUESTIONS {
        bigint id PK
        text category
        text question
        text option_a
        text option_b
        text option_c
        text option_d
        text correct_answer
        text explanation
    }

    ASSESSMENT_QUESTION_ASSIGNMENTS {
        bigint assessment_id PK,FK
        bigint question_id PK,FK
        integer order_index
    }

    ASSESSMENT_RESULTS {
        bigint id PK
        bigint user_id FK
        bigint assessment_id FK
        text assessment_type
        integer score
        integer total_questions
        integer correct_answers
        text completed_at
    }

    USER_LEARNING_SESSIONS {
        bigint id PK
        bigint user_id FK
        bigint mission_id FK
        text session_type
        text started_at
        text last_activity_at
        text ended_at
        integer active_seconds
    }

    ACTIVITY_LOGS {
        bigint id PK
        bigint user_id FK
        text event_type
        text entity_type
        bigint entity_id
        text metadata
        text created_at
    }

    USERS ||--o{ AUTH_SESSIONS : owns
    USERS ||--o{ PASSWORD_RESET_TOKENS : requests
    USERS ||--o{ USER_PROGRESS : tracks
    USERS ||--o{ USER_ANSWERS : submits
    USERS ||--o{ USER_HINTS : uses
    USERS ||--o{ USER_ACHIEVEMENTS : earns
    USERS ||--o{ ASSESSMENT_RESULTS : receives
    USERS ||--o{ USER_LEARNING_SESSIONS : starts
    USERS o|--o{ ACTIVITY_LOGS : generates

    LEARNING_PATHS ||--o{ LEARNING_PATH_STAGES : contains
    LEARNING_PATH_STAGES o|--o{ LEARNING_PATH_STAGES : prerequisite
    LEARNING_PATHS o|--o{ MISSIONS : groups
    LEARNING_PATH_STAGES o|--o{ MISSIONS : contains

    MISSIONS ||--o{ MISSION_TASKS : has
    MISSIONS ||--o{ QUESTIONS : has
    MISSIONS ||--o{ HINTS : has
    MISSIONS ||--o| PACKET_TRACER_LABS : has
    MISSIONS ||--o{ USER_PROGRESS : tracked_by
    MISSIONS o|--o{ USER_LEARNING_SESSIONS : studied_in
    QUESTIONS ||--o{ USER_ANSWERS : answered_in
    HINTS ||--o{ USER_HINTS : recorded_in

    ACHIEVEMENTS ||--o{ USER_ACHIEVEMENTS : awarded_as
    ASSESSMENTS ||--o{ ASSESSMENT_QUESTION_ASSIGNMENTS : contains
    ASSESSMENT_QUESTIONS ||--o{ ASSESSMENT_QUESTION_ASSIGNMENTS : assigned_to
    ASSESSMENTS o|--o{ ASSESSMENT_RESULTS : produces
```

## Data Dictionary แบบย่อ

| โมดูล | ตาราง | หน้าที่ |
|---|---|---|
| ผู้ใช้และสิทธิ์ | `users` | บัญชีผู้ใช้ บทบาท สถานะ และคะแนนสะสม |
| ผู้ใช้และสิทธิ์ | `auth_sessions` | session token สำหรับเข้าสู่ระบบ |
| ผู้ใช้และสิทธิ์ | `password_reset_tokens` | token สำหรับตั้งรหัสผ่านใหม่ |
| เส้นทางการเรียน | `learning_paths` | หลักสูตรหรือเส้นทางการเรียน |
| เส้นทางการเรียน | `learning_path_stages` | ขั้นของเส้นทางและ prerequisite |
| ภารกิจ CTF | `missions` | รายละเอียดโจทย์ สถานการณ์ รางวัล และ flag |
| ภารกิจ CTF | `mission_tasks` | ขั้นตอนย่อยของภารกิจ |
| ภารกิจ CTF | `questions` | คำถามประจำภารกิจ |
| ภารกิจ CTF | `hints` | คำใบ้และค่าปรับ XP |
| ภารกิจ CTF | `packet_tracer_labs` | metadata ของไฟล์ Cisco Packet Tracer |
| ความก้าวหน้า | `user_progress` | สถานะและคะแนนของผู้ใช้ต่อภารกิจ |
| ความก้าวหน้า | `user_answers` | คำตอบของผู้ใช้ต่อคำถามภารกิจ |
| ความก้าวหน้า | `user_hints` | ประวัติการเปิดใช้คำใบ้ |
| รางวัล | `achievements` | แม่แบบเหรียญรางวัลและเงื่อนไข |
| รางวัล | `user_achievements` | รางวัลที่ผู้ใช้ปลดล็อกแล้ว |
| แบบประเมิน | `assessments` | ชุด pre-test/post-test หรือแบบทดสอบ |
| แบบประเมิน | `assessment_questions` | คลังคำถามกลาง |
| แบบประเมิน | `assessment_question_assignments` | ตารางเชื่อมชุดข้อสอบกับคลังคำถาม |
| แบบประเมิน | `assessment_results` | ผลการทำแบบประเมิน |
| Analytics | `user_learning_sessions` | เวลาเรียนและช่วงการใช้งาน |
| Analytics | `activity_logs` | audit/event log สำหรับรายงานผู้ดูแล |
| ระบบ | `schema_migrations` | ประวัติ migration ที่ติดตั้งแล้ว |

## กฎความสัมพันธ์และข้อจำกัดสำคัญ

- `user_progress` ไม่ซ้ำในคู่ `(user_id, mission_id)` เพื่อให้หนึ่งผู้ใช้มีสถานะล่าสุดหนึ่งรายการต่อภารกิจ
- `user_answers` ไม่ซ้ำในคู่ `(user_id, question_id)` และ `user_hints` ไม่ซ้ำในคู่ `(user_id, hint_id)`
- `user_achievements` ไม่ซ้ำในคู่ `(user_id, achievement_id)` ป้องกันการรับเหรียญเดิมซ้ำ
- `assessment_question_assignments` ใช้ composite primary key `(assessment_id, question_id)`
- `packet_tracer_labs.mission_id` เป็น `UNIQUE` ทำให้หนึ่งภารกิจมีไฟล์ lab ได้ไม่เกินหนึ่งไฟล์
- `user_learning_sessions` มี partial unique index ให้ผู้ใช้มี session ที่ยังไม่ปิดได้เพียงหนึ่งรายการ
- ตารางลูกของภารกิจและผู้ใช้ส่วนใหญ่ใช้ `ON DELETE CASCADE`; log และผลที่ต้องเก็บประวัติใช้ `ON DELETE SET NULL`
- `role`, `is_active` และสถานะสำคัญมี constraint ฝั่งฐานข้อมูล เพื่อป้องกันค่าที่ไม่ถูกต้อง

## Cardinality

- `1 — N`: ผู้ใช้หนึ่งคนมีความก้าวหน้า คำตอบ session และรางวัลได้หลายรายการ
- `1 — N`: เส้นทางการเรียนหนึ่งรายการมีหลาย stage และหนึ่งภารกิจมีหลาย task/question/hint
- `1 — 0..1`: หนึ่งภารกิจอาจมี Packet Tracer lab หนึ่งไฟล์หรือไม่มีไฟล์ก็ได้
- `N — M`: แบบประเมินกับคลังคำถาม เชื่อมผ่าน `assessment_question_assignments`
- Self-reference: stage หนึ่งรายการอาจกำหนด stage ก่อนหน้าเป็น prerequisite

## หมายเหตุการใช้งานจริง

Schema ปัจจุบันเก็บวันเวลาและ JSON เป็น `TEXT` เพื่อให้ SQLite และ PostgreSQL ใช้โครงสร้างร่วมกันได้ หากใช้งาน PostgreSQL เป็นฐานข้อมูลหลักเพียงระบบเดียว แนะนำให้ migration รุ่นถัดไปเปลี่ยนวันเวลาเป็น `TIMESTAMPTZ` และ `topology_json`, `checklists_json`, `metadata` เป็น `JSONB` เพื่อเพิ่ม validation และประสิทธิภาพการ query
