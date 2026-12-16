import React, { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, CheckCircle2, Clipboard, Download, ExternalLink, FlaskConical } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { curriculum, materialUrl } from '../content/learning/curriculum';
import { learningModules } from '../content/learning/modules';
import { LearningDiagram } from '../components/learning/LearningDiagram';
import { api } from '../services/api';
import { lessonDetails } from '../content/learning/lessonDetails';
import { LessonSection } from '../components/learning/LessonSection';
import { Module02LongPage } from '../components/learning/Module02LongPage';
import { Module01LongPage } from '../components/learning/Module01LongPage';
import { Module03LongPage } from '../components/learning/Module03LongPage';
import { Module04LongPage } from '../components/learning/Module04LongPage';
import { ModuleAssessmentGate } from '../components/learning/ModuleAssessmentGate';
import { ExpandedLearningPage } from '../components/learning/ExpandedLearningPage';
import { courseSections } from '../content/learning/expandedCourse';
import { conceptFlows } from '../content/learning/conceptFlows';

export const LearningModulePage:React.FC=()=>{
 const {slug}=useParams(); const navigate=useNavigate(); const {language}=useLanguage(); const meta=curriculum.find(x=>x.slug===slug); const content=learningModules.find(x=>x.id===meta?.id); const [answers,setAnswers]=useState<Record<number,number>>({}); const tr=(th:string,en:string)=>language==='th'?th:en;
 if(!meta||!content)return <Navigate to="/missions" replace/>;
 const gate=(lesson:React.ReactNode)=><ModuleAssessmentGate key={meta.id} moduleId={meta.id} title={meta.title}>{lesson}</ModuleAssessmentGate>;
 if(meta.id==='01')return gate(<Module01LongPage meta={meta} content={content}/>);
 if(meta.id==='02')return gate(<Module02LongPage meta={meta} content={content}/>);
 if(meta.id==='03')return gate(<Module03LongPage meta={meta} content={content}/>);
 if(meta.id==='04')return gate(<Module04LongPage meta={meta} content={content}/>);
 // Modules 05-17 use the expanded-course page (05-06 have no LessonSection profile either).
 if(Number(meta.id)>=5&&courseSections[meta.id]&&conceptFlows[meta.id])return gate(<ExpandedLearningPage meta={meta} content={content}/>);
 const complete=async()=>{await api.updateLearningProgress(meta.id,100);const posttest=document.getElementById('module-posttest');if(posttest)posttest.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});else navigate('/missions')};
 const details=lessonDetails[meta.id] || [];
 return gate(<div className="dashboard-page-theme mx-auto max-w-[1500px] space-y-5"><button onClick={()=>navigate('/missions')} className="flex items-center gap-2 text-sm text-cyan-300"><ArrowLeft size={17}/>{tr('กลับหน้าการเรียนรู้','Back to Learning')}</button>
  <header className="rounded-2xl border border-cyan-400/20 bg-[#0d1722] p-6"><span className="font-mono text-sm text-cyan-400">{tr('บทที่','MODULE')} {meta.id}</span><h1 className="mt-2 text-3xl font-black text-slate-50">{meta.title[language]}</h1><p className="mt-3 max-w-4xl text-slate-400">{meta.description[language]}</p></header>
  <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)_260px]"><nav aria-label={tr('หัวข้อบทเรียน','Lesson sections')} className="h-fit rounded-xl border border-slate-700 bg-[#101b27] p-4 lg:sticky lg:top-28"><b>{tr('หัวข้อบทเรียน','Sections')}</b><ol className="mt-3 space-y-1">{meta.sections.map((s,i)=><li key={i}><a href={`#section-${i}`} className="block rounded-lg px-2 py-1.5 text-xs text-slate-400 hover:bg-cyan-400/10 hover:text-cyan-300">{String(i+1).padStart(2,'0')} {s[language]}</a></li>)}</ol></nav>
   <main className="min-w-0 space-y-5">{meta.id!=='04'&&<section className="rounded-xl border border-slate-700 bg-[#101b27] p-5"><LearningDiagram type={content.diagram} language={language}/></section>}
    {meta.id!=='03'&&meta.id!=='04'&&<section className="rounded-xl border border-slate-700 bg-[#101b27] p-5"><p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-400">{tr('เนื้อหาเชิงลึกจากเอกสารประกอบ','In-depth material')}</p><div className="mt-4 space-y-5">{details.map((item,i)=><article key={i} className="border-l-2 border-cyan-400/40 pl-4"><h2 className="font-bold text-slate-100">{item.heading[language]}</h2><p className="mt-2 leading-7 text-slate-400">{item.body[language]}</p>{item.example&&<pre className="mt-3 overflow-x-auto rounded-lg bg-[#071019] p-4 text-sm text-emerald-300"><code>{item.example}</code></pre>}</article>)}</div></section>}
    {meta.sections.map((_,i)=><LessonSection key={i} module={meta} index={i} language={language}/>)}
    {meta.commands.length>0&&<section className="rounded-xl border border-slate-700 bg-[#101b27] p-5"><h2 className="font-bold">{tr('คำสั่งที่ใช้บ่อย','Useful Commands')}</h2><div className="mt-3 overflow-hidden rounded-xl border border-slate-700 bg-[#071019]"><div className="flex justify-between border-b border-slate-700 px-4 py-2 text-xs text-slate-400">Cisco IOS / CLI<button onClick={()=>void navigator.clipboard.writeText(meta.commands.join('\n'))} className="flex gap-1 text-cyan-300"><Clipboard size={14}/>{tr('คัดลอก','Copy')}</button></div><pre className="overflow-x-auto p-4 text-sm text-emerald-300"><code>{meta.commands.join('\n')}</code></pre></div></section>}
    <section className="rounded-xl border border-slate-700 bg-[#101b27] p-5"><h2 className="font-bold">Mini Quiz</h2>{content.quiz.map((q,qi)=><div key={qi} className="mt-4 rounded-xl bg-black/20 p-4"><p>{qi+1}. {q.question[language]}</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{q.choices.map((c,ci)=><button key={ci} onClick={()=>setAnswers(a=>({...a,[qi]:ci}))} className={`rounded-lg border p-3 text-left text-sm ${answers[qi]===ci?(ci===q.answer?'border-emerald-400 text-emerald-300':'border-rose-400 text-rose-300'):'border-slate-700 text-slate-300'}`}>{c[language]}</button>)}</div>{answers[qi]!==undefined&&<p className="mt-2 text-xs text-slate-400">{q.explanation[language]}</p>}</div>)}</section>
    <section className="rounded-xl border border-violet-400/30 bg-violet-400/[.06] p-5"><h2 className="flex gap-2 text-lg font-bold"><FlaskConical className="text-violet-300"/>{tr('Practice Lab','Practice Lab')}</h2><h3 className="mt-3 font-bold text-slate-100">{meta.lab.title[language]}</h3><ul className="mt-2 space-y-1 text-sm text-slate-400">{meta.lab.objectives.map((x,i)=><li key={i}>• {x[language]}</li>)}</ul><p className="mt-3 text-xs text-slate-400">{tr('เวลาโดยประมาณ','Estimated time')}: {meta.lab.minutes} {tr('นาที','minutes')}</p><button disabled className="mt-4 flex items-center gap-2 rounded-xl border border-slate-600 px-4 py-3 text-sm text-slate-500"><Download size={17}/>{tr('ยังไม่มีไฟล์ .PKA สำหรับโมดูลนี้','No .PKA file is available for this module')}</button></section>
    <aside className="rounded-xl border border-cyan-400/20 bg-cyan-400/[.05] p-4 text-sm text-cyan-100">{tr('ความรู้จากบทนี้สามารถนำไปประยุกต์ใช้ในการวิเคราะห์สถานการณ์ในการแข่งขัน Network CTF','Knowledge from this module can be applied to troubleshooting scenarios in Network CTF competitions.')}</aside>
    <button onClick={()=>void complete()} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 font-black text-slate-950"><CheckCircle2/>{tr('ทำเครื่องหมายว่าเรียนจบ','Mark module complete')}</button>
   </main>
   <aside className="h-fit space-y-4 lg:sticky lg:top-28"><section className="rounded-xl border border-slate-700 bg-[#101b27] p-4"><b>{tr('เอกสารหลัก','Primary materials')}</b><ul className="mt-3 space-y-3">{meta.materials.map((name,i)=><li key={name}><a href={materialUrl(name)} target="_blank" rel="noopener noreferrer" className="flex gap-2 text-xs text-cyan-300 hover:underline"><ExternalLink size={14}/><span>[{i+1}] {name}<small className="block text-slate-500">{tr('เอกสารประกอบรายวิชาที่ผู้ใช้จัดเตรียม','Provided course material')}</small></span></a></li>)}</ul></section><section className="rounded-xl border border-slate-700 bg-[#101b27] p-4"><BookOpen className="text-cyan-400"/><p className="mt-2 text-xs text-slate-400">{tr('เนื้อหาถูกเรียบเรียงใหม่จากเอกสารหลัก ไม่ได้คัดลอกข้อความทั้งย่อหน้า','Content is independently summarized from the primary materials; full paragraphs are not reproduced.')}</p></section></aside>
  </div></div>);
};
