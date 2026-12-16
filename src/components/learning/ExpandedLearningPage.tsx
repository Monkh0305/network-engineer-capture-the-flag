import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Clipboard, Clock3, ExternalLink, FlaskConical, Monitor, Network, RotateCcw, TriangleAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { LearningModuleMeta } from '../../content/learning/curriculum';
import { materialUrl } from '../../content/learning/curriculum';
import type { LearningModule } from '../../content/learning/modules';
import { coursePractices, courseSections } from '../../content/learning/expandedCourse';
import { conceptFlows } from '../../content/learning/conceptFlows';
import { CourseTopology } from './CourseTopology';
import { LabDownloads } from './LabDownloads';
import { LessonVideos } from './LessonVideos';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import './Module01.css';
import './ExpandedLearningPage.css';
import './LearningQuiz.css';

export const ExpandedLearningPage:React.FC<{meta:LearningModuleMeta;content:LearningModule}>=({meta,content})=> {
 const {language}=useLanguage();const th=language==='th';const navigate=useNavigate();
 const sections=courseSections[meta.id];const practice=coursePractices[meta.id];
 const anchors=useMemo(()=>sections.map((_,index)=>`lesson-${meta.id}-${index}`),[meta.id,sections]);
 const [active,setActive]=useState(anchors[0]);const [visited,setVisited]=useState<Set<string>>(()=>new Set());
 const [scenario,setScenario]=useState(0);const [answers,setAnswers]=useState<Record<number,number>>({});
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [copied,setCopied]=useState('');
 const selected=practice.cases[scenario];
 useEffect(()=>{
  const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){setActive(entry.target.id);setVisited(previous=>new Set([...previous,entry.target.id]));}},{rootMargin:'-100px 0px -30% 0px',threshold:.1});
  anchors.forEach(id=>{const element=document.getElementById(id);if(element)observer.observe(element);});
  return ()=>observer.disconnect();
 },[anchors]);
 const go=(id:string)=>{setActive(id);document.getElementById(id)?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});};
 const copy=async(code:string,id:string)=>{try{await navigator.clipboard.writeText(code);setCopied(id);}catch{setCopied('');}};
 const correct=content.quiz.filter((question,index)=>answers[index]===question.answer).length;
 const allAnswered=content.quiz.every((_,index)=>answers[index]!==undefined);
 const complete=async()=>{setBusy(true);setError('');try{await api.updateLearningProgress(meta.id,100);const posttest=document.getElementById('module-posttest');if(posttest)posttest.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});else navigate('/missions');}catch(cause){setError(cause instanceof Error?cause.message:String(cause));}finally{setBusy(false);}};
 const progress=Math.round(visited.size/sections.length*100);
 const auxiliaryTopics:Record<string,string>={'evidence-lab':th?'ลองวิเคราะห์สถานการณ์':'Analyze scenarios','mini-quiz':'Mini Quiz','practice-lab':'Practice Lab'};
 return <div className="module01-page expanded-course dashboard-page-theme mx-auto max-w-[1500px] space-y-6">
  <button className="expanded-back" onClick={()=>navigate('/missions')}><ArrowLeft size={17}/>{th?'กลับหน้าการเรียนรู้':'Back to learning'}</button>
  <header className="module01-header rounded-3xl border p-6 sm:p-8"><p className="font-mono text-sm font-black">{th?'บทที่':'MODULE'} {meta.id} {Number(meta.id)>11?`· ${th?'บทต่อยอด':'EXTENSION'}`:''}</p><h1 className="mt-2 text-3xl font-black">{meta.title[language]}</h1><p className="mt-3 max-w-4xl leading-7">{meta.description[language]}</p><div className="expanded-badges"><span><BookOpen size={15}/>{sections.length} {th?'หัวข้อ':'sections'}</span><span><Clock3 size={15}/>{meta.minutes} {th?'นาที':'minutes'}</span><span>{meta.difficulty[language]}</span></div><div className="expanded-progress"><span>{th?'หัวข้อที่เปิดอ่าน':'Sections visited'} {visited.size}/{sections.length}</span><progress max={100} value={progress} aria-label={th?'ความคืบหน้าการอ่าน':'Reading progress'}/><b>{progress}%</b></div></header>
  <label className="module01-mobile-toc block lg:hidden"><span>{th?'หัวข้อบทเรียน':'Contents'}</span><select value={active} onChange={event=>go(event.target.value)}>{sections.map((entry,index)=><option value={anchors[index]} key={anchors[index]}>{index+1}. {entry.title[language]}</option>)}{Object.entries(auxiliaryTopics).map(([id,title])=><option value={id} key={id}>{title}</option>)}</select></label>
  <div className="expanded-layout">
   <nav className="module01-toc expanded-toc" aria-label={th?'สารบัญบทเรียน':'Lesson contents'}><h2>{th?'หัวข้อบทเรียน':'Contents'}</h2>{sections.map((entry,index)=><button key={anchors[index]} aria-current={active===anchors[index]?'location':undefined} onClick={()=>go(anchors[index])}><span>{String(index+1).padStart(2,'0')}</span>{entry.title[language]}</button>)}<button onClick={()=>go('evidence-lab')}><span><FlaskConical size={15}/></span>{th?'ลองวิเคราะห์สถานการณ์':'Analyze scenarios'}</button><button onClick={()=>go('mini-quiz')}><span>?</span>Mini Quiz</button><button onClick={()=>go('practice-lab')}><span><Monitor size={15}/></span>Practice Lab</button></nav>
   <main className="min-w-0">
    <section className="expanded-overview"><p className="expanded-kicker">LEARNING GOAL</p><h2>{th?'เมื่อเรียนจบ คุณจะทำอะไรได้':'What you will be able to do'}</h2><p>{practice.expected[language]}</p><div className="expanded-learning-flow">{practice.steps.map((step,index)=><div key={step.en}><b>{String(index+1).padStart(2,'0')}</b><p>{step[language]}</p></div>)}</div></section>
    {sections.map((entry,index)=><section id={anchors[index]} key={anchors[index]} className="learning-section expanded-section"><div className="learning-section-heading"><span className="learning-section-number">{meta.id}.{index+1}</span><h2 className="learning-section-title">{entry.title[language]}</h2></div><p className="expanded-body">{entry.body[language]}</p>
     <div className="expanded-concept-flow" role="img" aria-label={`${entry.title[language]}: ${conceptFlows[meta.id][index].join(' → ')}`}>{conceptFlows[meta.id][index].map((label,nodeIndex)=><React.Fragment key={label}><span><Network size={20}/><b>{label}</b></span>{nodeIndex<2&&<ArrowRight aria-hidden="true"/>}</React.Fragment>)}</div>
     {entry.example&&<div className="expanded-terminal"><div><span>IOS / CLI · {th?'ตัวอย่างสำหรับ Lab':'Lab example'}</span><button onClick={()=>void copy(entry.example!,anchors[index])}><Clipboard size={14}/>{copied===anchors[index]?(th?'คัดลอกแล้ว':'Copied'):(th?'คัดลอก':'Copy')}</button></div><pre><code>{entry.example}</code></pre></div>}
     <div className="expanded-check"><CheckCircle2 size={20}/><div><b>{th?'ตรวจให้เห็นผล':'Verify the result'}</b><p>{entry.check[language]}</p></div></div><aside className="expanded-pitfall"><TriangleAlert size={19}/><div><b>{th?'จุดที่มักพลาด':'Common pitfall'}</b><p>{entry.pitfall[language]}</p></div></aside>
    </section>)}
    <section id="evidence-lab" className="expanded-card"><p className="expanded-kicker">INTERACTIVE EVIDENCE LAB</p><h2>{th?'เปลี่ยนสถานการณ์ แล้วอ่านหลักฐาน':'Change scenarios and inspect evidence'}</h2><p className="expanded-muted">{th?'ภาพและผลคำสั่งด้านล่างเป็นตัวอย่างจำลองเพื่อฝึกวิเคราะห์ ไม่ได้เชื่อมต่ออุปกรณ์จริง':'The diagram and outputs are teaching simulations, not live device connections.'}</p><div className="expanded-scenario-tabs" role="group" aria-label={th?'สถานการณ์จำลอง':'Teaching scenarios'}>{practice.cases.map((example,index)=><button key={example.label.en} aria-pressed={scenario===index} onClick={()=>setScenario(index)}>{example.label[language]}</button>)}</div>
     <CourseTopology moduleId={meta.id} scenario={scenario} language={language}/>
     <div className="expanded-evidence"><div><p className="expanded-kicker">OBSERVED OUTPUT</p><pre><code>{selected.evidence}</code></pre></div><div role="status" aria-live="polite"><p className="expanded-kicker">INTERPRETATION</p><h3>{selected.label[language]}</h3><p>{selected.conclusion[language]}</p></div></div><button className="expanded-reset" onClick={()=>setScenario(0)}><RotateCcw size={14}/>{th?'กลับสถานการณ์เริ่มต้น':'Reset scenario'}</button>
    </section>
    <section id="mini-quiz" className="expanded-card learning-mini-quiz"><p className="expanded-kicker">CHECK YOUR UNDERSTANDING</p><h2>Mini Quiz</h2>{content.quiz.map((question,qi)=><article className="learning-quiz-question mt-4 rounded-xl p-4" key={question.question.en}><p>{qi+1}. {question.question[language]}</p><div className="mt-3 grid gap-2">{question.choices.map((choice,ci)=><button className={`learning-quiz-choice rounded-lg border p-3 text-left ${answers[qi]===ci?(ci===question.answer?'is-correct':'is-incorrect'):''}`} key={choice.en} aria-pressed={answers[qi]===ci} onClick={()=>setAnswers(value=>({...value,[qi]:ci}))}>{choice[language]}</button>)}</div>{answers[qi]!==undefined&&<p className="learning-quiz-explanation mt-3" role="status">{answers[qi]===question.answer?(th?'ถูกต้อง — ':'Correct — '):(th?'ลองทบทวนหลักฐาน — ':'Review the evidence — ')}{question.explanation[language]}</p>}</article>)}{allAnswered&&<p className="expanded-quiz-summary">{th?'ตอบถูก':'Correct'} {correct}/{content.quiz.length} · {th?'ย้อนอ่านหัวข้อและลองตอบใหม่ได้':'Review the sections and retry as needed'}</p>}</section>
    <section id="practice-lab" className="expanded-card"><p className="expanded-kicker">PRACTICE LAB</p><h2>{practice.task[language]}</h2><ol className="expanded-lab-steps">{practice.steps.map(step=><li key={step.en}>{step[language]}</li>)}</ol><div className="expanded-check"><CheckCircle2 size={20}/><div><b>{th?'เกณฑ์ตรวจงาน':'Acceptance criteria'}</b><p>{practice.expected[language]}</p></div></div><LabDownloads moduleId={meta.id} language={language}/></section>
    <LessonVideos videos={content.videos} language={language}/>
    <section className="expanded-card"><p className="expanded-kicker">PRIMARY MATERIALS</p><h2>{th?'เอกสารประกอบบทเรียน':'Source materials'}</h2><ul className="expanded-sources">{meta.materials.map(file=><li key={file}><a href={materialUrl(file)} target="_blank" rel="noreferrer"><ExternalLink size={16}/>{file}</a></li>)}</ul></section>
    {error&&<p role="alert" className="expanded-error">{error}</p>}<button disabled={busy} className="module-complete" onClick={()=>void complete()}><CheckCircle2/>{busy?(th?'กำลังบันทึก…':'Saving…'):(th?'ทำเครื่องหมายว่าเรียนจบ':'Mark module complete')}</button>
   </main>
   <aside className="module01-info expanded-info"><section><BookOpen/><p>{th?'อ่านแล้ว':'Visited'}</p><b>{sections.length===0?0:visited.size}/{sections.length}</b></section><section><p>{th?'หัวข้อปัจจุบัน':'Current topic'}</p><b>{sections[anchors.indexOf(active)]?.title[language]||auxiliaryTopics[active]}</b></section><section><p>{th?'แนวทางการเรียน':'Learning sequence'}</p><span>{th?'เข้าใจ → ดูหลักฐาน → ตั้งค่า → ตรวจผล':'Understand → inspect → configure → verify'}</span></section></aside>
  </div>
 </div>;
};
