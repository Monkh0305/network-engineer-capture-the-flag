import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Award, Sparkles, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

/** Animates a number from its previous value; renders the final value instantly with reduced motion. */
export const CountUp: React.FC<{ value: number; duration?: number; className?: string }> = ({ value, duration = 700, className }) => {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const from = useRef(reduce ? value : 0);
  useEffect(() => {
    if (reduce || from.current === value) { from.current = value; setShown(value); return; }
    const start = performance.now(), origin = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration), eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(origin + (value - origin) * eased));
      if (p < 1) raf = requestAnimationFrame(tick); else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, reduce]);
  return <span className={className} aria-label={value.toLocaleString()}><span aria-hidden="true">{shown.toLocaleString()}</span></span>;
};

/** Progress fill that grows with scaleX (transform only). Parent supplies the track. */
export const GrowBar: React.FC<{ percent: number; className?: string }> = ({ percent, className = '' }) => {
  const [ready, setReady] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(id); }, []);
  return <div className={`fx-grow-bar h-full origin-left ${className}`} style={{ width: `${Math.max(0, Math.min(100, percent))}%`, transform: ready ? 'scaleX(1)' : 'scaleX(0)' }} />;
};

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => <div aria-hidden="true" className={`fx-skeleton rounded-lg ${className}`} />;

const BURST = Array.from({ length: 14 }, (_, i) => ({ angle: (i / 14) * 360, dist: 54 + (i % 3) * 16, hue: ['#22C55E', '#F5C542', '#00C2FF'][i % 3] }));
/** Lightweight CSS confetti burst; hidden under prefers-reduced-motion via CSS. */
export const CelebrationBurst: React.FC = () => (
  <span className="fx-burst" aria-hidden="true">
    {BURST.map((p, i) => <i key={i} style={{ '--a': `${p.angle}deg`, '--d': `${p.dist}px`, background: p.hue, animationDelay: `${(i % 4) * 30}ms` } as React.CSSProperties} />)}
  </span>
);

export interface RewardToastData { id: number; kind: 'level' | 'achievement'; title: string }
/** Non-blocking celebration toast (role=status, no focus steal). */
export const RewardToasts: React.FC<{ items: RewardToastData[]; onDismiss: (id: number) => void }> = ({ items, onDismiss }) => {
  const { language } = useLanguage();
  useEffect(() => {
    if (!items.length) return;
    const timers = items.map(item => window.setTimeout(() => onDismiss(item.id), 6000));
    return () => timers.forEach(window.clearTimeout);
  }, [items, onDismiss]);
  return createPortal(
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(92vw,22rem)] flex-col gap-2" role="status" aria-live="polite">
      <AnimatePresence>
        {items.map(item => (
          <motion.div key={item.id} layout initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.25 }}
            className="pointer-events-auto relative flex items-center gap-3 rounded-xl border border-[#22C55E]/50 bg-[#101214] p-3 text-[#F3F4F6] shadow-xl">
            <span className="fx-toast-icon grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#22C55E]/15 text-[#22C55E]">{item.kind === 'level' ? <Sparkles className="h-5 w-5" /> : <Award className="h-5 w-5" />}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#22C55E]">{item.kind === 'level' ? (language === 'th' ? 'เลื่อนระดับ!' : 'Level up!') : (language === 'th' ? 'ปลดล็อกเหรียญใหม่' : 'Achievement unlocked')}</span>
              <span className="block truncate text-sm font-bold">{item.title}</span>
            </span>
            <button type="button" onClick={() => onDismiss(item.id)} aria-label={language === 'th' ? 'ปิดการแจ้งเตือน' : 'Dismiss notification'} className="rounded p-1 text-[#9CA3AF] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#22C55E]"><X className="h-4 w-4" /></button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
};

/** Score text that pops briefly when the value increases (not on first render). */
export const ScoreBump: React.FC<{ score: number; className?: string }> = ({ score, className }) => {
  const prev = useRef<number | null>(null);
  const bumped = prev.current !== null && score > prev.current;
  useEffect(() => { prev.current = score; }, [score]);
  return <strong key={score} className={`${className ?? ''} ${bumped ? 'fx-score-bump' : ''}`}>{score.toLocaleString()}</strong>;
};
