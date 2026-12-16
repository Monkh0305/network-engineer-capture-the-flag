import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileArchive, GitFork, HardDrive, KeyRound, Link2, Pencil, Plus, RefreshCw, ShieldAlert, Trash2, Users } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { AdminConfirmationModal } from '../../components/admin/AdminConfirmationModal';
import { AdminVariantForm } from '../../components/admin/AdminVariantForm';
import { AdminFlagSubmissionsPanel } from '../../components/admin/AdminFlagSubmissionsPanel';
import { AdminDisqualificationsPanel } from '../../components/admin/AdminDisqualificationsPanel';
import { formatBytes, formatDateTime, translateVariantError } from '../../components/admin/adminVariantMessages';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import type { AdminReportOptions, AdminVariant, AdminVariantInput } from '../../types';

type Tab = 'variants' | 'submissions' | 'disqualifications';
const tabs: Tab[] = ['variants', 'submissions', 'disqualifications'];
const MIN_ACTIVE = 2;
const RECOMMENDED_ACTIVE = 3;
const MAX_PKA_BYTES = 25 * 1024 * 1024;

type PendingDelete = { kind: 'variant' | 'pka'; variant: AdminVariant };

export const AdminVariantsPage: React.FC = () => {
  const { language } = useLanguage();
  const tr = (th: string, en: string) => language === 'th' ? th : en;
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab = tabs.includes(searchParams.get('tab') as Tab) ? searchParams.get('tab') as Tab : 'variants';
  const missionId = Number(searchParams.get('mission')) || 0;
  const [options, setOptions] = useState<AdminReportOptions | null>(null);
  const [variants, setVariants] = useState<AdminVariant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<AdminVariant | 'new' | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value); else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const load = async () => {
    setLoading(true);
    try {
      const [optionData, variantData] = await Promise.all([options ? Promise.resolve(options) : api.getAdminReportOptions(), api.getAdminVariants()]);
      setOptions(optionData);
      setVariants(variantData.variants);
    } catch (cause) { setError(translateVariantError(cause, language, 'โหลดข้อมูล variant ไม่สำเร็จ', 'Unable to load variants')); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const activeCounts = useMemo(() => {
    const counts = new Map<number, number>();
    variants.forEach((variant) => { if (variant.isActive) counts.set(variant.missionId, (counts.get(variant.missionId) || 0) + 1); });
    return counts;
  }, [variants]);
  const missionVariants = useMemo(() => variants.filter((variant) => variant.missionId === missionId), [variants, missionId]);
  const selectedMission = options?.missions.find((mission) => mission.id === missionId) || null;
  const activeCount = activeCounts.get(missionId) || 0;

  const selectMission = (value: string) => { setEditing(null); setFormError(''); setNotice(''); setError(''); setParam('mission', value); };

  const replaceVariant = (updated: AdminVariant) => setVariants((current) => current.map((item) => item.id === updated.id ? updated : item));

  const saveVariant = async (input: AdminVariantInput): Promise<boolean> => {
    setSaving(true); setFormError(''); setNotice('');
    try {
      if (editing && editing !== 'new') {
        const { variant } = await api.updateAdminVariant(editing.id, input);
        replaceVariant(variant);
        setNotice(tr(`บันทึก variant "${variant.name}" แล้ว`, `Variant "${variant.name}" saved`));
      } else {
        const { variant } = await api.createAdminVariant(input);
        setVariants((current) => [...current, variant]);
        setNotice(tr(`สร้าง variant "${variant.name}" แล้ว`, `Variant "${variant.name}" created`));
      }
      setEditing(null);
      return true;
    } catch (cause) {
      setFormError(translateVariantError(cause, language, 'บันทึก variant ไม่สำเร็จ', 'Unable to save the variant'));
      return false;
    } finally { setSaving(false); }
  };

  // PUT replaces every field, so the toggle resends the current values without a flag.
  const toggleActive = async (variant: AdminVariant) => {
    setBusyId(variant.id); setError(''); setNotice('');
    try {
      const { variant: updated } = await api.updateAdminVariant(variant.id, { name: variant.name, description: variant.description || '', scenarioText: variant.scenarioText || '', topology: variant.topology || {}, checklists: variant.checklists || [], isActive: !variant.isActive });
      replaceVariant(updated);
      setNotice(updated.isActive ? tr(`เปิดใช้งาน "${updated.name}" แล้ว`, `"${updated.name}" activated`) : tr(`ปิดใช้งาน "${updated.name}" แล้ว`, `"${updated.name}" deactivated`));
    } catch (cause) { setError(translateVariantError(cause, language, 'เปลี่ยนสถานะไม่สำเร็จ', 'Unable to change the status')); }
    finally { setBusyId(null); }
  };

  const uploadPka = async (variant: AdminVariant, file: File) => {
    const extension = `.${file.name.split('.').pop()?.toLowerCase() || ''}`;
    if (!['.pka', '.pkt'].includes(extension)) { setError(tr('รองรับเฉพาะไฟล์ .pka และ .pkt', 'Only .pka and .pkt files are allowed.')); return; }
    if (file.size > MAX_PKA_BYTES) { setError(tr('ไฟล์ใหญ่เกินไป (สูงสุด 25 MB)', 'The file is too large (maximum 25 MB).')); return; }
    setBusyId(variant.id); setError(''); setNotice('');
    try {
      const result = await api.uploadAdminVariantPka(variant.id, file);
      replaceVariant(result.variant);
      setNotice(result.replaced ? tr(`แทนที่ไฟล์ของ "${variant.name}" แล้ว`, `Lab file for "${variant.name}" replaced`) : tr(`อัปโหลดไฟล์ของ "${variant.name}" แล้ว`, `Lab file for "${variant.name}" uploaded`));
    } catch (cause) { setError(translateVariantError(cause, language, 'อัปโหลดไฟล์ไม่สำเร็จ', 'Upload failed')); }
    finally { setBusyId(null); }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const { kind, variant } = pendingDelete;
    setError(''); setNotice('');
    try {
      if (kind === 'variant') {
        await api.deleteAdminVariant(variant.id);
        setVariants((current) => current.filter((item) => item.id !== variant.id));
        if (editing !== 'new' && editing?.id === variant.id) setEditing(null);
        setNotice(tr(`ลบ variant "${variant.name}" แล้ว`, `Variant "${variant.name}" deleted`));
      } else {
        await api.deleteAdminVariantPka(variant.id);
        replaceVariant({ ...variant, pkaFilename: null, pkaFileSize: null, pkaUploadedAt: null });
        setNotice(tr(`นำไฟล์ของ "${variant.name}" ออกแล้ว`, `Lab file for "${variant.name}" removed`));
      }
    } catch (cause) {
      setError(translateVariantError(cause, language, 'ลบไม่สำเร็จ', 'Delete failed'));
      throw cause;
    }
  };

  const onTabKey = (event: React.KeyboardEvent, index: number) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    setParam('tab', tabs[next] === 'variants' ? '' : tabs[next]);
    tabRefs.current[next]?.focus();
  };
  const tabLabel = (value: Tab) => value === 'variants' ? tr('Variant', 'Variants') : value === 'submissions' ? tr('การส่ง flag', 'Flag submissions') : tr('การตัดสิทธิ์', 'Disqualifications');

  const requirement = (count: number) => count >= RECOMMENDED_ACTIVE
    ? { tone: 'border-emerald-300/25 bg-emerald-400/10 text-emerald-300', icon: CheckCircle2, text: tr(`active ${count} ตัว · พร้อมใช้ในห้องแข่งขัน`, `${count} active · ready for competitions`) }
    : count >= MIN_ACTIVE
      ? { tone: 'border-amber-300/25 bg-amber-400/10 text-amber-300', icon: AlertTriangle, text: tr(`active ${count} ตัว · ใช้ได้ แต่แนะนำอย่างน้อย ${RECOMMENDED_ACTIVE}`, `${count} active · allowed, ${RECOMMENDED_ACTIVE}+ recommended`) }
      : { tone: 'border-red-300/25 bg-red-400/10 text-red-300', icon: ShieldAlert, text: tr(`active ${count} ตัว · ต้องมีอย่างน้อย ${MIN_ACTIVE} จึงจะใช้ในห้องแข่งขันได้`, `${count} active · at least ${MIN_ACTIVE} needed for competitions`) };
  const status = requirement(activeCount);
  const StatusIcon = status.icon;
  const iconButton = 'grid h-9 w-9 place-items-center rounded-xl border focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:cursor-not-allowed disabled:opacity-30';

  return (
    <div className="space-y-5 pb-8">
      <section className="relative overflow-hidden rounded-3xl border border-cyan-300/15 bg-[var(--admin-hero)] p-6 shadow-2xl sm:p-8">
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div><p className="font-mono text-[10px] font-bold tracking-[.2em] text-cyan-300">MISSION VARIANTS · ANTI-CHEAT</p><h1 className="mt-2 text-2xl font-black text-white sm:text-3xl">{tr('จัดการ Variant ของภารกิจ', 'Mission Variants')}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">{tr('แต่ละภารกิจมีได้หลาย variant ที่มี flag ต่างกัน ผู้เรียนแต่ละคนได้รับ variant แบบสุ่ม จึงลอก flag ของเพื่อนไม่ได้ และในห้องแข่งขันการส่ง flag ของ variant อื่นจะถูกตัดสิทธิ์', 'Each mission can have several variants with different flags. Learners get a random variant, so copied flags fail; in competitions, submitting another variant\'s flag disqualifies the player.')}</p></div>
          <div className="hidden rounded-2xl border border-cyan-300/15 bg-cyan-400/[.06] p-4 text-cyan-300 sm:block"><GitFork className="h-7 w-7" aria-hidden="true" /></div>
        </div>
      </section>

      <div role="tablist" aria-label={tr('ส่วนของหน้า', 'Page sections')} className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-700/60 bg-slate-900/65 p-1">
        {tabs.map((value, index) => <button key={value} ref={(node) => { tabRefs.current[index] = node; }} type="button" role="tab" id={`variants-tab-${value}`} aria-selected={tab === value} aria-controls={`variants-panel-${value}`} tabIndex={tab === value ? 0 : -1} onKeyDown={(event) => onTabKey(event, index)} onClick={() => setParam('tab', value === 'variants' ? '' : value)} className={`h-10 shrink-0 rounded-xl px-4 text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400 ${tab === value ? 'bg-cyan-400/15 text-cyan-300' : 'text-slate-400 hover:text-slate-200'}`}>{tabLabel(value)}</button>)}
      </div>

      <div role="tabpanel" id={`variants-panel-${tab}`} aria-labelledby={`variants-tab-${tab}`}>
        {tab === 'submissions' && <AdminFlagSubmissionsPanel options={options} />}
        {tab === 'disqualifications' && <AdminDisqualificationsPanel />}
        {tab === 'variants' && <div className="space-y-4">
          <section className="grid gap-4 rounded-2xl border border-slate-700/60 bg-slate-900/65 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-300">{tr('เลือกภารกิจ', 'Choose a mission')}</span><select value={missionId || ''} onChange={(event) => selectMission(event.target.value)} className="h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm outline-none focus:border-cyan-400"><option value="">{loading && !options ? tr('กำลังโหลด...', 'Loading...') : tr('— เลือกภารกิจ —', '— Select a mission —')}</option>{options?.missions.map((mission) => { const count = activeCounts.get(mission.id) || 0; return <option key={mission.id} value={mission.id}>{mission.title} · {tr(`active ${count}`, `${count} active`)}{count < MIN_ACTIVE ? ' ⚠' : ''}</option>; })}</select></label>
            <div className="flex gap-2"><button type="button" onClick={() => void load()} className={`${iconButton} h-11 w-11 border-slate-700 text-slate-400 hover:text-cyan-300`} aria-label={tr('โหลดข้อมูลใหม่', 'Reload')} title={tr('โหลดข้อมูลใหม่', 'Reload')}><RefreshCw className="h-4 w-4" /></button><button type="button" disabled={!missionId} onClick={() => { setEditing('new'); setFormError(''); setNotice(''); }} className="inline-flex h-11 items-center gap-2 rounded-xl bg-cyan-400 px-4 text-sm font-black text-slate-950 hover:bg-cyan-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"><Plus className="h-4 w-4" />{tr('เพิ่ม variant', 'Add variant')}</button></div>
            {selectedMission && <div className="lg:col-span-2"><div className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold ${status.tone}`}><StatusIcon className="h-4 w-4 shrink-0" aria-hidden="true" /><span>{status.text}</span></div><p className="mt-2 text-[11px] text-slate-500">{tr(`ห้องแข่งขันต้องมี variant ที่ active อย่างน้อย ${MIN_ACTIVE} ตัวต่อภารกิจ (แนะนำ ${RECOMMENDED_ACTIVE} ตัวขึ้นไป เพื่อให้ผู้เล่นที่เคยได้ variant หนึ่งในโหมดฝึกยังได้ตัวที่ไม่เคยเห็น)`, `Competition rooms need at least ${MIN_ACTIVE} active variants per mission (${RECOMMENDED_ACTIVE}+ recommended so players who saw one in practice still get an unseen variant).`)}</p></div>}
          </section>

          {(error || notice) && <div role="status" aria-live="polite" className={`rounded-2xl border px-4 py-3 text-sm ${error ? 'border-red-300/20 bg-red-400/10 text-red-300' : 'border-emerald-300/20 bg-emerald-400/10 text-emerald-300'}`}>{error || notice}</div>}

          {editing && missionId > 0 && <AdminVariantForm missionId={missionId} variant={editing === 'new' ? null : editing} saving={saving} serverError={formError} onCancel={() => { setEditing(null); setFormError(''); }} onSubmit={saveVariant} />}

          {!missionId && !loading && <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-500">{tr('เลือกภารกิจเพื่อดูและจัดการ variant', 'Choose a mission to view and manage its variants')}</div>}

          {missionId > 0 && <section className="space-y-3" aria-label={tr('รายการ variant', 'Variant list')}>
            {loading && <p className="py-10 text-center text-sm text-slate-500">{tr('กำลังโหลด...', 'Loading...')}</p>}
            {!loading && missionVariants.length === 0 && <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-500">{tr('ภารกิจนี้ยังไม่มี variant · ผู้เรียนจะใช้ flag เดิมของภารกิจในโหมดฝึก และใช้ภารกิจนี้ในห้องแข่งขันไม่ได้', 'No variants yet · practice mode uses the mission legacy flag and the mission cannot be used in competitions.')}</div>}
            {!loading && missionVariants.map((variant) => {
              const busy = busyId === variant.id;
              return <article key={variant.id} className={`rounded-2xl border p-4 sm:p-5 ${variant.isActive ? 'border-slate-700/60 bg-slate-900/65' : 'admin-muted-card border-slate-700 bg-slate-900/40'}`}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><h2 className="truncate text-base font-black text-slate-200">{variant.name}</h2><span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${variant.isActive ? 'bg-emerald-400/10 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>{variant.isActive ? tr('เปิดใช้งาน', 'Active') : tr('ปิดใช้งาน', 'Inactive')}</span><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${variant.hasFlag ? 'bg-cyan-400/10 text-cyan-300' : 'bg-red-400/10 text-red-300'}`}><KeyRound className="h-3 w-3" aria-hidden="true" />{variant.hasFlag ? tr('ตั้ง flag แล้ว', 'Flag set') : tr('ยังไม่มี flag', 'No flag')}</span><span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-slate-300"><Users className="h-3 w-3" aria-hidden="true" />{tr(`ได้รับแล้ว ${variant.assignmentCount} คน`, `${variant.assignmentCount} assigned`)}</span></div>
                    {variant.description && <p className="mt-1.5 text-sm text-slate-400">{variant.description}</p>}
                    <div className="mt-3 flex min-w-0 items-center gap-2 text-xs text-slate-400"><FileArchive className={`h-4 w-4 shrink-0 ${variant.pkaFilename ? 'text-cyan-300' : 'text-slate-600'}`} aria-hidden="true" />{variant.pkaFilename ? <span className="min-w-0 truncate"><span className="font-mono text-slate-300">{variant.pkaFilename}</span> · {formatBytes(variant.pkaFileSize, language)} · {formatDateTime(variant.pkaUploadedAt, language)}</span> : <span>{tr('ยังไม่มีไฟล์ .pka (ผู้เรียนจะได้ไฟล์ของภารกิจแทน)', 'No .pka yet (learners get the mission file instead)')}</span>}</div>
                    <div className="mt-2 flex min-w-0 items-center gap-2 text-xs text-slate-400"><Link2 className={`h-4 w-4 shrink-0 ${variant.driveUrl ? 'text-cyan-300' : 'text-slate-600'}`} aria-hidden="true" />{variant.driveUrl ? <span className="rounded-full bg-cyan-400/10 px-2 py-0.5 text-[10px] font-bold text-cyan-300">{tr('มีลิงก์ Google Drive', 'Google Drive link set')}</span> : <span>{tr('ไม่มีลิงก์ Google Drive', 'No Google Drive link')}</span>}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-slate-700 px-3 text-xs font-bold text-slate-300"><input type="checkbox" checked={variant.isActive} disabled={busy} onChange={() => void toggleActive(variant)} className="h-4 w-4 accent-cyan-500" />{tr('เปิดใช้งาน', 'Active')}</label>
                    <button type="button" onClick={() => { setEditing(variant); setFormError(''); setNotice(''); }} className={`${iconButton} border-slate-700 text-slate-300 hover:text-cyan-300`} aria-label={tr(`แก้ไข ${variant.name}`, `Edit ${variant.name}`)} title={tr('แก้ไข', 'Edit')}><Pencil className="h-4 w-4" /></button>
                    <label className={`${iconButton} cursor-pointer border-violet-300/20 text-violet-300 hover:bg-violet-400/10 focus-within:outline focus-within:outline-2 focus-within:outline-cyan-400 ${busy ? 'pointer-events-none opacity-30' : ''}`} title={variant.pkaFilename ? tr('แทนที่ไฟล์ .pka', 'Replace .pka') : tr('อัปโหลดไฟล์ .pka', 'Upload .pka')}><HardDrive className="h-4 w-4" aria-hidden="true" /><span className="sr-only">{variant.pkaFilename ? tr(`แทนที่ไฟล์ .pka ของ ${variant.name}`, `Replace .pka for ${variant.name}`) : tr(`อัปโหลดไฟล์ .pka ของ ${variant.name}`, `Upload .pka for ${variant.name}`)}</span><input type="file" accept=".pka,.pkt" className="sr-only" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadPka(variant, file); event.currentTarget.value = ''; }} /></label>
                    {variant.pkaFilename && <button type="button" onClick={() => { window.location.href = api.getAdminVariantPkaUrl(variant.id); }} className={`${iconButton} border-cyan-300/20 text-cyan-300 hover:bg-cyan-400/10`} aria-label={tr(`ดาวน์โหลดไฟล์ .pka ของ ${variant.name}`, `Download .pka for ${variant.name}`)} title={tr('ดาวน์โหลด', 'Download')}><Download className="h-4 w-4" /></button>}
                    {variant.pkaFilename && <button type="button" disabled={busy} onClick={() => setPendingDelete({ kind: 'pka', variant })} className={`${iconButton} border-amber-300/20 text-amber-300 hover:bg-amber-400/10`} aria-label={tr(`นำไฟล์ .pka ของ ${variant.name} ออก`, `Remove .pka for ${variant.name}`)} title={tr('นำไฟล์ออก', 'Remove file')}><FileArchive className="h-4 w-4" /></button>}
                    <button type="button" disabled={busy || variant.assignmentCount > 0} onClick={() => setPendingDelete({ kind: 'variant', variant })} className={`${iconButton} border-red-300/20 text-red-300 hover:bg-red-400/10`} aria-label={tr(`ลบ ${variant.name}`, `Delete ${variant.name}`)} title={variant.assignmentCount > 0 ? tr('มีผู้เรียนได้รับแล้ว ลบไม่ได้ ให้ปิดใช้งานแทน', 'Already assigned to learners; deactivate instead') : tr('ลบ', 'Delete')}><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </article>;
            })}
            <div className="flex items-start gap-2 rounded-2xl border border-amber-300/15 bg-amber-400/[.05] p-4 text-xs leading-5 text-slate-400"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" /><span>{tr('ไฟล์ .pka ของแต่ละ variant ต้องสร้างและทดสอบโดยคนจริงใน Cisco Packet Tracer (activity ต้องให้ flag ตรงกับที่ตั้งไว้ที่นี่) ระบบไม่สร้างหรือตรวจเนื้อหาไฟล์ให้ · ขนาดสูงสุด 25 MB · variant ที่มีผู้ได้รับแล้วลบไม่ได้ ให้ปิดใช้งานแทน', 'Each variant .pka must be built and tested by a person in Cisco Packet Tracer (the activity must yield the flag set here); the system does not generate or check file contents · max 25 MB · variants already assigned to learners cannot be deleted, deactivate them instead.')}</span></div>
          </section>}
        </div>}
      </div>

      <AdminConfirmationModal open={Boolean(pendingDelete)} title={pendingDelete?.kind === 'pka' ? tr('นำไฟล์ .pka ออก?', 'Remove the .pka file?') : tr('ลบ variant?', 'Delete variant?')} description={pendingDelete?.kind === 'pka' ? tr(`ไฟล์ ${pendingDelete.variant.pkaFilename || ''} ของ "${pendingDelete.variant.name}" จะถูกลบจากเซิร์ฟเวอร์ ผู้เรียนจะได้ไฟล์ของภารกิจแทน`, `${pendingDelete.variant.pkaFilename || ''} for "${pendingDelete.variant.name}" will be deleted from the server; learners will get the mission file instead.`) : tr(`"${pendingDelete?.variant.name || ''}" และไฟล์ .pka ของมันจะถูกลบถาวร`, `"${pendingDelete?.variant.name || ''}" and its .pka file will be permanently deleted.`)} confirmLabel={pendingDelete?.kind === 'pka' ? tr('นำไฟล์ออก', 'Remove file') : tr('ลบ variant', 'Delete variant')} cancelLabel={tr('ยกเลิก', 'Cancel')} workingLabel={tr('กำลังดำเนินการ...', 'Working...')} closeLabel={tr('ปิด', 'Close')} destructive onClose={() => setPendingDelete(null)} onConfirm={confirmDelete} />
    </div>
  );
};
