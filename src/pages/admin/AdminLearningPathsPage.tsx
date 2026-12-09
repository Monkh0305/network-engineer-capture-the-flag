import React, { useState } from 'react';
import { ArrowDown, ArrowUp, BookOpenCheck, Save } from 'lucide-react';
import { curriculum } from '../../content/learning/curriculum';

type LearningModule = {
  id: string;
  name: string;
  description: string;
  difficulty: string;
  minutes: number;
  status: 'draft' | 'published';
};

const initialModules: LearningModule[] = curriculum.map((module) => ({
  id: module.id,
  name: module.title.th,
  description: module.description.th,
  difficulty: module.difficulty.th,
  minutes: module.minutes,
  status: 'published',
}));

export const AdminLearningPathsPage: React.FC = () => {
  const [modules, setModules] = useState(initialModules);
  const [notice, setNotice] = useState('');

  const updateModule = (id: string, change: Partial<LearningModule>) => setModules((current) => current.map((module) => module.id === id ? { ...module, ...change } : module));
  const reorderModule = (index: number, direction: 'up' | 'down') => setModules((current) => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= current.length) return current;
    const next = [...current];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });

  return <div className="space-y-5 pb-8">
    <section className="rounded-3xl border border-cyan-300/15 bg-[var(--admin-hero)] p-6 shadow-2xl sm:p-8">
      <p className="font-mono text-[10px] font-bold tracking-[.2em] text-cyan-300">LEARNING CONTENT MANAGEMENT</p>
      <h1 className="mt-2 text-2xl font-black sm:text-3xl">จัดการเนื้อหาการเรียนรู้</h1>
      <p className="mt-2 text-sm text-slate-400">จัดการบทเรียน เนื้อหา และลำดับการเรียนรู้สำหรับผู้ใช้งาน</p>
    </section>
    {notice && <div className="rounded-2xl border border-emerald-300/20 bg-emerald-400/10 p-3 text-sm text-emerald-300">{notice}</div>}
    <div className="space-y-4">
      {modules.map((module, index) => <section key={module.id} className="rounded-3xl border border-slate-700/70 bg-slate-900/60 p-5 shadow-xl">
        <div className="grid gap-3 lg:grid-cols-[1fr_2fr_140px_auto]">
          <input value={module.name} onChange={(event) => updateModule(module.id, { name: event.target.value })} className="h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 font-bold" />
          <input value={module.description} onChange={(event) => updateModule(module.id, { description: event.target.value })} className="h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm" />
          <select value={module.status} onChange={(event) => updateModule(module.id, { status: event.target.value as LearningModule['status'] })} className="rounded-xl border border-slate-700 bg-slate-950 px-3"><option value="draft">Draft</option><option value="published">Published</option></select>
          <div className="flex gap-2"><button onClick={() => setNotice(`บันทึกบทที่ ${module.id} แล้ว`)} className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-400 text-slate-950"><Save className="h-4 w-4" /></button><button onClick={() => updateModule(module.id, { status: module.status === 'published' ? 'draft' : 'published' })} title="Publish/Unpublish" className="grid h-11 w-11 place-items-center rounded-xl border border-cyan-300/20 text-cyan-300"><BookOpenCheck className="h-4 w-4" /></button></div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2"><span className="font-mono text-[10px] text-slate-500">บทที่ {module.id} · {module.difficulty} · ประมาณ {module.minutes} นาที</span><button onClick={() => reorderModule(index, 'up')} className="rounded-lg border border-slate-700 p-1.5 text-slate-400"><ArrowUp className="h-3.5 w-3.5" /></button><button onClick={() => reorderModule(index, 'down')} className="rounded-lg border border-slate-700 p-1.5 text-slate-400"><ArrowDown className="h-3.5 w-3.5" /></button></div>
      </section>)}
    </div>
  </div>;
};
