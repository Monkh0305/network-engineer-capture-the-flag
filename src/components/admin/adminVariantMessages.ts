import type { Language } from '../../context/LanguageContext';

// server/adminVariants.ts and adminPacketTracer.ts answer in English; map the known
// messages to TH/EN and fall back to the raw server text for anything else.
const knownMessages: Array<[RegExp, string, string]> = [
  [/^A variant with this name already exists/i, 'มี variant ชื่อนี้ในภารกิจนี้แล้ว กรุณาใช้ชื่ออื่น', 'A variant with this name already exists for this mission.'],
  [/^This flag is already used by another variant/i, 'flag นี้ถูกใช้กับ variant อื่นแล้ว ทุก variant ต้องมี flag ไม่ซ้ำกัน', 'This flag is already used by another variant. Every variant needs a unique flag.'],
  [/^Variant flag must differ from the mission legacy flag/i, 'flag ของ variant ต้องไม่ซ้ำกับ flag เดิมของภารกิจ (flag เดิมเคยถูกส่งให้ผู้เรียนแล้ว)', 'The variant flag must differ from the mission legacy flag (the legacy flag was exposed to learners before).'],
  [/^Learners already received this variant/i, 'มีผู้เรียนได้รับ variant นี้แล้ว จึงลบไม่ได้ ให้ปิดใช้งานแทน', 'Learners already received this variant, so it cannot be deleted. Deactivate it instead.'],
  [/^Flag verification is not configured/i, 'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า FLAG_HASH_PEPPER จึงบันทึก flag ไม่ได้ กรุณาแจ้งผู้ดูแลระบบ', 'The server has no FLAG_HASH_PEPPER configured, so flags cannot be saved. Contact the system operator.'],
  [/^Flag must use the FLAG\{\.\.\.\} format/i, 'flag ต้องอยู่ในรูปแบบ FLAG{...}', 'The flag must use the FLAG{...} format.'],
  [/^Flag is required/i, 'ต้องกำหนด flag เมื่อสร้าง variant ใหม่', 'A flag is required when creating a variant.'],
  [/^Name must contain/i, 'ชื่อต้องมี 1-120 ตัวอักษร', 'Name must contain 1-120 characters.'],
  [/^Description or scenario is too long/i, 'คำอธิบายหรือสถานการณ์ยาวเกินไป', 'The description or scenario is too long.'],
  [/^Topology must be valid JSON/i, 'Topology ต้องเป็น JSON ที่ถูกต้อง', 'Topology must be valid JSON.'],
  [/^Topology must be a JSON object/i, 'Topology ต้องเป็น JSON object', 'Topology must be a JSON object.'],
  [/^Checklists must be/i, 'Checklists ต้องเป็น JSON array', 'Checklists must be a JSON array.'],
  [/^A variant cannot move to another mission/i, 'ย้าย variant ไปภารกิจอื่นไม่ได้', 'A variant cannot move to another mission.'],
  [/^Drive link must be/i, 'ลิงก์ Drive ต้องเป็น https://drive.google.com หรือ https://docs.google.com', 'The Drive link must be an https://drive.google.com or https://docs.google.com URL.'],
  [/^Variant not found/i, 'ไม่พบ variant นี้ (อาจถูกลบไปแล้ว)', 'Variant not found (it may have been deleted).'],
  [/^Mission not found/i, 'ไม่พบภารกิจ', 'Mission not found.'],
  [/^File is too large/i, 'ไฟล์ใหญ่เกินไป (สูงสุด 25 MB)', 'The file is too large (maximum 25 MB).'],
  [/^Only \.pkt and \.pka files are allowed/i, 'รองรับเฉพาะไฟล์ .pka และ .pkt', 'Only .pka and .pkt files are allowed.'],
  [/^Packet Tracer file is required/i, 'กรุณาเลือกไฟล์ Packet Tracer', 'Please choose a Packet Tracer file.'],
  [/^Uploaded lab file not found/i, 'ไม่พบไฟล์แล็บที่อัปโหลดไว้', 'No uploaded lab file was found.'],
  [/^Disqualification not found/i, 'ไม่พบรายการตัดสิทธิ์นี้ (อาจถูกยกเลิกไปแล้ว)', 'Disqualification not found (it may already be revoked).'],
  [/^Invalid room id/i, 'รหัสห้องไม่ถูกต้อง', 'Invalid room id.'],
];

export function translateVariantError(cause: unknown, language: Language, fallbackTh: string, fallbackEn: string): string {
  const message = cause instanceof Error ? cause.message : '';
  const known = knownMessages.find(([pattern]) => pattern.test(message));
  if (known) return language === 'th' ? known[1] : known[2];
  return message || (language === 'th' ? fallbackTh : fallbackEn);
}

export function formatBytes(bytes: number | null, language: Language): string {
  if (bytes === null || bytes === undefined) return language === 'th' ? 'ไม่มีข้อมูล' : 'Unknown';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function formatDateTime(value: string | null, language: Language): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
