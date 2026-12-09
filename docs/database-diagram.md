# Database Diagram — Network Engineer Capture the Flag

แผนภาพนี้อ้างอิงฐานข้อมูล production ใน `supabase/schema.sql` เป็นหลัก
และระบุ `learning_module_progress` ซึ่งใช้งานเฉพาะ SQLite ระหว่างพัฒนาไว้แยกต่างหาก

## ภาพรวมสำหรับใช้อธิบาย

ผู้ใช้เรียนผ่านเส้นทางและภารกิจ ระบบบันทึกผลการเรียนและนำภารกิจไปใช้ในการแข่งขัน
ส่วนแบบประเมินและความสำเร็จเป็นข้อมูลประกอบการติดตามการเรียนรู้

```mermaid
flowchart TB
    USER["ผู้ใช้"]
    CONTENT["เนื้อหาการเรียน<br/>เส้นทาง → บทเรียนย่อย → ภารกิจ<br/>งานย่อย • คำถาม • คำใบ้ • ไฟล์ฝึก"]
    PROGRESS["บันทึกการเรียน<br/>ผลภารกิจ • คำตอบ • การใช้คำใบ้<br/>เวลาเรียน • ความคืบหน้าบทเรียน"]
    ASSESSMENT["ประเมินผล<br/>แบบประเมิน • คลังคำถาม • ผลประเมิน"]
    COMPETITION["แข่งขัน<br/>ห้อง • ผู้เข้าร่วม • ภารกิจ • คะแนน<br/>คำตอบ • ผลการทำภารกิจ"]
    ACHIEVEMENTS["ความสำเร็จ<br/>รายการความสำเร็จ • ความสำเร็จของผู้ใช้"]
    ACCOUNT["บัญชีและกิจกรรม<br/>เซสชันเข้าสู่ระบบ • รีเซ็ตรหัสผ่าน<br/>ประวัติกิจกรรม"]

    USER --> CONTENT
    USER --> PROGRESS
    USER --> ASSESSMENT
    USER --> COMPETITION
    USER --> ACHIEVEMENTS
    USER --> ACCOUNT
    CONTENT --> PROGRESS
    CONTENT --> COMPETITION
```

แผนภาพด้านล่างแสดงตารางและความสัมพันธ์จริงในฐานข้อมูล production

สัญลักษณ์: `PK` = primary key, `FK` = foreign key, `UK` = unique key; `||--o{` หมายถึงหนึ่งรายการสัมพันธ์กับศูนย์หรือหลายรายการ

```mermaid
erDiagram
    USERS {
        bigint id PK
        text username UK
        text email UK
        uuid supabase_user_id UK
        text role
        integer is_active
        integer level
        integer xp
        integer coins
        integer streak
        text created_at
    }

    AUTH_SESSIONS {
        bigint id PK
        bigint user_id FK
        text token_hash UK
        text expires_at
    }
    PASSWORD_RESET_TOKENS {
        bigint id PK
        bigint user_id FK
        text token_hash UK
        text expires_at
        text used_at
    }
    ACTIVITY_LOGS {
        bigint id PK
        bigint user_id FK
        text event_type
        text entity_type
        bigint entity_id
        text created_at
    }

    LEARNING_PATHS {
        bigint id PK
        text slug UK
        text name
        text status
        integer order_index
    }
    LEARNING_PATH_STAGES {
        bigint id PK
        bigint learning_path_id FK
        bigint prerequisite_stage_id FK
        text name
        integer order_index
    }
    MISSIONS {
        bigint id PK
        bigint learning_path_id FK
        bigint learning_path_stage_id FK
        text slug UK
        text title
        text difficulty
        integer xp_reward
        integer coin_reward
        text target_flag
        text status
    }
    MISSION_TASKS {
        bigint id PK
        bigint mission_id FK
        text task_type
        integer order_index
        integer is_enabled
    }
    QUESTIONS {
        bigint id PK
        bigint mission_id FK
        text question
        text correct_answer
    }
    HINTS {
        bigint id PK
        bigint mission_id FK
        integer hint_order
        integer xp_penalty
    }
    PACKET_TRACER_LABS {
        bigint id PK
        bigint mission_id FK,UK
        text stored_filename UK
        integer file_size
    }

    USER_PROGRESS {
        bigint id PK
        bigint user_id FK
        bigint mission_id FK
        text status
        integer score
        integer xp_earned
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
    USER_LEARNING_SESSIONS {
        bigint id PK
        bigint user_id FK
        bigint mission_id FK
        text session_type
        integer active_seconds
        text ended_at
    }
    LEARNING_MODULE_PROGRESS {
        integer id PK
        integer user_id FK
        text module_id
        text status
        integer progress_percent
    }

    ACHIEVEMENTS {
        bigint id PK
        text slug UK
        text name
        text condition_type
        integer condition_value
    }
    USER_ACHIEVEMENTS {
        bigint id PK
        bigint user_id FK
        bigint achievement_id FK
        text unlocked_at
    }
    ASSESSMENTS {
        bigint id PK
        text slug UK
        text assessment_type
        integer is_active
    }
    ASSESSMENT_QUESTIONS {
        bigint id PK
        text category
        text question
        text correct_answer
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
        integer score
        integer total_questions
        integer correct_answers
    }

    COMPETITION_ROOMS {
        bigint id PK
        text code UK
        bigint mission_id FK
        bigint host_user_id FK
        bigint ended_by FK
        text status
        integer duration_seconds
    }
    COMPETITION_MEMBERS {
        bigint room_id PK,FK
        bigint user_id PK,FK
        text status
        integer correct_count
        integer hints_used
        integer score
    }
    COMPETITION_ROOM_MISSIONS {
        bigint room_id PK,FK
        bigint mission_id PK,FK
        integer order_index
        integer score_value
    }
    COMPETITION_MISSION_SOLVES {
        bigint room_id PK,FK
        bigint user_id PK,FK
        bigint mission_id PK,FK
        integer awarded_score
        text solved_at
    }
    COMPETITION_ROOM_QUESTIONS {
        bigint room_id PK,FK
        bigint question_id PK,FK
        integer order_index
    }
    COMPETITION_ANSWERS {
        bigint room_id PK,FK
        bigint user_id PK,FK
        bigint question_id PK,FK
        text answer
        integer is_correct
    }
    COMPETITION_HINT_USAGE {
        bigint room_id PK,FK
        bigint user_id PK,FK
        bigint hint_id PK,FK
        text used_at
    }
    COMPETITION_BOTS {
        bigint id PK
        bigint room_id FK
        text display_name
        text difficulty
        integer score
    }

    USERS ||--o{ AUTH_SESSIONS : has
    USERS ||--o{ PASSWORD_RESET_TOKENS : requests
    USERS o|--o{ ACTIVITY_LOGS : generates
    USERS ||--o{ USER_PROGRESS : tracks
    USERS ||--o{ USER_ANSWERS : submits
    USERS ||--o{ USER_HINTS : uses
    USERS ||--o{ USER_LEARNING_SESSIONS : starts
    USERS ||--o{ LEARNING_MODULE_PROGRESS : learns
    USERS ||--o{ USER_ACHIEVEMENTS : earns
    USERS ||--o{ ASSESSMENT_RESULTS : receives
    USERS ||--o{ COMPETITION_MEMBERS : joins
    USERS ||--o{ COMPETITION_ROOMS : hosts
    USERS o|--o{ COMPETITION_ROOMS : ends

    LEARNING_PATHS ||--o{ LEARNING_PATH_STAGES : contains
    LEARNING_PATH_STAGES o|--o{ LEARNING_PATH_STAGES : prerequisite
    LEARNING_PATHS o|--o{ MISSIONS : groups
    LEARNING_PATH_STAGES o|--o{ MISSIONS : organizes
    MISSIONS ||--o{ MISSION_TASKS : has
    MISSIONS ||--o{ QUESTIONS : has
    MISSIONS ||--o{ HINTS : has
    MISSIONS ||--o| PACKET_TRACER_LABS : includes
    MISSIONS ||--o{ USER_PROGRESS : measures
    MISSIONS o|--o{ USER_LEARNING_SESSIONS : studied_in

    QUESTIONS ||--o{ USER_ANSWERS : answered_by
    HINTS ||--o{ USER_HINTS : used_by
    ACHIEVEMENTS ||--o{ USER_ACHIEVEMENTS : unlocks
    ASSESSMENTS ||--o{ ASSESSMENT_QUESTION_ASSIGNMENTS : contains
    ASSESSMENT_QUESTIONS ||--o{ ASSESSMENT_QUESTION_ASSIGNMENTS : assigned_to
    ASSESSMENTS o|--o{ ASSESSMENT_RESULTS : produces

    MISSIONS ||--o{ COMPETITION_ROOMS : base_mission
    COMPETITION_ROOMS ||--o{ COMPETITION_MEMBERS : has
    COMPETITION_ROOMS ||--o{ COMPETITION_ROOM_MISSIONS : schedules
    MISSIONS ||--o{ COMPETITION_ROOM_MISSIONS : selected_for
    COMPETITION_MEMBERS ||--o{ COMPETITION_MISSION_SOLVES : completes
    MISSIONS ||--o{ COMPETITION_MISSION_SOLVES : solved
    COMPETITION_ROOMS ||--o{ COMPETITION_ROOM_QUESTIONS : selects
    QUESTIONS ||--o{ COMPETITION_ROOM_QUESTIONS : appears_in
    COMPETITION_MEMBERS ||--o{ COMPETITION_ANSWERS : submits
    QUESTIONS ||--o{ COMPETITION_ANSWERS : answered_in
    COMPETITION_MEMBERS ||--o{ COMPETITION_HINT_USAGE : uses
    HINTS ||--o{ COMPETITION_HINT_USAGE : consumed_in
    COMPETITION_ROOMS ||--o{ COMPETITION_BOTS : contains
```

## กฎสำคัญของข้อมูล

- `user_progress`, `user_answers`, `user_hints` และ `user_achievements` ไม่ซ้ำต่อคู่ FK ของตน (ผู้ใช้หนึ่งคนมีสถานะหรือรายการเดียวต่อ mission/question/hint/achievement)
- `assessment_question_assignments` เป็นตารางเชื่อม many-to-many ระหว่างแบบประเมินกับคลังคำถาม และใช้ primary key แบบคู่ `(assessment_id, question_id)`
- ตารางการแข่งขันที่เก็บผลต่อผู้เล่น (`competition_members`, `competition_answers`, `competition_hint_usage`, `competition_mission_solves`) ผูกผู้เล่นผ่านคีย์คู่ `(room_id, user_id)`
- `packet_tracer_labs.mission_id` เป็น unique จึงมีไฟล์ Packet Tracer ได้ไม่เกินหนึ่งไฟล์ต่อ mission
- `learning_module_progress` มีใน SQLite development schema (`server/db.ts`) แต่ยังไม่อยู่ใน Supabase schema; หากต้องการให้สถานะบทเรียน sync ข้ามอุปกรณ์ ควรเพิ่มตารางนี้ใน `supabase/schema.sql`
