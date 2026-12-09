import React, { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import type { LearningLabFile } from '../../types';
import { api, apiUrl } from '../../services/api';
import { exercisePackUrl } from '../../content/learning/packetTracerExercises';

export const AdminLearningLabFile:React.FC<{moduleId:string;lab?:LearningLabFile;onUploaded:(lab:LearningLabFile)=>void}>=({moduleId,lab,onUploaded})=>{
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const upload=async(file?:File)=>{if(!file)return;setError('');if(!/\.(pkt|pka)$/i.test(file.name)||!file.size||file.size>25*1024*1024){setError('เลือกไฟล์ .pkt/.pka ที่ไม่ว่าง ขนาดไม่เกิน 25 MB');return;}setBusy(true);try{const response=await api.uploadLearningLab(moduleId,file);onUploaded(response.lab);}catch(cause){setError(cause instanceof Error?cause.message:String(cause));}finally{setBusy(false);}};
 return <div className="mt-4 rounded-xl border border-slate-300/40 p-4">
  <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><b className="text-sm">แบบฝึกหัด Packet Tracer · บท {moduleId}</b><p className="mt-1 break-all text-xs text-slate-500">{lab?`${lab.filename} · ${(lab.size/1024/1024).toFixed(2)} MB`:'ยังไม่มีไฟล์ .pkt/.pka แนบ · ชุดโจทย์ ZIP พร้อมดาวน์โหลด'}</p></div><div className="flex flex-wrap gap-2"><a href={exercisePackUrl(moduleId)} download className="flex items-center gap-1 rounded-lg border border-cyan-500/30 px-3 py-2 text-xs text-cyan-600"><Download size={14}/>ชุดโจทย์ ZIP</a>{lab&&<a href={apiUrl(lab.downloadUrl)} download={lab.filename} className="flex items-center gap-1 rounded-lg border border-emerald-500/30 px-3 py-2 text-xs text-emerald-600"><Download size={14}/>ไฟล์ที่แนบ</a>}<label className={`flex cursor-pointer items-center gap-1 rounded-lg bg-cyan-600 px-3 py-2 text-xs font-bold text-white ${busy?'opacity-60':''}`}><Upload size={14}/>{busy?'กำลังอัปโหลด…':lab?'เปลี่ยนไฟล์ .pkt/.pka':'แนบไฟล์ .pkt/.pka'}<input type="file" accept=".pkt,.pka" className="sr-only" disabled={busy} aria-label={`แนบ Packet Tracer บท ${moduleId}`} onChange={event=>{const file=event.target.files?.[0];event.target.value='';void upload(file);}}/></label></div></div>
  <p className="mt-2 text-xs text-slate-500">ตรวจว่าไฟล์เปิดได้ใน Packet Tracer ก่อนแนบ เมื่ออัปโหลดสำเร็จ ผู้เล่นดาวน์โหลดได้จาก Practice Lab ของบทนี้</p>{error&&<p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
 </div>;
};
