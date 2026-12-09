import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Clock3, Lock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { curriculum } from '../content/learning/curriculum';
import { api } from '../services/api';

interface Props { onSelectModule: (slug: string) => void; searchQuery: string }
export const MissionsListPage: React.FC<Props> = ({ onSelectModule, searchQuery }) => {
 const {language}=useLanguage(); const tr=(th:string,en:string)=>language==='th'?th:en; const [rows,setRows]=useState<Array<{moduleId:string;status:string;progressPercent:number}>>([]);
 useEffect(()=>{void api.getLearningProgress().then(r=>setRows(r.progress)).catch(()=>setRows([]))},[]);
 const completed=rows.filter(x=>x.status==='completed').length; const total=Math.round(rows.reduce((n,x)=>n+x.progressPercent,0)/6);
 const filtered=curriculum.filter(m=>`${m.title.th} ${m.title.en} ${m.description.th} ${m.description.en}`.toLowerCase().includes(searchQuery.toLowerCase()));
 return <div className="dashboard-page-theme space-y-6">
  <header className="rounded-2xl border border-cyan-400/20 bg-[#0d1722] p-6"><span className="text-xs font-bold uppercase tracking-[.22em] text-cyan-400">Network CTF Learning</span><h1 className="mt-2 text-3xl font-black text-slate-50">{tr('การเรียนรู้','Learning')}</h1><p className="mt-2 max-w-3xl text-sm text-slate-400">{tr('เรียนแนวคิด ดูแผนภาพ ทดลองคำสั่ง ทำแบบทดสอบ และฝึก Practice Lab ก่อนเข้าสู่การแข่งขัน','Learn concepts, study diagrams, practice commands, take mini quizzes, and complete labs before competing.')}</p>
   <div className="mt-6 rounded-xl border border-slate-700 bg-black/20 p-4"><div className="flex justify-between text-sm"><b>{tr('ความคืบหน้าการเรียน','Learning Progress')}</b><span>{completed} / 6 {tr('บทเรียน','modules')} · {total}%</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 motion-safe:transition-all" style={{width:`${total}%`}}/></div></div>
  </header>
  <main className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{filtered.map((m,i)=>{const saved=rows.find(x=>x.moduleId===m.id);const state=saved?.status==='completed'?'completed':saved?.status==='in_progress'||i===completed?'current':'locked';return <article key={m.id} className={`flex min-h-64 flex-col rounded-2xl border bg-[#101b27] p-5 transition motion-safe:hover:-translate-y-1 ${state==='current'?'border-cyan-400/60 shadow-[0_10px_30px_rgba(34,211,238,.1)]':'border-slate-700'}`}>
   <div className="flex items-center justify-between"><span className="font-mono text-xs text-cyan-400">{tr('บทที่','MODULE')} {m.id}</span>{state==='completed'?<CheckCircle2 className="text-emerald-400"/>:state==='locked'?<Lock className="text-slate-500"/>:<BookOpen className="text-cyan-400"/>}</div><h2 className="mt-4 text-lg font-black text-slate-100">{m.title[language]}</h2><p className="mt-2 flex-1 text-sm leading-6 text-slate-400">{m.description[language]}</p><div className="mt-4 flex items-center justify-between text-xs text-slate-400"><span>{m.difficulty[language]}</span><span className="flex gap-1"><Clock3 size={15}/>{tr('ประมาณ','About')} {m.minutes} {tr('นาที','min')}</span></div><button onClick={()=>onSelectModule(m.slug)} className="mt-4 flex h-11 items-center justify-center gap-2 rounded-xl bg-cyan-400 font-bold text-slate-950 focus:outline-none focus:ring-2 focus:ring-white">{state==='completed'?tr('ทบทวนบทเรียน','Review Lesson'):state==='current'?tr('เรียนต่อ','Continue'):tr('ดูเนื้อหา','Preview Lesson')}<ArrowRight size={17}/></button>
  </article>})}</main>
 </div>;
};
