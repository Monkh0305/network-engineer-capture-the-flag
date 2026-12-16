import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import type { AdminFlagSubmissionResult, AdminFlagSubmissionsResponse, AdminReportOptions } from '../../types';
import { formatDateTime, translateVariantError } from './adminVariantMessages';

interface AdminFlagSubmissionsPanelProps { options: AdminReportOptions | null }

const resultStyles: Record<AdminFlagSubmissionResult, string> = {
  correct: 'border-emerald-300/25 bg-emerald-400/10 text-emerald-300',
  incorrect: 'border-slate-600 bg-slate-800 text-slate-300',
  other_variant: 'border-red-300/25 bg-red-400/10 text-red-300',
};

// Lists flag submission metadata only. The API never returns submitted flags or hashes.
export const AdminFlagSubmissionsPanel: React.FC<AdminFlagSubmissionsPanelProps> = ({ options }) => {
  const { language } = useLanguage();
  const tr = (th: string, en: string) => language === 'th' ? th : en;
  const [missionId, setMissionId] = useState('');
  const [userId, setUserId] = useState('');
  const [roomInput, setRoomInput] = useState('');
  const [roomId, setRoomId] = useState('');
  const [result, setResult] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [data, setData] = useState<AdminFlagSubmissionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => { setRoomId(/^\d+$/.test(roomInput.trim()) ? roomInput.trim() : ''); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [roomInput]);

  const load = async () => {
    setLoading(true); setError('');
    try { setData(await api.getAdminFlagSubmissions({ missionId, userId, roomId, result, page, pageSize })); }
    catch (cause) { setError(translateVariantError(cause, language, 'โหลดประวัติการส่ง flag ไม่สำเร็จ', 'Unable to load flag submissions')); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [missionId, userId, roomId, result, page, pageSize]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const resultLabel = (value: AdminFlagSubmissionResult) => value === 'correct' ? tr('ถูกต้อง', 'Correct') : value === 'incorrect' ? tr('ไม่ถูกต้อง', 'Incorrect') : tr('flag ของ variant อื่น', 'Other variant');
  const selectClass = 'h-11 w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 text-sm text-slate-300 outline-none focus:border-cyan-400';

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-700/60 bg-slate-900/65 p-4 sm:p-5" aria-label={tr('ตัวกรอง', 'Filters')}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1.4fr_1fr_140px_180px_130px_auto]">
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-400">{tr('ภารกิจ', 'Mission')}</span><select value={missionId} onChange={(event) => { setMissionId(event.target.value); setPage(1); }} className={selectClass}><option value="">{tr('ทุกภารกิจ', 'All missions')}</option>{options?.missions.map((mission) => <option key={mission.id} value={mission.id}>{mission.title}</option>)}</select></label>
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-400">{tr('ผู้ใช้', 'User')}</span><select value={userId} onChange={(event) => { setUserId(event.target.value); setPage(1); }} className={selectClass}><option value="">{tr('ทุกคน', 'All users')}</option>{options?.users.map((user) => <option key={user.id} value={user.id}>{user.username}</option>)}</select></label>
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-400">{tr('รหัสห้อง (ID)', 'Room ID')}</span><input value={roomInput} inputMode="numeric" onChange={(event) => setRoomInput(event.target.value)} placeholder={tr('ทุกห้อง', 'Any room')} className={`${selectClass} font-mono`} /></label>
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-400">{tr('ผลลัพธ์', 'Result')}</span><select value={result} onChange={(event) => { setResult(event.target.value); setPage(1); }} className={selectClass}><option value="">{tr('ทุกผลลัพธ์', 'All results')}</option><option value="correct">{resultLabel('correct')}</option><option value="incorrect">{resultLabel('incorrect')}</option><option value="other_variant">{resultLabel('other_variant')}</option></select></label>
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-400">{tr('ต่อหน้า', 'Per page')}</span><select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className={selectClass}>{[25, 50, 100, 200].map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
          <div className="flex items-end"><button type="button" onClick={() => void load()} className="grid h-11 w-11 place-items-center rounded-xl border border-slate-700 text-slate-400 hover:text-cyan-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400" aria-label={tr('โหลดข้อมูลใหม่', 'Reload')} title={tr('โหลดข้อมูลใหม่', 'Reload')}><RefreshCw className="h-4 w-4" /></button></div>
        </div>
        <p className="mt-3 text-[11px] text-slate-500">{tr('"flag ของ variant อื่น" = ผู้ใช้ส่ง flag ที่เป็นของ variant อื่นในภารกิจเดียวกัน (สัญญาณของการลอกคำตอบ) · ไม่แสดงค่า flag หรือ hash', '"Other variant" means the user submitted a flag that belongs to a different variant of the same mission (a copying signal) · flag values and hashes are never shown')}</p>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-700/60 bg-slate-900/65">
        {error && <div role="alert" className="border-b border-red-400/20 bg-red-400/10 p-4 text-sm text-red-300">{error}</div>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left">
            <caption className="sr-only">{tr('ประวัติการส่ง flag', 'Flag submission history')}</caption>
            <thead className="border-b border-slate-700/70 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-500"><tr><th scope="col" className="px-4 py-3.5">{tr('เวลา', 'Time')}</th><th scope="col" className="px-3 py-3.5">{tr('ผู้ใช้', 'User')}</th><th scope="col" className="px-3 py-3.5">{tr('ภารกิจ', 'Mission')}</th><th scope="col" className="px-3 py-3.5">{tr('ห้อง', 'Room')}</th><th scope="col" className="px-3 py-3.5">{tr('variant ที่ได้รับ', 'Assigned variant')}</th><th scope="col" className="px-3 py-3.5">{tr('ผลลัพธ์', 'Result')}</th><th scope="col" className="px-4 py-3.5">{tr('ตรงกับ variant', 'Matched variant')}</th></tr></thead>
            <tbody className="divide-y divide-slate-800">
              {loading && <tr><td colSpan={7} className="px-5 py-14 text-center text-sm text-slate-500">{tr('กำลังโหลดข้อมูล...', 'Loading...')}</td></tr>}
              {!loading && data?.submissions.length === 0 && <tr><td colSpan={7} className="px-5 py-14 text-center text-sm text-slate-500">{tr('ยังไม่มีการส่ง flag ที่ตรงกับตัวกรอง', 'No flag submissions match these filters')}</td></tr>}
              {!loading && data?.submissions.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">{formatDateTime(row.submittedAt, language)}</td>
                  <td className="max-w-[160px] truncate px-3 py-3 text-sm font-bold text-slate-200" title={row.username}>{row.username}</td>
                  <td className="max-w-[240px] truncate px-3 py-3 text-sm text-slate-300" title={row.missionTitle}>{row.missionTitle}</td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-400">{row.roomId ? `${row.roomCode || '—'} · #${row.roomId}` : tr('โหมดฝึก', 'Practice')}</td>
                  <td className="max-w-[180px] truncate px-3 py-3 text-xs text-slate-400" title={row.variantName || ''}>{row.variantName || '—'}</td>
                  <td className="px-3 py-3"><span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-bold ${resultStyles[row.result] || resultStyles.incorrect}`}>{resultLabel(row.result)}</span></td>
                  <td className="max-w-[180px] truncate px-4 py-3 text-xs text-slate-400" title={row.matchedVariantName || ''}>{row.matchedVariantName || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data && <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-700/60 px-5 py-4 sm:flex-row"><p className="text-xs text-slate-500" aria-live="polite">{tr(`ทั้งหมด ${data.total.toLocaleString()} รายการ · หน้า ${data.page} จาก ${totalPages}`, `${data.total.toLocaleString()} submissions · page ${data.page} of ${totalPages}`)}</p><div className="flex gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} aria-label={tr('หน้าก่อนหน้า', 'Previous page')} className="grid h-9 w-9 place-items-center rounded-xl border border-slate-700 text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button><button type="button" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} aria-label={tr('หน้าถัดไป', 'Next page')} className="grid h-9 w-9 place-items-center rounded-xl border border-slate-700 text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button></div></div>}
      </section>
    </div>
  );
};
