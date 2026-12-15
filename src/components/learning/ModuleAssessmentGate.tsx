import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, ClipboardCheck, ClipboardList, Info, Loader2, RotateCcw, TrendingUp, XCircle } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import type { ApiError, LocalizedText, ModuleAssessmentOption, ModuleAssessmentQuestion, ModuleAssessmentResults, ModuleAssessmentStatus, ModuleAssessmentSubmitResponse } from '../../types';

// Colours come from the .module-assessment tokens in index.css so every card follows light/dark.
const card = 'rounded-xl border border-[var(--ma-border)] bg-[var(--ma-raised)]';
const textMain = 'text-[var(--ma-text)]';
const textMuted = 'text-[var(--ma-muted)]';
const primaryButton = 'flex h-11 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 font-bold text-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

const optionKeys: ModuleAssessmentOption[] = ['A', 'B', 'C', 'D'];

interface QuizProps {
  phase: 'pretest' | 'posttest';
  questions: ModuleAssessmentQuestion[];
  busy: boolean;
  error: string;
  onSubmit: (answers: Record<number, ModuleAssessmentOption>) => void;
}

// One card with every question; native radios keep arrow-key navigation per group.
const AssessmentQuiz: React.FC<QuizProps> = ({ phase, questions, busy, error, onSubmit }) => {
  const { language } = useLanguage();
  const tr = (th: string, en: string) => language === 'th' ? th : en;
  const [answers, setAnswers] = useState<Record<number, ModuleAssessmentOption>>({});
  const answered = questions.filter((question) => answers[question.id]).length;
  const complete = answered === questions.length && questions.length > 0;

  return <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (complete && !busy) onSubmit(answers); }}>
    {questions.map((question, index) => <fieldset key={question.id} className={`${card} p-4 sm:p-5`}>
      <legend className="sr-only">{tr(`คำถามข้อที่ ${index + 1}`, `Question ${index + 1}`)}</legend>
      <p className={`flex gap-2 font-bold leading-7 ${textMain}`}><span className="ma-accent font-mono">{String(index + 1).padStart(2, '0')}</span><span>{question.question[language]}</span></p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {optionKeys.map((key) => <label key={key} className={`ma-option flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--ma-border)] bg-[var(--ma-surface)] p-3 text-sm leading-6 ${textMain} transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cyan-400`}>
          <input type="radio" name={`${phase}-q-${question.id}`} value={key} checked={answers[question.id] === key} onChange={() => setAnswers((current) => ({ ...current, [question.id]: key }))} className="mt-1 h-4 w-4 shrink-0 accent-cyan-500" />
          <span><b className="ma-accent mr-1.5 font-mono">{key}.</b>{question.options[key][language]}</span>
        </label>)}
      </div>
    </fieldset>)}
    {error && <p role="alert" className="ma-danger-box rounded-xl border p-3 text-sm">{error}</p>}
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className={`text-sm ${textMuted}`} aria-live="polite">{tr(`ตอบแล้ว ${answered} / ${questions.length} ข้อ`, `${answered} of ${questions.length} answered`)}</p>
      <button type="submit" disabled={!complete || busy} className={primaryButton}>
        {busy ? <Loader2 size={17} className="motion-safe:animate-spin" /> : <ClipboardCheck size={17} />}
        {phase === 'pretest' ? tr('ส่งแบบทดสอบก่อนเรียน', 'Submit pre-test') : tr('ส่งแบบทดสอบหลังเรียน', 'Submit post-test')}
      </button>
    </div>
  </form>;
};

const ScoreBox: React.FC<{ label: string; score: number | null; note?: string; tone?: 'up' | 'down' }> = ({ label, score, note, tone }) => <div className={`${card} p-4`}>
  <p className={`text-xs font-bold ${textMuted}`}>{label}</p>
  <p className={`mt-1 font-mono text-3xl font-black ${tone === 'up' ? 'ma-success' : tone === 'down' ? 'ma-danger' : textMain}`}>{score === null ? '–' : `${tone === 'up' && score > 0 ? '+' : ''}${score}${tone ? '' : '%'}`}</p>
  {note && <p className={`mt-1 text-xs ${textMuted}`}>{note}</p>}
</div>;

interface GateProps { moduleId: string; title: LocalizedText; children: React.ReactNode }

type GateState = 'loading' | 'error' | 'pretest' | 'pretest-score' | 'open';

export const ModuleAssessmentGate: React.FC<GateProps> = ({ moduleId, title, children }) => {
  const { language } = useLanguage();
  const tr = (th: string, en: string) => language === 'th' ? th : en;
  const [state, setState] = useState<GateState>('loading');
  const [status, setStatus] = useState<ModuleAssessmentStatus | null>(null);
  const [preQuestions, setPreQuestions] = useState<ModuleAssessmentQuestion[]>([]);
  const [results, setResults] = useState<ModuleAssessmentResults | null>(null);
  const [preScore, setPreScore] = useState<ModuleAssessmentSubmitResponse | null>(null);
  const [lessonFinished, setLessonFinished] = useState(false);
  const [postQuestions, setPostQuestions] = useState<ModuleAssessmentQuestion[] | null>(null);
  const [postResult, setPostResult] = useState<ModuleAssessmentSubmitResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const endRef = useRef<HTMLDivElement>(null);

  // Map server error codes (api-contract 10B) to TH/EN messages.
  const describeError = useCallback((cause: unknown) => {
    const err = cause as ApiError;
    if (err?.status === 429) return tr('ส่งคำตอบบ่อยเกินไป กรุณารอประมาณ 1 นาทีแล้วลองใหม่', 'Too many submissions. Please wait about a minute and try again.');
    if (err?.code === 'PRETEST_REQUIRED') return tr('ต้องทำแบบทดสอบก่อนเรียนของบทนี้ก่อน', 'Complete this module’s pre-test first.');
    if (err?.code === 'LESSON_NOT_COMPLETED') return tr('ต้องเรียนบทนี้ให้จบก่อนทำแบบทดสอบหลังเรียน', 'Finish this lesson before taking the post-test.');
    return err?.message || tr('เกิดข้อผิดพลาด กรุณาลองใหม่', 'Something went wrong. Please try again.');
  }, [language]);

  useEffect(() => {
    let cancelled = false;
    setState('loading'); setError('');
    (async () => {
      const [statusResponse, summary, progress] = await Promise.all([
        api.getModuleAssessmentStatus(),
        api.getModuleAssessmentResults(moduleId),
        api.getLearningProgress().catch(() => ({ progress: [] })),
      ]);
      const current = statusResponse.modules.find((item) => item.moduleId === moduleId) || null;
      let questions: ModuleAssessmentQuestion[] = [];
      const needsPretest = Boolean(current?.hasPretest && !current.pretest?.done && !summary.pretest);
      if (needsPretest) questions = (await api.getModuleAssessment(moduleId, 'pretest')).questions;
      if (cancelled) return;
      setStatus(current); setResults(summary); setPreQuestions(questions);
      if (progress.progress.some((row) => row.moduleId === moduleId && row.status === 'completed') || summary.posttest) setLessonFinished(true);
      setState(needsPretest && questions.length ? 'pretest' : 'open');
    })().catch((cause) => {
      if (cancelled) return;
      // Fail closed: never reveal the lesson when we cannot tell whether a pre-test is pending.
      setError(describeError(cause)); setState('error');
    });
    return () => { cancelled = true; };
  }, [moduleId, reload]);

  // The post-test card unlocks once the learner reaches the end of the lesson.
  useEffect(() => {
    if (state !== 'open' || lessonFinished || !endRef.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) setLessonFinished(true); });
    observer.observe(endRef.current);
    return () => observer.disconnect();
  }, [state, lessonFinished]);

  const refreshResults = async () => { try { setResults(await api.getModuleAssessmentResults(moduleId)); } catch { /* keep last known */ } };

  const submitPretest = async (answers: Record<number, ModuleAssessmentOption>) => {
    setBusy(true); setError('');
    try {
      setPreScore(await api.submitModuleAssessment(moduleId, 'pretest', answers));
      await refreshResults();
      setState('pretest-score');
    } catch (cause) {
      // PRETEST_ALREADY_SUBMITTED (e.g. another tab) -> continue to the lesson.
      if ((cause as ApiError)?.code === 'PRETEST_ALREADY_SUBMITTED') { await refreshResults(); setState('open'); }
      else setError(describeError(cause));
    } finally { setBusy(false); }
  };

  const startPosttest = async () => {
    setBusy(true); setError(''); setPostResult(null);
    try {
      // The server only serves the post-test once lesson progress is 'completed'.
      try { await api.updateLearningProgress(moduleId, 100); }
      catch { setError(tr('บันทึกว่าเรียนจบบทนี้ไม่สำเร็จ จึงยังเปิดแบบทดสอบหลังเรียนไม่ได้ กรุณาลองใหม่', 'Could not mark this lesson as finished, so the post-test cannot open yet. Please try again.')); return; }
      const response = await api.getModuleAssessment(moduleId, 'posttest');
      if (!response.assessment || response.questions.length === 0) { setError(tr('บทนี้ยังไม่มีแบบทดสอบหลังเรียน', 'This module has no post-test yet.')); return; }
      setPostQuestions(response.questions);
    } catch (cause) { setError(describeError(cause)); }
    finally { setBusy(false); }
  };

  const submitPosttest = async (answers: Record<number, ModuleAssessmentOption>) => {
    setBusy(true); setError('');
    try { setPostResult(await api.submitModuleAssessment(moduleId, 'posttest', answers)); await refreshResults(); }
    catch (cause) { setError(describeError(cause)); }
    finally { setBusy(false); }
  };

  const shell = (body: React.ReactNode) => <div className="module-assessment dashboard-page-theme mx-auto max-w-[960px] space-y-5">
    <header className="rounded-2xl border border-[var(--ma-border)] bg-[var(--ma-surface)] p-6">
      <span className="ma-accent font-mono text-sm">{tr('บทที่', 'MODULE')} {moduleId}</span>
      <h1 className={`mt-2 text-2xl font-black sm:text-3xl ${textMain}`}>{title[language]}</h1>
    </header>
    {body}
  </div>;
  const panel = `rounded-2xl border border-[var(--ma-border)] bg-[var(--ma-surface)] p-5 sm:p-6`;

  if (state === 'loading') return shell(<div role="status" className={`${panel} flex items-center gap-3 text-sm ${textMuted}`}><Loader2 size={18} className="ma-accent motion-safe:animate-spin" />{tr('กำลังเตรียมบทเรียน...', 'Preparing the lesson...')}</div>);

  if (state === 'error') return shell(<section role="alert" className={panel}>
    <h2 className={`flex items-center gap-2 text-lg font-black ${textMain}`}><XCircle className="ma-danger" />{tr('โหลดสถานะแบบทดสอบไม่สำเร็จ', 'Could not load the test status')}</h2>
    <p className={`mt-2 text-sm leading-6 ${textMuted}`}>{tr('ระบบต้องตรวจว่าคุณทำแบบทดสอบก่อนเรียนแล้วหรือยังก่อนเปิดบทเรียน', 'We need to check your pre-test status before opening the lesson.')} {error}</p>
    <button type="button" onClick={() => setReload((value) => value + 1)} className={`${primaryButton} mt-5`}><RotateCcw size={17} />{tr('ลองใหม่', 'Try again')}</button>
  </section>);

  if (state === 'pretest') return shell(<section aria-labelledby="pretest-title" className={panel}>
    <div className="flex items-start gap-3"><span className="ma-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl border"><ClipboardList size={20} /></span><div>
      <h2 id="pretest-title" className={`text-lg font-black ${textMain}`}>{tr('แบบทดสอบก่อนเรียน', 'Pre-test')}</h2>
      <p className={`mt-1 text-sm leading-6 ${textMuted}`}>{tr(`ตอบ ${preQuestions.length} ข้อเพื่อวัดความรู้เดิมก่อนเริ่มบทเรียน ส่งได้ครั้งเดียว ระบบจะแสดงเฉพาะคะแนน`, `Answer ${preQuestions.length} questions to check what you already know. One attempt; only your score is shown.`)}</p>
    </div></div>
    <div className="mt-5"><AssessmentQuiz phase="pretest" questions={preQuestions} busy={busy} error={error} onSubmit={(answers) => void submitPretest(answers)} /></div>
  </section>);

  if (state === 'pretest-score') return shell(<section aria-live="polite" className={panel}>
    <h2 className={`flex items-center gap-2 text-lg font-black ${textMain}`}><CheckCircle2 className="ma-success" />{tr('ส่งแบบทดสอบก่อนเรียนแล้ว', 'Pre-test submitted')}</h2>
    <div className="mt-4 max-w-xs"><ScoreBox label={tr('คะแนนก่อนเรียน', 'Pre-test score')} score={preScore?.score ?? results?.pretest?.score ?? null} note={preScore ? `${preScore.correctCount} / ${preScore.totalQuestions}` : undefined} /></div>
    <p className={`mt-4 text-sm leading-6 ${textMuted}`}>{tr('เฉลยและคำอธิบายจะแสดงหลังทำแบบทดสอบหลังเรียนครั้งแรก', 'Answers and explanations are shown after your first post-test.')}</p>
    <button type="button" autoFocus onClick={() => { setState('open'); window.scrollTo({ top: 0 }); }} className={`${primaryButton} mt-5`}>{tr('เริ่มเรียน', 'Start lesson')}<ArrowRight size={17} /></button>
  </section>);

  // Pre -> post improvement always uses the FIRST post-test (server `results`), never a retake.
  const pre = results?.pretest?.score ?? null;
  const firstPost = results?.posttest?.score ?? null;
  const improvement = results?.improvement ?? null;
  const isRetakeResult = Boolean(postResult && !postResult.results);
  const feedback = new Map<number, NonNullable<ModuleAssessmentSubmitResponse['results']>[number]>((postResult?.results || []).map((item) => [item.questionId, item]));
  const hasPosttest = Boolean(status?.hasPosttest);

  return <>
    {children}
    <div ref={endRef} aria-hidden="true" className="h-px" />
    {hasPosttest && <div className="module-assessment dashboard-page-theme mx-auto mt-6 max-w-[1500px]"><section id="module-posttest" aria-labelledby="posttest-title" className={`${panel} scroll-mt-28`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3"><span className="ma-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl border"><ClipboardCheck size={20} /></span><div>
          <h2 id="posttest-title" className={`text-lg font-black ${textMain}`}>{tr('แบบทดสอบหลังเรียน', 'Post-test')}</h2>
          <p className={`mt-1 text-sm leading-6 ${textMuted}`}>{!lessonFinished ? tr('เรียนให้จบบทก่อน แล้วแบบทดสอบหลังเรียนจะเปิดให้ทำ', 'Finish the lesson to unlock the post-test.') : firstPost === null ? tr('ครั้งแรกคือคะแนนจริง ระบบจะแสดงผลรายข้อพร้อมคำอธิบาย และเทียบกับคะแนนก่อนเรียน', 'Your first attempt is your official score; you will see each answer with an explanation and your change from the pre-test.') : tr('ทำซ้ำเพื่อทบทวนได้ ครั้งต่อไปจะแสดงเฉพาะคะแนนรวม และไม่นำไปคิดพัฒนาการ', 'You can retake it to review. Later attempts show only the total score and do not change your improvement.')}</p>
        </div></div>
        {lessonFinished && !postQuestions && <button type="button" onClick={() => void startPosttest()} disabled={busy} className={`${primaryButton} shrink-0`}>{busy ? <Loader2 size={17} className="motion-safe:animate-spin" /> : firstPost !== null ? <RotateCcw size={17} /> : <ArrowRight size={17} />}{firstPost !== null ? tr('ทำแบบทดสอบอีกครั้ง (ทบทวน)', 'Retake post-test (review)') : tr('เริ่มแบบทดสอบหลังเรียน', 'Start post-test')}</button>}
      </div>

      {(pre !== null || firstPost !== null) && <div className="mt-5 grid gap-3 sm:grid-cols-3" aria-live="polite">
        <ScoreBox label={tr('ก่อนเรียน', 'Pre-test')} score={pre} />
        <ScoreBox label={tr('หลังเรียน (ครั้งแรก)', 'Post-test (first attempt)')} score={firstPost} note={results?.posttest?.correctCount != null ? `${results.posttest.correctCount} / ${results.posttest.totalQuestions}` : undefined} />
        <div className={`${card} p-4`}><p className={`flex items-center gap-1.5 text-xs font-bold ${textMuted}`}><TrendingUp size={14} />{tr('พัฒนาการ', 'Improvement')}</p><p className={`mt-1 font-mono text-3xl font-black ${improvement === null ? textMain : improvement >= 0 ? 'ma-success' : 'ma-danger'}`}>{improvement === null ? '–' : `${improvement > 0 ? '+' : ''}${improvement}`}</p>{improvement !== null && <p className={`mt-1 text-xs ${textMuted}`}>{tr('คะแนน (จุดเปอร์เซ็นต์)', 'percentage points')}</p>}</div>
      </div>}
      {error && !postQuestions && <p role="alert" className="ma-danger-box mt-4 rounded-xl border p-3 text-sm">{error}</p>}

      {postQuestions && !postResult && <div className="mt-5"><AssessmentQuiz phase="posttest" questions={postQuestions} busy={busy} error={error} onSubmit={(answers) => void submitPosttest(answers)} /></div>}

      {postQuestions && postResult && isRetakeResult && <div className="mt-5 space-y-3" aria-live="polite">
        <div className="max-w-xs"><ScoreBox label={tr('คะแนนครั้งนี้ (ทบทวน)', 'This attempt (review)')} score={postResult.score} note={`${postResult.correctCount} / ${postResult.totalQuestions}`} /></div>
        <p className={`flex items-start gap-2 text-sm leading-6 ${textMuted}`}><Info size={17} className="ma-accent mt-0.5 shrink-0" />{tr('ผลรายข้อและคำอธิบายจะแสดงเฉพาะการทำแบบทดสอบหลังเรียนครั้งแรก ครั้งนี้เป็นการทบทวนและไม่เปลี่ยนคะแนนพัฒนาการ', 'Per-question feedback is only shown on your first post-test attempt. This attempt is for review and does not change your improvement.')}</p>
        <button type="button" onClick={() => { setPostQuestions(null); setPostResult(null); }} className={`flex h-10 items-center gap-2 rounded-xl border border-[var(--ma-border)] px-4 text-sm font-bold ${textMain} focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400`}>{tr('ปิด', 'Close')}</button>
      </div>}

      {postQuestions && postResult && !isRetakeResult && <div className="mt-5 space-y-3">
        <h3 className={`font-bold ${textMain}`}>{tr('ผลรายข้อ', 'Question review')}</h3>
        {postQuestions.map((question, index) => { const item = feedback.get(question.id); return <article key={question.id} className={`rounded-xl border p-4 bg-[var(--ma-raised)] ${item?.isCorrect ? 'ma-border-success' : 'ma-border-danger'}`}>
          <p className={`flex gap-2 font-bold leading-7 ${textMain}`}><span className="ma-accent font-mono">{String(index + 1).padStart(2, '0')}</span><span>{question.question[language]}</span></p>
          {item && <p className={`mt-2 flex items-start gap-2 text-sm font-bold ${item.isCorrect ? 'ma-success' : 'ma-danger'}`}>{item.isCorrect ? <CheckCircle2 size={17} className="mt-0.5 shrink-0" /> : <XCircle size={17} className="mt-0.5 shrink-0" />}<span>{item.isCorrect ? tr('ถูกต้อง', 'Correct') : tr('ยังไม่ถูก', 'Incorrect')} · {tr('คำตอบของคุณ', 'Your answer')}: {item.selectedAnswer}. {question.options[item.selectedAnswer]?.[language]}</span></p>}
          {item && (item.explanation[language] || item.explanation.th) && <p className={`mt-2 text-sm leading-6 ${textMuted}`}>{item.explanation[language] || item.explanation.th}</p>}
        </article>; })}
        <button type="button" onClick={() => { setPostQuestions(null); setPostResult(null); }} className={`flex h-10 items-center gap-2 rounded-xl border border-[var(--ma-border)] px-4 text-sm font-bold ${textMain} focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400`}>{tr('ปิดผลรายข้อ', 'Close review')}</button>
      </div>}
    </section></div>}
  </>;
};
