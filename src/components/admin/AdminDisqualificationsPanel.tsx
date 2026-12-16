import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, RotateCcw, ShieldX } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import type { AdminDisqualification } from '../../types';
import { AdminConfirmationModal } from './AdminConfirmationModal';
import { formatDateTime, translateVariantError } from './adminVariantMessages';

// There is no admin room-list API, so the room picker is built from the rooms that
// have disqualifications (GET without roomId returns up to 500 rows), plus a manual id.
export const AdminDisqualificationsPanel: React.FC = () => {
  const { language } = useLanguage();
  const tr = (th: string, en: string) => language === 'th' ? th : en;
  const [all, setAll] = useState<AdminDisqualification[]>([]);
  const [rows, setRows] = useState<AdminDisqualification[]>([]);
  const [roomId, setRoomId] = useState('');
  const [manualRoom, setManualRoom] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [target, setTarget] = useState<AdminDisqualification | null>(null);

  const load = async (room = roomId) => {
    setLoading(true); setError('');
    try {
      const everything = await api.getAdminDisqualifications();
      setAll(everything.disqualifications);
      setRows(room ? (await api.getAdminDisqualifications(Number(room))).disqualifications : everything.disqualifications);
    } catch (cause) { setError(translateVariantError(cause, language, 'โหลดรายการตัดสิทธิ์ไม่สำเร็จ', 'Unable to load disqualifications')); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(roomId); }, [roomId]);

  const rooms = useMemo(() => {
    const map = new Map<number, { code: string; count: number }>();
    all.forEach((row) => { const entry = map.get(row.roomId); map.set(row.roomId, { code: row.roomCode, count: (entry?.count || 0) + 1 }); });
    return [...map.entries()].sort((a, b) => b[0] - a[0]);
  }, [all]);

  const reasonLabel = (reason: string) => reason === 'other_variant_flag' ? tr('ส่ง flag ของ variant ที่ไม่ได้รับ', 'Submitted a flag from a variant they never received') : reason;

  const revoke = async () => {
    if (!target) return;
    setError(''); setNotice('');
    try {
      const result = await api.revokeAdminDisqualification(target.id);
      const status = result.memberStatus === 'finished' ? tr('สถานะสมาชิก: ทำครบแล้ว (finished)', 'Member status: finished') : tr('สถานะสมาชิก: กลับมาแข่งต่อได้ (active)', 'Member status: active');
      setNotice(`${tr(`ยกเลิกการตัดสิทธิ์ ${target.username} แล้ว`, `Disqualification of ${target.username} revoked`)} · ${status}${result.roomReopened ? ` · ${tr('ห้องถูกเปิดกลับแล้ว', 'The room has been reopened')}` : ''}`);
      await load();
    } catch (cause) {
      setError(translateVariantError(cause, language, 'ยกเลิกการตัดสิทธิ์ไม่สำเร็จ', 'Unable to revoke the disqualification'));
      throw cause;
    }
  };

  const fieldClass = 'h-11 w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 text-sm text-slate-300 outline-none focus:border-cyan-400';

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-700/60 bg-slate-900/65 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end">
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-400">{tr('ห้องแข่งขัน', 'Competition room')}</span><select value={roomId} onChange={(event) => { setRoomId(event.target.value); setManualRoom(''); }} className={fieldClass}><option value="">{tr('ทุกห้อง', 'All rooms')}</option>{rooms.map(([id, room]) => <option key={id} value={id}>{room.code} · #{id} ({room.count})</option>)}</select></label>
          <form onSubmit={(event) => { event.preventDefault(); if (/^\d+$/.test(manualRoom.trim())) setRoomId(manualRoom.trim()); }} className="block"><label htmlFor="dq-room-id" className="mb-1.5 block text-xs font-bold text-slate-400">{tr('หรือระบุ Room ID', 'Or enter a room ID')}</label><input id="dq-room-id" value={manualRoom} inputMode="numeric" onChange={(event) => setManualRoom(event.target.value)} placeholder={tr('กด Enter เพื่อค้นหา', 'Press Enter to search')} className={`${fieldClass} font-mono`} /></form>
          <button type="button" onClick={() => void load()} className="grid h-11 w-11 place-items-center rounded-xl border border-slate-700 text-slate-400 hover:text-cyan-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400" aria-label={tr('โหลดข้อมูลใหม่', 'Reload')} title={tr('โหลดข้อมูลใหม่', 'Reload')}><RefreshCw className="h-4 w-4" /></button>
        </div>
        <p className="mt-3 text-[11px] text-slate-500">{tr('การยกเลิกจะคืนสิทธิ์ให้สมาชิกกลับมาแข่งต่อ ถ้าห้องจบเพราะทุกคนเสร็จแล้วและยังไม่หมดเวลา ระบบจะเปิดห้องกลับให้อัตโนมัติ', 'Revoking lets the member compete again. If the room ended only because everyone finished and time remains, it is reopened automatically.')}</p>
      </section>

      {(error || notice) && <div role="status" aria-live="polite" className={`rounded-2xl border px-4 py-3 text-sm ${error ? 'border-red-300/20 bg-red-400/10 text-red-300' : 'border-emerald-300/20 bg-emerald-400/10 text-emerald-300'}`}>{error || notice}</div>}

      <ul className="space-y-3 md:hidden" aria-label={tr('สมาชิกที่ถูกตัดสิทธิ์', 'Disqualified members')}>
        {loading && <li className="rounded-2xl border border-slate-700/60 bg-slate-900/65 p-6 text-center text-sm text-slate-500">{tr('กำลังโหลดข้อมูล...', 'Loading...')}</li>}
        {!loading && rows.length === 0 && <li className="rounded-2xl border border-slate-700/60 bg-slate-900/65 p-6 text-center text-sm text-slate-500">{tr('ไม่มีสมาชิกที่ถูกตัดสิทธิ์', 'No disqualified members')}</li>}
        {!loading && rows.map((row) => <li key={row.id} className="rounded-2xl border border-slate-700/60 bg-slate-900/65 p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-bold text-slate-200">{row.username}</p><p className="mt-0.5 font-mono text-xs text-slate-400">{row.roomCode} · #{row.roomId}</p></div><span className="shrink-0 text-[11px] text-slate-500">{formatDateTime(row.createdAt, language)}</span></div><p className="mt-2 truncate text-sm text-slate-300">{row.missionTitle || '—'}</p><span className="mt-2 inline-flex rounded-full border border-red-300/25 bg-red-400/10 px-2.5 py-1 text-[10px] font-bold text-red-300">{reasonLabel(row.reason)}</span><button type="button" onClick={() => setTarget(row)} className="mt-3 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300/25 text-sm font-bold text-amber-300 hover:bg-amber-400/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"><RotateCcw className="h-4 w-4" aria-hidden="true" />{tr('ยกเลิกการตัดสิทธิ์', 'Revoke')}</button></li>)}
      </ul>

      <section className="hidden overflow-hidden rounded-2xl border border-slate-700/60 bg-slate-900/65 md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <caption className="sr-only">{tr('สมาชิกที่ถูกตัดสิทธิ์', 'Disqualified members')}</caption>
            <thead className="border-b border-slate-700/70 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-500"><tr><th scope="col" className="px-4 py-3.5">{tr('เวลา', 'Time')}</th><th scope="col" className="px-3 py-3.5">{tr('ห้อง', 'Room')}</th><th scope="col" className="px-3 py-3.5">{tr('ผู้ใช้', 'User')}</th><th scope="col" className="px-3 py-3.5">{tr('ภารกิจ', 'Mission')}</th><th scope="col" className="px-3 py-3.5">{tr('เหตุผล', 'Reason')}</th><th scope="col" className="px-4 py-3.5 text-right">{tr('จัดการ', 'Actions')}</th></tr></thead>
            <tbody className="divide-y divide-slate-800">
              {loading && <tr><td colSpan={6} className="px-5 py-14 text-center text-sm text-slate-500">{tr('กำลังโหลดข้อมูล...', 'Loading...')}</td></tr>}
              {!loading && rows.length === 0 && <tr><td colSpan={6} className="px-5 py-14 text-center text-sm text-slate-500"><ShieldX className="mx-auto mb-2 h-6 w-6 text-slate-600" aria-hidden="true" />{tr('ไม่มีสมาชิกที่ถูกตัดสิทธิ์', 'No disqualified members')}</td></tr>}
              {!loading && rows.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">{formatDateTime(row.createdAt, language)}</td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-300">{row.roomCode} · #{row.roomId}</td>
                  <td className="max-w-[160px] truncate px-3 py-3 text-sm font-bold text-slate-200" title={row.username}>{row.username}</td>
                  <td className="max-w-[220px] truncate px-3 py-3 text-sm text-slate-300" title={row.missionTitle || ''}>{row.missionTitle || '—'}</td>
                  <td className="px-3 py-3"><span className="inline-flex rounded-full border border-red-300/25 bg-red-400/10 px-2.5 py-1 text-[10px] font-bold text-red-300">{reasonLabel(row.reason)}</span></td>
                  <td className="px-4 py-3 text-right"><button type="button" onClick={() => setTarget(row)} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/25 px-3 text-xs font-bold text-amber-300 hover:bg-amber-400/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />{tr('ยกเลิกการตัดสิทธิ์', 'Revoke')}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <AdminConfirmationModal open={Boolean(target)} title={tr('ยกเลิกการตัดสิทธิ์?', 'Revoke disqualification?')} description={tr(`${target?.username || ''} จะกลับมาแข่งในห้อง ${target?.roomCode || ''} ได้อีกครั้ง และรายการตัดสิทธิ์นี้จะถูกลบ`, `${target?.username || ''} will be able to compete in room ${target?.roomCode || ''} again, and this disqualification record will be removed.`)} confirmLabel={tr('ยกเลิกการตัดสิทธิ์', 'Revoke')} cancelLabel={tr('ยกเลิก', 'Cancel')} workingLabel={tr('กำลังดำเนินการ...', 'Working...')} closeLabel={tr('ปิด', 'Close')} onClose={() => setTarget(null)} onConfirm={revoke} />
    </div>
  );
};
