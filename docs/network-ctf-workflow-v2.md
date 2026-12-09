# Network CTF Workflow

ภาพ: [network-ctf-workflow-v2.svg](network-ctf-workflow-v2.svg)

```mermaid
flowchart TD
    U[ผู้เล่นเข้าสู่ระบบ] --> LOGIN{เลือกวิธีเข้าสู่ระบบ}
    LOGIN --> EMAIL[อีเมลและรหัสผ่าน]
    LOGIN --> GOOGLE[Google Login / OAuth ผ่าน Supabase Auth]
    EMAIL --> SESSION[ตรวจสอบตัวตน / สร้าง Session / ตรวจสิทธิ์]
    GOOGLE --> SESSION
    SESSION --> D[Dashboard]
    D --> L[เรียนรู้ / แบบทดสอบ / Lab]
    L --> P
    D --> P[โหมดฝึก: เลือก Mission]
    P --> T[อ่านสถานการณ์ / ดู Topology / ดาวน์โหลด Lab]
    T --> N[เปิด Packet Tracer บนเครื่อง: วิเคราะห์และแก้เครือข่าย]
    N --> Q[ตอบคำถามให้ถูกครบ]
    Q --> F[ส่ง Flag ให้ API ตรวจ]
    F --> V{Flag ถูกต้อง?}
    V -->|ไม่ถูก| N
    V -->|ถูก| R[บันทึกผล / XP / Coins / Achievements / ปลดล็อก Mission ถัดไป]
    N -. ใช้คำใบ้: หัก XP .-> N
    D --> C[โหมดแข่งขัน: สร้างห้องหรือเข้าด้วยรหัส]
    C --> W[Lobby / Host เริ่ม / Countdown]
    W --> B[แก้โจทย์และส่ง Flag ภายในเวลา]
    B --> K{API ตรวจสมาชิก เวลา และ Flag}
    K -->|Flag ผิด| B
    K -->|Flag ถูก| S[บันทึกคะแนนโจทย์ + โบนัสเวลา - ค่าคำใบ้]
    S --> E{ทำครบทุก Mission?}
    E -->|ยังไม่ครบ| B
    E -->|ครบ| X[ผู้เล่นจบการแข่งขัน]
    X --> Z[เมื่อห้องจบ: เปิดคะแนนและจัดอันดับ]
    W -->|หมดเวลา / Host จบ| Z
    A[Admin เข้าสู่ระบบ / ตรวจสิทธิ์] --> M[จัดการ Mission / Flag / คำถาม / คำใบ้ / Lab]
    M --> PUB[เผยแพร่ Mission]
    PUB --> P
    PUB --> C
    A --> REPORT[Users / Activity / Analytics / Reports]
    R --> REPORT
    Z --> REPORT
```

สถาปัตยกรรมตาม `netlify.toml`: React frontend → Express API ใน Netlify Functions → PostgreSQL บน Supabase เมื่อกำหนด DATABASE_URL; ใช้ SQLite สำหรับการพัฒนาบนเครื่องเมื่อไม่ได้กำหนด DATABASE_URL ตาม README. Supabase Auth ใช้เมื่อ AUTH_PROVIDER=supabase และรองรับ Google Login ผ่าน OAuth.

โหมดฝึกตรวจคำตอบครบก่อนตรวจ Flag ตาม `server/api.ts`; XP = max(30, xp_reward - ค่าคำใบ้) และให้รางวัลครั้งแรกที่ผ่าน. โหมดแข่งขันตรวจ Flag และคิดคะแนนตาม `server/competitions.ts` และ `server/competition-scoring.ts`; คำถามทบทวนไม่เพิ่มคะแนนแข่งขัน. ผู้เข้าแข่งขันดูคะแนนได้หลังห้องจบ.

Packet Tracer ทำงานบนเครื่องผู้เล่น เว็บตรวจคำตอบและ Flag ไม่ได้ตรวจการแก้ไขไฟล์ Packet Tracer โดยอัตโนมัติ. ตาม README ไฟล์ที่อัปโหลดบน Netlify Functions ยังอยู่ในพื้นที่ชั่วคราว จึงไม่แสดง Supabase Storage เป็นส่วนที่ทำเสร็จแล้ว.

แก้ไขภาพผ่าน `render-ctf-workflow.py` แล้วรัน `python docs/render-ctf-workflow.py`.
