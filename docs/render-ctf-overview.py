from pathlib import Path
from html import escape

root = Path(__file__).resolve().parent
s = ['''<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1220" viewBox="0 0 1600 1220">
<defs><marker id="a" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto-start-reverse"><path d="M0 0L9 4.5L0 9" fill="#42688c"/></marker><linearGradient id="bg" x2="0" y2="1"><stop stop-color="#eaf6ff"/><stop offset="1" stop-color="#ffffff"/></linearGradient><linearGradient id="navy" x2="1" y2="0"><stop stop-color="#033769"/><stop offset="1" stop-color="#087dd1"/></linearGradient><filter id="shadow" x="-15%" y="-15%" width="135%" height="140%"><feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#164f83" flood-opacity=".13"/></filter></defs>
<style>text{font-family:'Leelawadee UI',Tahoma,sans-serif;fill:#17345a}.title{font-size:33px;font-weight:bold}.head{font-size:23px;font-weight:bold}.body{font-size:20px}.small{font-size:17px}.white{fill:white;font-weight:bold;font-size:23px}</style>
<rect width="1600" height="1220" fill="url(#bg)"/>
<circle cx="1480" cy="90" r="240" fill="#cdeeff" opacity=".3"/><circle cx="30" cy="1090" r="220" fill="#e0f2fe" opacity=".4"/>
<text x="800" y="48" text-anchor="middle" class="title">Network CTF System Workflow</text>
<text x="800" y="82" text-anchor="middle" class="body">ภาพรวมระบบ • User / Admin • การตรวจ Flag และคะแนน • Google Login</text>''']

def text(x,y,t,cls='body'):
    s.append(f'<text x="{x}" y="{y}" class="{cls}">{escape(t)}</text>')

def icon(x,y,kind,color='white',scale=1):
    paths={
      'user':'<circle cx="16" cy="9" r="6" fill="currentColor" stroke="none"/><path d="M5 29v-5c0-10 22-10 22 0v5Z" fill="currentColor" stroke="none"/>',
      'shield':'<path d="M16 2L29 7v10c0 8-13 14-13 14S3 25 3 17V7Z"/><path d="m9 16 5 5 10-11"/>',
      'network':'<rect x="10" y="1" width="12" height="8" rx="2"/><path d="M16 9v9M5 18h22M5 18v5M27 18v5"/><rect x="0" y="23" width="10" height="8" rx="2"/><rect x="22" y="23" width="10" height="8" rx="2"/>',
      'book':'<path d="M16 7C10 2 2 4 2 4v23s8-2 14 3c6-5 14-3 14-3V4s-8-2-14 3Z M16 7v23"/>',
      'code':'<path d="m9 8-8 8 8 8m14-16 8 8-8 8M19 3l-6 26"/>',
      'db':'<ellipse cx="16" cy="6" rx="14" ry="5"/><path d="M2 6v20c0 7 28 7 28 0V6M2 16c0 7 28 7 28 0"/>',
      'flag':'<path d="M5 31V2c8-7 15 7 24 0v16c-9 7-16-7-24 0"/>',
      'trophy':'<path d="M8 2h16v12c0 12-16 12-16 0ZM8 6H2v6c0 5 6 6 8 6m14-12h6v6c0 5-6 6-8 6M16 23v7m-8 0h16"/>',
      'google':'<path d="M28 8A14 14 0 1 0 29 20H16"/>',
    }
    s.append(f'<g transform="translate({x} {y}) scale({scale})" fill="none" stroke="{color}" color="{color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">{paths.get(kind,paths["network"])}</g>')

def card(x,y,w,h,title,lines,color='#0076c9'):
    s.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="white" stroke="{color}" stroke-width="1.5" filter="url(#shadow)"/>')
    fill='url(#navy)' if color!='#dc4662' else color
    s.append(f'<path d="M{x+14} {y}H{x+w-14}Q{x+w} {y} {x+w} {y+14}V{y+49}H{x}V{y+14}Q{x} {y} {x+14} {y}" fill="{fill}"/>')
    kind='user' if 'User' in title else 'shield' if 'Admin' in title or 'Access' in title else 'db' if 'Supabase' in title else 'google' if 'Google' in title else 'code' if 'API' in title else 'book' if 'Frontend' in title else 'flag' if 'CTF' in title else 'network'
    icon(x+15,y+10,kind,scale=.86)
    text(x+53,y+33,title,'white')
    for i,l in enumerate(lines):
        if not l: continue
        if title in ['Frontend','Backend / API']:
            s.append(f'<rect x="{x+10}" y="{y+61+i*43}" width="{w-20}" height="37" rx="7" fill="{ "#edf7ff" if i%2==0 else "#f8fbfe"}"/>')
            icon(x+18,y+67+i*43,['book','flag','network','flag','user','trophy','code','code'][i], '#0785d0', .54)
            text(x+43,y+86+i*43,l,'small')
        else: text(x+18,y+80+i*31,l)

def line(points,label=None,lx=0,ly=0,dash=False,both=False):
    s.append(f'<polyline points="{points}" fill="none" stroke="#42688c" stroke-width="2.5" marker-end="url(#a)"'+(' marker-start="url(#a)"' if both else '')+(' stroke-dasharray="7 5"' if dash else '')+'/>')
    if label: text(lx,ly,label,'small')

card(35,130,250,220,'ผู้เล่น (User)',['เข้าสู่ระบบ / Google','เรียนรู้และเลือกโจทย์','แก้ Lab และส่ง Flag','แข่งขัน / ดูผลอันดับ'])
card(35,390,250,225,'ผู้ดูแล (Admin)',['จัดการผู้ใช้และสิทธิ์','สร้างและเผยแพร่โจทย์','กำหนด Flag / คำใบ้','ติดตามผลและรายงาน'])
card(35,665,370,180,'Cisco Packet Tracer',['เปิดไฟล์ Lab บนเครื่องผู้เล่น','วิเคราะห์ / แก้ปัญหาเครือข่าย','ทดสอบแล้วกลับมาส่ง Flag'])

card(455,125,665,565,'Web Application • Hosted on Netlify',[],'#064b83')
card(475,195,260,450,'Frontend',['Learning / Dashboard','CTF Mission Room','Topology / Lab Download','Questions / Hints / Flag','Competition Room','Leaderboard / Profile','React + TypeScript','Tailwind CSS'],'#158bcf')
card(865,195,235,450,'Backend / API',['Authentication','Mission Management','Flag Verification','XP / Coins / Scoring','Competition Logic','Admin / Reports','Node.js + Express','Netlify Functions'],'#158bcf')
line('738,387 859,387','REST API',755,369,both=True)
text(751,423,'HTTPS (TLS)','small')
line('285,243 449,243','เข้าสู่ระบบ / เล่น CTF',298,208)
line('285,503 449,503','จัดการระบบ',320,480)
line('35,300 15,300 15,640 205,640 205,659')
line('405,752 430,752 430,665 449,665','คำตอบ / Flag',308,650)

card(1240,125,325,445,'Supabase',['PostgreSQL Database','ผู้ใช้ / บทบาท / Session','Mission / Questions / Hints','Flag / Progress / Rewards','Competition / Scores','Activity / Assessment','','Authentication','อีเมลและ Google OAuth'],'#064b83')
line('1120,360 1233,360','อ่าน / บันทึก',1135,332,both=True)
text(1140,397,'ข้อมูล','small')
card(1240,600,325,220,'Google Login',['เข้าสู่ระบบด้วยบัญชี Google','OAuth ผ่าน Supabase Auth','กลับสู่เว็บผ่าน Callback','สร้าง Session ของระบบ'],'#1678c6')
line('1395,600 1395,577','OAuth',1420,592,both=True)
line('1240,748 1150,748 1150,665 1125,665',dash=True)

card(455,720,665,125,'Authentication &amp; Access'.replace('&amp;','&'),['Session Cookie: HttpOnly / Secure ใน production','ตรวจ Role ที่ API • รหัสผ่าน local ใช้ scrypt + salt'],'#dc4662')

card(35,885,1530,205,'เส้นทางหลักของผู้เล่น CTF',[],'#064b83')
steps=[('1  Login',['อีเมล / รหัสผ่าน','หรือ Google Login']),('2  เลือก Mission',['อ่านสถานการณ์','ดู Topology / Lab']),('3  เปิด Packet Tracer',['วิเคราะห์เครือข่าย','แก้ไขและทดสอบ']),('4  ส่งคำตอบ / Flag',['ฝึก: ตอบถูกครบก่อน','API ตรวจ Flag']),('5  รับผล / คะแนน',['บันทึก Progress','XP / อันดับแข่งขัน'])]
for i,(title,lines) in enumerate(steps):
    x=55+i*302
    s.append(f'<rect x="{x}" y="950" width="280" height="119" rx="12" fill="#e8f4fc"/>')
    s.append(f'<circle cx="{x+34}" cy="976" r="21" fill="#087ac9"/>')
    icon(x+21,963,['user','flag','network','flag','trophy'][i],scale=.8)
    text(x+65,984,title,'small')
    for j,l in enumerate(lines): text(x+13,1020+j*29,l)
    if i<4: line(f'{x+280},1007 {x+299},1007')
text(50,1125,'ฝึก CTF: Flag ผิด → กลับไปวิเคราะห์ • ใช้คำใบ้ลด XP • ผ่านแล้วรับรางวัลและปลดล็อก Mission ถัดไป','small')
text(50,1158,'แข่งขัน: Lobby → Countdown → แก้โจทย์ / ส่ง Flag → คะแนนโจทย์ + โบนัสเวลา − คำใบ้ → ห้องจบจึงเปิดผลอันดับ','small')
text(50,1191,'ไฟล์ Lab ที่อัปโหลดบน Netlify ยังใช้พื้นที่ชั่วคราว • ระบบตรวจคำตอบและ Flag; การแก้ Lab ทำใน Packet Tracer บนเครื่องผู้เล่น','small')
s.append('</svg>')
(root/'network-ctf-overview.svg').write_text('\n'.join(s),encoding='utf-8')
print(root/'network-ctf-overview.svg')
