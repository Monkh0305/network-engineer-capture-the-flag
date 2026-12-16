import React, { useEffect, useId, useState } from 'react';
import { KeyRound, Link2, Save, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import type { AdminVariant, AdminVariantInput } from '../../types';

// Mirrors FLAG_FORMAT in server/flags.ts (validated again on the server).
const FLAG_FORMAT = /^FLAG\{[^{}\s]{1,120}\}$/i;
// Client hint only; the server validates the Drive link again (api-contract 10A.3).
const DRIVE_URL = /^https:\/\/(drive|docs)\.google\.com\/\S*$/i;

interface AdminVariantFormProps {
  missionId: number;
  variant: AdminVariant | null;
  saving: boolean;
  serverError: string;
  onCancel: () => void;
  onSubmit: (input: AdminVariantInput) => Promise<boolean>;
}

const pretty = (value: unknown, fallback: string) => value === null || value === undefined ? fallback : JSON.stringify(value, null, 2);

export const AdminVariantForm: React.FC<AdminVariantFormProps> = ({ missionId, variant, saving, serverError, onCancel, onSubmit }) => {
  const { language } = useLanguage();
  const tr = (th: string, en: string) => language === 'th' ? th : en;
  const id = useId();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [scenarioText, setScenarioText] = useState('');
  const [topologyText, setTopologyText] = useState('{}');
  const [checklistsText, setChecklistsText] = useState('[]');
  const [isActive, setIsActive] = useState(true);
  const [driveUrl, setDriveUrl] = useState('');
  // Write-only: never prefilled from the server and cleared after every submit attempt.
  const [flag, setFlag] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setName(variant?.name || '');
    setDescription(variant?.description || '');
    setScenarioText(variant?.scenarioText || '');
    setTopologyText(pretty(variant?.topology, '{}'));
    setChecklistsText(pretty(variant?.checklists, '[]'));
    setIsActive(variant ? variant.isActive : true);
    setDriveUrl(variant?.driveUrl || '');
    setFlag('');
    setErrors({});
  }, [variant, missionId]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length > 120) nextErrors.name = tr('ชื่อต้องมี 1-120 ตัวอักษร', 'Name must contain 1-120 characters.');
    let topology: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(topologyText.trim() || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) nextErrors.topology = tr('Topology ต้องเป็น JSON object เช่น {"nodes":[],"links":[]}', 'Topology must be a JSON object, e.g. {"nodes":[],"links":[]}.');
      else topology = parsed;
    } catch { nextErrors.topology = tr('JSON ของ Topology ไม่ถูกต้อง', 'Topology is not valid JSON.'); }
    let checklists: unknown[] = [];
    try {
      const parsed = JSON.parse(checklistsText.trim() || '[]');
      if (!Array.isArray(parsed)) nextErrors.checklists = tr('Checklists ต้องเป็น JSON array เช่น ["ตรวจ VLAN 10"]', 'Checklists must be a JSON array, e.g. ["Check VLAN 10"].');
      else checklists = parsed;
    } catch { nextErrors.checklists = tr('JSON ของ Checklists ไม่ถูกต้อง', 'Checklists is not valid JSON.'); }
    const trimmedFlag = flag.trim();
    if (!variant && !trimmedFlag) nextErrors.flag = tr('ต้องกำหนด flag เมื่อสร้าง variant ใหม่', 'A flag is required for a new variant.');
    else if (trimmedFlag && !FLAG_FORMAT.test(trimmedFlag)) nextErrors.flag = tr('flag ต้องอยู่ในรูปแบบ FLAG{...} ไม่มีช่องว่าง (1-120 ตัวอักษรในวงเล็บ)', 'The flag must look like FLAG{...} with no spaces (1-120 characters inside).');
    const trimmedDrive = driveUrl.trim();
    if (trimmedDrive && (trimmedDrive.length > 500 || !DRIVE_URL.test(trimmedDrive))) nextErrors.driveUrl = tr('ลิงก์ต้องขึ้นต้นด้วย https://drive.google.com/ หรือ https://docs.google.com/ (ไม่เกิน 500 ตัวอักษร)', 'The link must start with https://drive.google.com/ or https://docs.google.com/ (max 500 characters).');
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) { setFlag(''); return; }
    const input: AdminVariantInput = { name: trimmedName, description: description.trim(), scenarioText: scenarioText.trim(), topology, checklists, isActive };
    if (!variant) input.missionId = missionId;
    if (trimmedFlag) input.flag = trimmedFlag;
    // Omit = keep, '' = clear (api-contract 10A.3).
    if (variant ? trimmedDrive !== (variant.driveUrl || '') : trimmedDrive) input.driveUrl = trimmedDrive;
    setFlag('');
    await onSubmit(input);
  };

  const fieldClass = 'w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm outline-none focus:border-cyan-400';
  const errorText = (key: string) => errors[key] ? <p id={`${id}-${key}-error`} className="mt-1.5 text-xs text-red-300">{errors[key]}</p> : null;
  const described = (key: string, hint?: string) => [errors[key] ? `${id}-${key}-error` : '', hint || ''].filter(Boolean).join(' ') || undefined;

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="space-y-4 rounded-2xl border border-slate-700/60 bg-slate-900/65 p-4 sm:p-5" aria-labelledby={`${id}-title`}>
      <div className="flex items-start justify-between gap-3">
        <div><h3 id={`${id}-title`} className="font-black text-slate-200">{variant ? tr(`แก้ไข variant: ${variant.name}`, `Edit variant: ${variant.name}`) : tr('สร้าง variant ใหม่', 'New variant')}</h3><p className="mt-1 text-xs text-slate-500">{tr('ข้อมูลสถานการณ์จะแสดงแก่ผู้เรียนที่ได้รับ variant นี้ ส่วน flag เก็บเป็น hash เท่านั้น', 'Learners who receive this variant see its scenario; the flag is stored as a hash only.')}</p></div>
        <button type="button" onClick={onCancel} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-700 text-slate-400 hover:text-cyan-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400" aria-label={tr('ปิดฟอร์ม', 'Close form')}><X className="h-4 w-4" /></button>
      </div>
      {serverError && <div role="alert" className="rounded-xl border border-red-300/20 bg-red-400/10 px-3 py-2.5 text-sm text-red-300">{serverError}</div>}
      <div className="grid gap-4 md:grid-cols-2">
        <div><label htmlFor={`${id}-name`} className="mb-1.5 block text-xs font-bold text-slate-300">{tr('ชื่อ variant', 'Variant name')} <span aria-hidden="true" className="text-red-300">*</span></label><input id={`${id}-name`} value={name} maxLength={120} required aria-invalid={Boolean(errors.name)} aria-describedby={described('name')} onChange={(event) => setName(event.target.value)} placeholder={tr('เช่น A - VLAN 20 หาย', 'e.g. A - missing VLAN 20')} className={`${fieldClass} h-11`} />{errorText('name')}</div>
        <div><label htmlFor={`${id}-description`} className="mb-1.5 block text-xs font-bold text-slate-300">{tr('คำอธิบายสั้น', 'Short description')}</label><input id={`${id}-description`} value={description} maxLength={2000} onChange={(event) => setDescription(event.target.value)} placeholder={tr('จุดที่ต่างจาก variant อื่น', 'What differs from the other variants')} className={`${fieldClass} h-11`} /></div>
      </div>
      <div><label htmlFor={`${id}-scenario`} className="mb-1.5 block text-xs font-bold text-slate-300">{tr('ข้อความสถานการณ์ (ภาษาไทย)', 'Scenario text (Thai content)')}</label><textarea id={`${id}-scenario`} value={scenarioText} maxLength={10000} rows={4} onChange={(event) => setScenarioText(event.target.value)} aria-describedby={`${id}-scenario-hint`} className={`${fieldClass} py-2.5 leading-6`} /><p id={`${id}-scenario-hint`} className="mt-1 text-[11px] text-slate-500">{tr('ไม่เกิน 10,000 ตัวอักษร', 'Up to 10,000 characters')} · {scenarioText.length.toLocaleString()}</p></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div><label htmlFor={`${id}-topology`} className="mb-1.5 block text-xs font-bold text-slate-300">{tr('Topology (JSON object)', 'Topology (JSON object)')}</label><textarea id={`${id}-topology`} value={topologyText} rows={6} spellCheck={false} aria-invalid={Boolean(errors.topology)} aria-describedby={described('topology')} onChange={(event) => setTopologyText(event.target.value)} className={`${fieldClass} py-2.5 font-mono text-xs leading-5`} />{errorText('topology')}</div>
        <div><label htmlFor={`${id}-checklists`} className="mb-1.5 block text-xs font-bold text-slate-300">{tr('Checklists (JSON array)', 'Checklists (JSON array)')}</label><textarea id={`${id}-checklists`} value={checklistsText} rows={6} spellCheck={false} aria-invalid={Boolean(errors.checklists)} aria-describedby={described('checklists')} onChange={(event) => setChecklistsText(event.target.value)} className={`${fieldClass} py-2.5 font-mono text-xs leading-5`} />{errorText('checklists')}</div>
      </div>
      <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-start">
        <div><label htmlFor={`${id}-flag`} className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-300"><KeyRound className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />Flag {!variant && <span aria-hidden="true" className="text-red-300">*</span>}{variant?.hasFlag && <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">{tr('ตั้งไว้แล้ว', 'Set')}</span>}</label><input id={`${id}-flag`} type="text" value={flag} autoComplete="off" data-lpignore="true" data-1p-ignore="true" spellCheck={false} required={!variant} aria-invalid={Boolean(errors.flag)} aria-describedby={described('flag', `${id}-flag-hint`)} onChange={(event) => setFlag(event.target.value)} placeholder={variant ? tr('เว้นว่าง = ใช้ flag เดิม', 'Leave blank to keep the current flag') : 'FLAG{...}'} className={`${fieldClass} h-11 font-mono [-webkit-text-security:disc]`} /><p id={`${id}-flag-hint`} className="mt-1 text-[11px] text-slate-500">{tr('รูปแบบ FLAG{...} · ต้องไม่ซ้ำกับ variant อื่นและ flag เดิมของภารกิจ · ระบบเก็บเป็น hash และจะไม่แสดงกลับมาอีก', 'Format FLAG{...} · must differ from other variants and the mission legacy flag · stored as a hash and never shown again')}</p>{errorText('flag')}</div>
        <label className="flex h-11 items-center gap-2.5 rounded-xl border border-slate-700 px-3 text-sm text-slate-300 md:mt-6"><input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="h-4 w-4 accent-cyan-500" />{tr('เปิดใช้งาน (สุ่มให้ผู้เรียนได้)', 'Active (can be assigned)')}</label>
      </div>
      <div><label htmlFor={`${id}-drive`} className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-300"><Link2 className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />{tr('ลิงก์ Google Drive (.pka) · ไม่บังคับ', 'Google Drive link (.pka) · optional')}</label><input id={`${id}-drive`} type="url" value={driveUrl} maxLength={500} autoComplete="off" spellCheck={false} aria-invalid={Boolean(errors.driveUrl)} aria-describedby={described('driveUrl', `${id}-drive-hint`)} onChange={(event) => setDriveUrl(event.target.value)} placeholder="https://drive.google.com/file/d/..." className={`${fieldClass} h-11 font-mono`} /><p id={`${id}-drive-hint`} className="mt-1 text-[11px] text-slate-500">{tr('ผู้เรียนจะถูกพาไปดาวน์โหลดที่ลิงก์นี้ (ตั้งสิทธิ์แชร์เป็น "ทุกคนที่มีลิงก์") · เว้นว่างเพื่อลบลิงก์', 'Learners are redirected to this link (set sharing to "Anyone with the link") · leave blank to remove the link')}</p>{errorText('driveUrl')}</div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-800 pt-4">
        <button type="button" onClick={onCancel} className="h-10 rounded-xl border border-slate-700 px-4 text-sm font-bold text-slate-300 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400">{tr('ยกเลิก', 'Cancel')}</button>
        <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-cyan-400 px-5 text-sm font-black text-slate-950 hover:bg-cyan-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"><Save className="h-4 w-4" />{saving ? tr('กำลังบันทึก...', 'Saving...') : variant ? tr('บันทึกการแก้ไข', 'Save changes') : tr('สร้าง variant', 'Create variant')}</button>
      </div>
    </form>
  );
};
