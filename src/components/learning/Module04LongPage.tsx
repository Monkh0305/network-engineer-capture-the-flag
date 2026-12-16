import React,{useEffect,useMemo,useState}from'react';
import{BookOpen,CheckCircle2,Clock3,ExternalLink,FlaskConical}from'lucide-react';
import{useNavigate}from'react-router-dom';
import type{LearningModuleMeta}from'../../content/learning/curriculum';
import{materialUrl}from'../../content/learning/curriculum';
import type{LearningModule}from'../../content/learning/modules';
import{useLanguage}from'../../context/LanguageContext';
import{api}from'../../services/api';
import{LessonSection}from'./LessonSection';
import'./Module01.css';import{LabDownloads}from'./LabDownloads';import{LessonVideos}from'./LessonVideos';

const anchors=Array.from({length:11},(_,index)=>`section-${index}`);

export const Module04LongPage=({meta,content}:{meta:LearningModuleMeta;content:LearningModule})=>{
 const{language}=useLanguage();const th=language==='th';const navigate=useNavigate();
 const[active,setActive]=useState(anchors[0]);const[visited,setVisited]=useState(()=>new Set([anchors[0]]));const[answers,setAnswers]=useState<Record<number,number>>({});
 const progress=Math.round(visited.size/anchors.length*100);
 const labels=useMemo(()=>meta.sections.map((section,index)=>({id:anchors[index],label:section[language]})),[meta,language]);
 useEffect(()=>{const elements=anchors.map(id=>document.getElementById(id)).filter(Boolean)as HTMLElement[];const observer=new IntersectionObserver(entries=>{const visible=entries.filter(entry=>entry.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];if(visible){setActive(visible.target.id);setVisited(previous=>{if(previous.has(visible.target.id))return previous;const next=new Set(previous);next.add(visible.target.id);return next})}},{rootMargin:'-18% 0px -62% 0px',threshold:[0,.2,.5]});elements.forEach(element=>observer.observe(element));return()=>observer.disconnect()},[]);
 useEffect(()=>{if(location.hash){const id=decodeURIComponent(location.hash.slice(1));requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'}))}},[]);
 const go=(id:string)=>{history.pushState(null,'',`#${id}`);document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'});setActive(id)};
 const complete=async()=>{await api.updateLearningProgress(meta.id,100);const posttest=document.getElementById('module-posttest');if(posttest)posttest.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});else navigate('/missions')};
 return <div className="module01-page module04-page dashboard-page-theme mx-auto max-w-[1500px] space-y-6">
  <button onClick={()=>navigate('/missions')} className="text-sm font-bold text-cyan-700">← {th?'กลับหน้าการเรียนรู้':'Back to Learning'}</button>
  <header className="module01-header rounded-3xl border p-6 sm:p-8"><p className="font-mono text-sm font-black">{th?'บทที่':'MODULE'} 04</p><h1 className="mt-2 text-3xl font-black">{meta.title[language]}</h1><p className="mt-3 max-w-4xl">{meta.description[language]}</p><div className="mt-4 flex flex-wrap gap-2"><span className="rounded-full border px-3 py-1 text-sm">{meta.difficulty[language]}</span><span className="flex items-center gap-1 rounded-full border px-3 py-1 text-sm"><Clock3 size={14}/>{th?'ประมาณ':'About'} {meta.minutes} {th?'นาที':'minutes'}</span></div><div className="mt-5 flex items-center gap-3"><span className="text-xs font-bold">{th?'ความคืบหน้าการเรียน':'Learning Progress'}</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-cyan-500 transition-[width] duration-300" style={{width:`${progress}%`}}/></div><b className="font-mono text-sm">{progress}%</b></div></header>
  <label className="module01-mobile-toc block lg:hidden"><span>{th?'หัวข้อบทเรียน':'Table of contents'}</span><select value={active} onChange={event=>go(event.target.value)}>{labels.map((item,index)=><option key={item.id} value={item.id}>{String(index+1).padStart(2,'0')} {item.label}</option>)}</select></label>
  <div className="grid items-start gap-7 lg:grid-cols-[250px_minmax(0,1fr)_220px]">
   <nav className="module01-toc hidden max-h-[calc(100vh-8rem)] overflow-y-auto lg:sticky lg:top-28 lg:block" aria-label={th?'สารบัญบทเรียน':'Table of contents'}><h2>{th?'หัวข้อบทเรียน':'Contents'}</h2>{labels.map((item,index)=><button key={item.id} aria-current={active===item.id?'location':undefined} onClick={()=>go(item.id)}><span>{String(index+1).padStart(2,'0')}</span>{item.label}</button>)}</nav>
   <main className="min-w-0">{meta.sections.map((_,index)=><LessonSection key={anchors[index]} module={meta} index={index} language={language}/>)}
    <section id="mini-quiz" className="module-end-section"><h2>Mini Quiz</h2>{content.quiz.map((q,qi)=><article key={q.question.en}><p>{qi+1}. {q.question[language]}</p><div>{q.choices.map((choice,ci)=><button key={choice.en} onClick={()=>setAnswers(value=>({...value,[qi]:ci}))} data-result={answers[qi]===ci?(ci===q.answer?'correct':'wrong'):'idle'}>{choice[language]}</button>)}</div>{answers[qi]!==undefined&&<small>{q.explanation[language]}</small>}</article>)}</section>
    <section id="practice-lab" className="module-end-section"><h2 className="flex items-center gap-2"><FlaskConical/>Practice Lab</h2><h3>{meta.lab.title[language]}</h3><ul>{meta.lab.objectives.map(item=><li key={item.en}>• {item[language]}</li>)}</ul><p>{th?'เวลาโดยประมาณ':'Estimated time'}: {meta.lab.minutes} {th?'นาที':'minutes'}</p><LabDownloads moduleId={meta.id} language={language}/></section><LessonVideos videos={content.videos} language={language}/>
    <section id="references" className="module-end-section"><h2>{th?'เอกสารอ้างอิง':'References'}</h2><ul>{meta.materials.map(name=><li key={name}><a href={materialUrl(name)} target="_blank" rel="noreferrer"><ExternalLink size={15}/>{name}</a></li>)}</ul></section>
    <button onClick={()=>void complete()} className="module-complete"><CheckCircle2/>{th?'ทำเครื่องหมายว่าเรียนจบ':'Complete module'}</button>
   </main>
   <aside className="module01-info hidden space-y-4 lg:sticky lg:top-28 lg:block"><section><BookOpen/><p>{th?'อ่านแล้ว':'Visited'}</p><b>{visited.size} / {anchors.length}</b></section><section><p>{th?'หัวข้อปัจจุบัน':'Current section'}</p><b>{labels.find(item=>item.id===active)?.label}</b></section><section><p>{th?'เอกสารหลัก':'Primary sources'}</p><span>{meta.materials.length} {th?'รายการ':'items'}</span></section></aside>
  </div>
 </div>
};
