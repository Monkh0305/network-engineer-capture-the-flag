import React, { useState } from 'react';
import { BookOpen, ChevronDown, ExternalLink, CheckCircle2, XCircle } from 'lucide-react';
import { learningModules } from '../../content/learning/modules';
import { LearningDiagram } from './LearningDiagram';

export const LearningModules: React.FC<{ language: 'th' | 'en' }> = ({ language }) => {
  const [open, setOpen] = useState<string>('01');
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const pick = <T extends { th: string; en: string }>(v: T) => v[language];
  return (
    <section aria-labelledby="learning-title" className="rounded-2xl border border-cyan-400/20 bg-[#0c151f] p-4 shadow-[0_10px_40px_rgba(0,194,255,.06)] sm:p-6">
      <div className="mb-5 flex items-start gap-3"><div className="rounded-xl bg-cyan-400/10 p-2 text-cyan-300"><BookOpen /></div><div><p className="text-xs font-bold uppercase tracking-[.22em] text-cyan-400">Learning Center</p><h2 id="learning-title" className="text-xl font-black text-slate-100">{language === 'th' ? 'เรียนรู้ก่อนลงสนาม' : 'Learn before entering the arena'}</h2><p className="mt-1 text-sm text-slate-400">{language === 'th' ? 'เนื้อหาพื้นฐาน แบบทดสอบ และแหล่งอ้างอิงมาตรฐาน — ไม่เปิดเผยคำตอบของภารกิจ' : 'Fundamentals, mini quizzes, and standards-based references — without mission solutions.'}</p></div></div>
      <div className="space-y-3">
        {learningModules.map((module) => {
          const expanded = open === module.id;
          return <article key={module.id} className="overflow-hidden rounded-xl border border-slate-700 bg-[#101b27]">
            <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? '' : module.id)} className="flex w-full items-center gap-4 p-4 text-left hover:bg-white/[.03]">
              <span className="font-mono text-lg font-black text-cyan-400">{module.id}</span><span className="min-w-0 flex-1"><span className="block font-bold text-slate-100">{pick(module.title)}</span><span className="mt-1 block text-xs text-slate-400 sm:text-sm">{pick(module.summary)}</span></span><ChevronDown className={`shrink-0 text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </button>
            {expanded && <div className="space-y-6 border-t border-slate-700 p-4 sm:p-6">
              <LearningDiagram type={module.diagram} language={language} />
              <div><h3 className="mb-3 font-bold text-slate-100">{language === 'th' ? 'ประเด็นสำคัญ' : 'Key concepts'}</h3><ul className="grid gap-2 sm:grid-cols-2">{module.topics.map((topic, i) => <li key={i} className="rounded-lg border border-slate-700 bg-black/15 p-3 text-sm text-slate-300">• {pick(topic)}</li>)}</ul></div>
              <div><h3 className="mb-3 font-bold text-slate-100">Mini Quiz</h3><div className="space-y-4">{module.quiz.map((item, qi) => { const key = `${module.id}-${qi}`; const selected = answers[key]; return <div key={key} className="rounded-xl bg-black/20 p-4"><p className="mb-3 text-sm font-semibold text-slate-200">{qi + 1}. {pick(item.question)}</p><div className="grid gap-2 sm:grid-cols-3">{item.choices.map((choice, ci) => <button key={ci} type="button" onClick={() => setAnswers(a => ({ ...a, [key]: ci }))} className={`rounded-lg border px-3 py-2 text-left text-xs transition ${selected === ci ? (ci === item.answer ? 'border-emerald-400 bg-emerald-400/10 text-emerald-300' : 'border-rose-400 bg-rose-400/10 text-rose-300') : 'border-slate-700 text-slate-300 hover:border-cyan-400/50'}`}>{pick(choice)}</button>)}</div>{selected !== undefined && <p className={`mt-3 flex gap-2 text-xs ${selected === item.answer ? 'text-emerald-300' : 'text-rose-300'}`}>{selected === item.answer ? <CheckCircle2 size={16}/> : <XCircle size={16}/>}<span>{selected === item.answer ? (language === 'th' ? 'ถูกต้อง — ' : 'Correct — ') : (language === 'th' ? 'ลองอีกครั้ง — ' : 'Try again — ')}{pick(item.explanation)}</span></p>}</div>})}</div></div>
              <div><h3 className="mb-2 font-bold text-slate-100">{language === 'th' ? 'แหล่งอ้างอิงที่ตรวจสอบแล้ว' : 'Verified references'}</h3><ul className="space-y-2">{module.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-cyan-300 hover:text-cyan-200 hover:underline">{source.title} <span className="text-slate-500">— {source.organization}</span><ExternalLink size={13}/></a></li>)}</ul></div>
            </div>}
          </article>;
        })}
      </div>
    </section>
  );
};
