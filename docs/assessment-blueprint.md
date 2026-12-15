# Assessment Blueprint: Pre-test / Post-test รายโมดูล

> เอกสารนี้**ไม่มีเฉลย** (ปลอดภัยสำหรับ repo สาธารณะ)
> คลังข้อสอบฉบับเต็มพร้อมเฉลยอยู่ที่ `private/assessment-bank.json` ซึ่งอยู่ใน `.gitignore` ห้าม commit ไฟล์นี้

## 1. ขอบเขต (อ้างอิง proposal 2.3.4.4-2.3.4.6)

| รายการ | ค่า |
|---|---|
| จำนวนโมดูล | 17 |
| ข้อสอบต่อชุด | 5 ข้อ (ปรนัย 4 ตัวเลือก A-D ถูกข้อเดียว) |
| ชุดต่อโมดูล | Pre-test 1 ชุด + Post-test 1 ชุด |
| รวม | 17 x 5 x 2 = **170 ข้อ** |
| ภาษา | ทุกข้อความมีทั้ง TH และ EN |

- **Pre-test:** วัดความรู้เดิมก่อนเรียนโมดูล
- **Post-test:** วัดผลการเรียนรู้หลังเรียนโมดูล

## 2. หลักการออกแบบแบบคู่ขนาน (parallel forms)

- ข้อ `NN-pre-k` และ `NN-post-k` (k = 1..5) **วัดวัตถุประสงค์เดียวกัน** (field `objective` เหมือนกัน) และ**ระดับความยากเท่ากัน**
- แต่**ไม่ใช่ข้อเดียวกัน**: เปลี่ยนตัวเลข สถานการณ์ หรือแง่มุมของแนวคิด
  - เช่น pre ถาม /28 แต่ post ถาม /27
  - หรือ pre ถาม LACP แต่ post ถาม PAgP ด้วยกติกาการจับคู่โหมดแบบเดียวกัน
- เหตุผล: ถ้าใช้ข้อเดิมซ้ำ ผู้เรียนอาจจำคำตอบจาก pre-test ได้ (testing effect) ทำให้คะแนน post สูงเกินจริงและ gain ไม่สะท้อนการเรียนรู้

### โครงสร้างความยาก (เหมือนกันทุกชุด)

| ข้อ | ระดับ | Bloom (โดยประมาณ) | ลักษณะ |
|---|---|---|---|
| 1 | easy | Remember | นิยาม ค่าเริ่มต้น หรือหน้าที่ |
| 2 | easy | Remember / Understand | จำแนกประเภท คำสั่ง หรือโปรโตคอล |
| 3 | medium | Apply | คำนวณ หรือเลือกคำสั่ง IOS ที่ถูกต้อง |
| 4 | medium | Apply / Analyze | ตีความ output หรือสถานการณ์ |
| 5 | hard | Analyze | วิเคราะห์ปัญหาจากคอนฟิก หรือทำนายผลลัพธ์ |

- **ต่อชุด:** easy 2 / medium 2 / hard 1
- **รวมทั้งคลัง:** easy 68 / medium 68 / hard 34

### การกระจายตำแหน่งคำตอบ

- ทั้งคลัง: A 43 / B 43 / C 42 / D 42
- ภายในแต่ละโมดูลกระจายแบบหมุนเวียน ไม่มีรูปแบบซ้ำในชุดเดียว
- ตัวลวงสร้างจาก misconception ที่พบจริง เช่น
  - ใช้ wildcard แทน subnet mask
  - ลืมหารสองในสูตร full mesh
  - สับสนโหมด LACP กับ PAgP
  - สับสน local preference กับ AS-path prepending
- ไม่มีตัวเลือก "ถูกทุกข้อ" หรือ "ไม่มีข้อใดถูก"

## 3. Blueprint รายโมดูล (วัตถุประสงค์ของข้อคู่ 1-5)

ทุกโมดูลมีระดับความยากตามลำดับ: 1-2 easy, 3-4 medium, 5 hard

**01 Network Fundamentals & Physical Layer**
1. จับคู่อุปกรณ์และ PDU กับชั้น OSI
2. เลือกชนิดสายทองแดงให้ถูกกับการเชื่อมต่อ
3. คุณสมบัติและข้อจำกัดของสื่อ
4. นับ broadcast domain
5. การเปลี่ยน MAC/IP เมื่อแพ็กเก็ตข้ามเราเตอร์

**02 IP Addressing, Subnetting & VLSM**
1. หา network/broadcast address
2. จำนวนโฮสต์ต่อ prefix
3. เลือก prefix เล็กสุดตามจำนวนโฮสต์
4. ตรวจว่าที่อยู่เป็นโฮสต์ที่ใช้ได้หรือไม่
5. จัดสรร VLSM จากใหญ่ไปเล็ก

**03 Switching & Cisco IOS Fundamentals**
1. โหมดคำสั่ง IOS
2. การเรียนรู้และ forward ด้วยตาราง MAC
3. running-config กับ startup-config
4. การตั้งค่า management (SVI และ default-gateway)
5. การตั้งค่า SSH

**04 Static Routing & IPv6**
1. ไวยากรณ์ static/default route
2. ชนิดที่อยู่ IPv6
3. การย่อ IPv6
4. longest-prefix match
5. floating static route

**05 Dynamic Routing (RIP/OSPF/EIGRP)**
1. ค่า AD เริ่มต้น
2. metric ของแต่ละโปรโตคอล
3. คำนวณ OSPF cost
4. network statement กับ wildcard
5. แก้ปัญหา OSPF adjacency

**06 Network Troubleshooting**
1. เลือกเครื่องมือวินิจฉัย
2. วิธีแก้ปัญหาแบบไล่ชั้น
3. อ่านสถานะอินเทอร์เฟซ
4. แยกจุดเสียจากผล ping
5. วินิจฉัยการตั้งค่า IP ของโฮสต์

**07 VLAN & Trunk**
1. จุดประสงค์และค่าเริ่มต้นของ VLAN
2. สร้าง VLAN และกำหนด access port
3. พารามิเตอร์ trunk 802.1Q
4. พฤติกรรมของ native VLAN และ allowed VLAN
5. ผลการเจรจา DTP

**08 Inter-VLAN Routing**
1. ความจำเป็นและวิธีของ inter-VLAN routing
2. บทบาทของพอร์ตและอินเทอร์เฟซ
3. การตั้งค่า subinterface/SVI
4. แก้ปัญหาการตั้งค่า
5. วิเคราะห์การไหลของแพ็กเก็ต

**09 STP & RSTP**
1. จุดประสงค์ของ STP และปัญหา loop
2. เกณฑ์เลือก root bridge
3. หา root จาก bridge ID
4. บทบาทและสถานะพอร์ตของ RSTP
5. PortFast/BPDU Guard

**10 EtherChannel & LACP**
1. ประโยชน์ของ EtherChannel
2. โปรโตคอลเจรจา
3. ทำนายผลการจับคู่โหมด
4. การตั้งค่าสมาชิกและ port-channel
5. แก้ปัญหาค่าไม่สอดคล้อง

**11 DHCPv4**
1. ขั้นตอน DORA
2. transport และ APIPA
3. ตั้งค่า DHCP server บน IOS
4. ตำแหน่งของ ip helper-address
5. วินิจฉัย DHCP จากคอนฟิก

**12 Switch Security**
1. การ hardening Layer 2 พื้นฐาน
2. จุดประสงค์และค่าเริ่มต้นของ port security
3. ตัวเลือก port security
4. DHCP snooping/DAI
5. แก้ปัญหา violation

**13 HSRP & Gateway Redundancy**
1. จุดประสงค์และชนิดของ FHRP
2. virtual IP/MAC
3. การเลือก active router
4. priority และ preempt
5. interface tracking

**14 WAN Fundamentals & Branch Connectivity**
1. แนวคิด WAN และบทบาทของผู้ให้บริการ
2. DCE/DTE และ demarc
3. addressing ลิงก์ /30
4. routing สำหรับสาขา
5. เปรียบเทียบ hub-and-spoke กับ full mesh

**15 Serial, HDLC & PPP Authentication**
1. ชนิด encapsulation ของ serial
2. LCP/NCP
3. clocking ของ serial
4. PAP กับ CHAP
5. แก้ปัญหา CHAP

**16 DNS & Router Name Lookup**
1. บทบาทของ DNS
2. ชนิด record
3. พฤติกรรม domain-lookup ของเราเตอร์
4. แหล่งแปลงชื่อ (ip host, DHCP dns-server)
5. แก้ปัญหาการแปลงชื่อ

**17 Advanced BGP & Routing Policy**
1. พื้นฐาน BGP
2. eBGP กับ iBGP
3. ตั้งค่า neighbor และ network
4. ลำดับการเลือก best path
5. เลือกเครื่องมือ policy สำหรับทราฟฟิกขาเข้าและขาออก

> หมายเหตุ: โมดูล 01-06 อิงเนื้อหาใน `src/content/learning/*` ส่วนโมดูล 07-17 อิงหลักสูตรมาตรฐาน CCNA (SRWE/ENSA) เพราะเนื้อหาในแอปยังไม่ครบ ควรให้ `network-content-designer` ตรวจว่าวัตถุประสงค์ตรงกับบทเรียนจริงเมื่อเนื้อหาเสร็จ

## 4. การวิเคราะห์คะแนนสำหรับงานวิจัย

### 4.1 การจับคู่ข้อมูล

- วิเคราะห์เฉพาะผู้เรียนที่มี**ทั้ง** pre และ post ของโมดูลเดียวกัน (paired data)
- คีย์ในการจับคู่: (user, module)
- ใช้เฉพาะ**ความพยายามครั้งแรก**ของแต่ละชุด
- pre ต้องทำก่อนเริ่มเรียนโมดูล และ post ต้องทำหลังเรียนจบ
- บันทึกเวลาไว้ตรวจลำดับ

### 4.2 ตัวชี้วัดต่อผู้เรียนต่อโมดูล (คะแนนเต็ม 5)

- **Raw improvement:** `Δ = post − pre`
- **Normalized gain (Hake):** `g = (post − pre) / (5 − pre)`
  - ถ้า `pre = 5` ให้ g = ไม่นิยาม (null) และตัดออกจากค่าเฉลี่ย g แต่รายงานจำนวนไว้
  - ค่า g อาจติดลบได้

### 4.3 ตัวชี้วัดระดับกลุ่ม

- **Class average gain:** `<g> = (mean_post − mean_pre) / (5 − mean_pre)`
  - ควรใช้ค่านี้รายงานหลัก เพราะเสถียรกว่าค่าเฉลี่ยของ g รายคน
- **เกณฑ์ Hake:** g < 0.3 ต่ำ / 0.3 ≤ g < 0.7 ปานกลาง / g ≥ 0.7 สูง
- **การทดสอบนัยสำคัญ:**
  - หลัก: paired t-test
  - ถ้าข้อมูลไม่ปกติหรือกลุ่มเล็ก (n < 30) ใช้ Wilcoxon signed-rank
  - รายงาน effect size ด้วย Cohen's d_z = mean(Δ) / sd(Δ)
- **ภาพรวมทุกโมดูล:**
  - รวมคะแนนเป็นเปอร์เซ็นต์ (เต็ม 85 ต่อฝั่ง) เฉพาะผู้ที่ทำครบ
  - หรือรายงานรายโมดูลแล้วเฉลี่ยแบบถ่วงน้ำหนักตามจำนวนผู้ทำ

### 4.4 คุณภาพข้อสอบ (item analysis)

- **Difficulty index** `p` = สัดส่วนผู้ตอบถูกต่อข้อ
  - คาดหวังว่า pre มีค่าต่ำกว่า post
  - ข้อที่ p ≈ 1 ทั้ง pre และ post ไม่ช่วยวัดพัฒนาการ
- **ความเท่าเทียมของข้อคู่:** เทียบ `p` ของ `NN-pre-k` กับ `NN-post-k`
  - ในกลุ่มที่เรียนแล้ว (หรือนำร่อง) ถ้าต่างกันเกิน 0.2 ให้ทบทวนข้อคู่นั้น
- **Discrimination** (point-biserial หรือ upper-lower 27%)
  - ควร ≥ 0.2
  - ถ้าติดลบ แสดงว่าตัวเลือกหรือเฉลยอาจมีปัญหา
- **Distractor analysis:** ตัวลวงที่ไม่มีใครเลือกเลยควรปรับปรุง
- **ความเที่ยง:** 5 ข้อต่อชุดสั้นเกินไปสำหรับ KR-20 รายชุด ให้คำนวณ KR-20 จากชุดรวม 85 ข้อแทน และระบุข้อจำกัดนี้ในรายงาน

### 4.5 ข้อกำหนดด้านความถูกต้องของข้อมูล

- ห้ามแก้หรือลบข้อที่มีผลสอบผูกอยู่แล้ว ถ้าจะปรับให้สร้างข้อใหม่และ version ใหม่ (`version` ใน JSON)
- เก็บ `version` ของคลังไว้คู่กับผลสอบ
- ไม่แสดงเฉลยหรือ explanation ให้ผู้เรียนเห็นหลังทำ pre-test (ป้องกันการจำคำตอบ) แต่แสดงหลัง post-test ได้

## 5. หมายเหตุการนำเข้า (สำหรับ `backend-dev` / `db-auth-engineer`)

### การแมป field

| คลังข้อสอบ (`private/assessment-bank.json`) | ตาราง `assessment_questions` |
|---|---|
| `question.th/en` | `question` |
| `options.a-d` | `option_a..option_d` |
| `correctAnswer` (ตัวพิมพ์เล็ก) | `correct_answer` (ข้อมูลเดิมใช้ตัวพิมพ์ใหญ่ `'A'-'D'` ให้แปลงเป็นตัวพิมพ์ใหญ่) |
| `explanation.th/en` | `explanation` |
| `moduleId` | `category` |

- **ข้อความสองภาษา:** field เดิมเป็นข้อความเดียว ต้องตัดสินใจว่าจะเพิ่มคอลัมน์ `_th`/`_en` (migration ใหม่) หรือเก็บเป็น JSON
- **`category`:** ใช้ `moduleId` หรือชื่อโมดูล

### ข้อจำกัดของ schema ปัจจุบัน

`assessments.is_active` เปิดได้ทีละชุดต่อ `assessment_type` จึงรองรับ pre/post **รายโมดูล 17 คู่พร้อมกันไม่ได้** ต้องเลือกอย่างใดอย่างหนึ่ง:
- เพิ่ม `module_id` ให้ `assessments` และให้ active ได้ 1 ชุดต่อ (type, module)
- หรือเพิ่มตารางใหม่

ทั้งสองทางต้องทำเป็น migration ใหม่ตามกติกาใน `CLAUDE.md`

### ข้อห้าม

- ห้ามนำไฟล์คลังข้อสอบหรือเฉลยไปไว้ใน `src/`, `public/` หรือ `server/db.ts`
- ให้นำเข้าผ่าน Admin UI หรือ script ที่อ่านไฟล์นอก repo / env path
