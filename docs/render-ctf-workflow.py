from pathlib import Path
from html import escape

ROOT = Path(__file__).resolve().parent
parts = ['''<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1370" viewBox="0 0 1600 1370">
<defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0 0L10 5L0 10" fill="#64748b"/></marker></defs>
<style>text{font-family:'Leelawadee UI','Noto Sans Thai',Tahoma,sans-serif} .title{font-size:34px;font-weight:700;fill:#0f172a}.section{font-size:24px;font-weight:700}.label{font-size:21px;font-weight:700;fill:#0f172a}.body{font-size:18px;fill:#334155}.small{font-size:16px;fill:#475569}</style>
<rect width="1600" height="1370" fill="#f8fafc"/>
<text x="50" y="58" class="title">NETWORK ENGINEER CAPTURE THE FLAG</text>
<text x="50" y="91" class="body">Workflow ของโปรเจค • แก้ปัญหาเครือข่ายเพื่อค้นหาและส่ง Flag • อ้างอิงโค้ดปัจจุบัน</text>''']

def txt(x, y, s, cls='body', color=None):
    parts.append(f'<text x="{x}" y="{y}" class="{cls}"' + (f' fill="{color}"' if color else '') + f'>{escape(s)}</text>')

def panel(y, h, title, color):
    parts.append(f'<rect x="35" y="{y}" width="1530" height="{h}" rx="20" fill="white" stroke="{color}" stroke-width="2"/>')
    txt(55, y+34, title, 'section', color)

def box(x, y, w, title, lines, color='#dbeafe', h=110):
    parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{color}"/>')
    txt(x+15, y+31, title, 'label')
    for i, line in enumerate(lines): txt(x+15, y+59+i*25, line)

def arrow(x1, y1, x2, y2, dashed=False):
    parts.append(f'<path d="M{x1} {y1} L{x2} {y2}" fill="none" stroke="#64748b" stroke-width="2.5" marker-end="url(#arrow)"' + (' stroke-dasharray="7 5"' if dashed else '') + '/>')

def row(y, entries, color):
    for i,(title,lines) in enumerate(entries):
        x=55+i*302
        box(x,y,282,title,lines,color)
        if i<4: arrow(x+282,y+55,x+300,y+55)

panel(115, 140, '01  เข้าสู่ระบบและเลือกเส้นทาง', '#2563eb')
row(165,[('ผู้เล่น / ผู้ดูแลระบบ',['สมัครหรือเข้าสู่ระบบ']),('Authentication',['อีเมล + รหัสผ่าน','Google Login (OAuth)']),('Session + Role',['ตรวจสอบสิทธิ์ฝั่ง API']),('Dashboard',['เลือกฝึก CTF / แข่งขัน']),('Learning (เสริม)',['บทเรียน • Lab • แบบทดสอบ'])], '#eff6ff')

panel(275, 265, '02  PRACTICE CTF — ฝึกแก้โจทย์รายบุคคล', '#0284c7')
row(325,[('เลือก Mission',['อ่านสถานการณ์และเป้าหมาย']),('สำรวจ Topology',['ดาวน์โหลด Lab ของโจทย์']),('วิเคราะห์และแก้ปัญหา',['เปิด Packet Tracer บนเครื่อง','ตรวจ CLI / ทดสอบเครือข่าย']),('ยืนยัน Root Cause',['ตอบคำถามให้ถูกครบ','แล้วส่ง FLAG{...}']),('API ตรวจ Flag',['ถูก → ผ่านภารกิจ','ผิด → กลับไปวิเคราะห์'])], '#e0f2fe')
arrow(1390,435,1390,465)
box(1050,465,475,'ผ่านแล้ว: บันทึกผลและปลดล็อกโจทย์ถัดไป', ['รับ XP / Coins • อัปเดต Level และ Achievements'], '#dcfce7', 65)
txt(70,475,'คำใบ้ (เลือกใช้) → ลด XP ที่ได้รับเมื่อผ่านภารกิจ', 'body')
txt(70,508,'Flag ผิด / คำถามยังไม่ครบ → วิเคราะห์และแก้ไข → ส่งใหม่', 'body')

panel(560, 270, '03  COMPETITION CTF — แข่งขันภายในห้อง', '#7c3aed')
row(610,[('Host สร้างห้อง',['เลือกชุด Mission / เวลา']),('ผู้เล่นเข้าด้วยรหัสห้อง',['Lobby → Host เริ่มเกม']),('Countdown → Running',['แก้ Lab / ค้นหา Flag','ใช้คำใบ้ได้โดยมีค่าหัก']),('ส่ง Flag แต่ละ Mission',['API ตรวจสมาชิก / เวลา','ตรวจ Flag / ป้องกันส่งซ้ำ']),('บันทึกคะแนนสะสม',['ทำครบ → จบของผู้เล่น','ยังไม่ครบ → โจทย์ถัดไป'])], '#ede9fe')
txt(70,757,'Flag ผิด → กลับไปแก้โจทย์และส่งใหม่ภายในเวลาที่กำหนด', 'body')
txt(70,789,'คะแนน = คะแนนโจทย์ + โบนัสเวลาที่เหลือ − ค่าคำใบ้  •  คำถามทบทวนไม่เพิ่มคะแนนแข่งขัน', 'body')
box(1110,740,415,'การแข่งขันจบ → เปิดผลจัดอันดับ',['หมดเวลา / Host จบ / ผู้เล่นทำครบ'], '#dcfce7', 72)

panel(850, 180, '04  ADMIN — เตรียมโจทย์และติดตามผล', '#d97706')
row(900,[('เข้าสู่ระบบ Admin',['API ตรวจสิทธิ์ผู้ดูแล']),('สร้าง / แก้ไข Mission',['สถานการณ์ • Topology','คำถาม • Flag • คำใบ้']),('จัดการไฟล์และเนื้อหา',['Packet Tracer / บทเรียน','แบบทดสอบ / Achievements']),('เผยแพร่โจทย์',['ผู้เล่นเห็น Mission','ที่มีสถานะ Published']),('ติดตามผลระบบ',['Users / Activity','Analytics / Reports'])], '#fef3c7')

panel(1050, 235, '05  SYSTEM — เส้นทางข้อมูลและการตรวจสอบ', '#0f766e')
box(55,1105,330,'Frontend • Netlify',['React + TypeScript','CTF / ห้องแข่งขัน / Admin'], '#ccfbf1')
box(465,1105,395,'Backend • Netlify Functions',['Node.js + Express REST API','Session / Role / Flag / Scoring'], '#ccfbf1')
box(940,1105,340,'Supabase',['PostgreSQL: โจทย์ / ผล / คะแนน','Auth: เมื่อเปิดใช้ Supabase'], '#ccfbf1')
box(1330,1105,210,'Google Login',['OAuth ผ่าน','Supabase Auth'], '#eff6ff')
arrow(385,1160,460,1160); arrow(860,1160,935,1160); arrow(1330,1160,1285,1160)
txt(390,1140,'HTTPS', 'small'); txt(865,1140,'ข้อมูล', 'small')
txt(70,1251,'Packet Tracer ทำงานบนเครื่องผู้เล่น; เว็บรับคำตอบและ Flag เพื่อตรวจสอบ ไม่ได้ตรวจไฟล์ Lab อัตโนมัติ', 'body')
txt(50,1321,'Security: ตรวจ Session และสิทธิ์ที่ API • Cookie HttpOnly / Secure ใน production • รหัสผ่าน local ใช้ scrypt', 'small')
txt(50,1351,'หมายเหตุ: ไฟล์ Lab ที่อัปโหลดบน Netlify ยังใช้พื้นที่ชั่วคราวตาม README; Supabase Storage เป็นงานที่ต้องต่อยอด', 'small')
parts.append('</svg>')
(ROOT/'network-ctf-workflow-v2.svg').write_text('\n'.join(parts),encoding='utf-8')
print(ROOT/'network-ctf-workflow-v2.svg')
