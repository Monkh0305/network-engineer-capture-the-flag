import React from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Radio } from 'lucide-react';

export function CompetitionCountdown({ seconds, roomName, code, missionCount, language }: {
  seconds: number; roomName: string | null; code: string; missionCount: number; language: 'th' | 'en';
}) {
  const reducedMotion = useReducedMotion();
  const tr = (th: string, en: string) => language === 'th' ? th : en;
  const circumference = 2 * Math.PI * 132;

  // Portal keeps the viewport overlay centered even inside animated route containers.
  return createPortal(
    <section className="ctf-countdown" aria-label={tr('เตรียมเริ่มการแข่งขัน', 'Competition countdown')}>
      <div className="ctf-countdown-grid" aria-hidden="true" />
      <div className="ctf-countdown-content">
        <p className="ctf-countdown-brand"><Radio aria-hidden="true" /> NETWORK CTF</p>
        <h1>{tr('พร้อมลงสนามแล้วหรือยัง', 'Ready for the challenge?')}</h1>
        <p className="ctf-countdown-subtitle">{tr('การแข่งขันกำลังจะเริ่ม', 'The competition is about to begin')}</p>
        <div className="ctf-countdown-dial">
          <svg viewBox="0 0 300 300" aria-hidden="true">
            <circle className="ctf-countdown-track" cx="150" cy="150" r="132" />
            <motion.circle className="ctf-countdown-ring" cx="150" cy="150" r="132"
              strokeDasharray={circumference}
              animate={{ strokeDashoffset: circumference * (1 - Math.min(4, Math.max(0, seconds)) / 4) }}
              transition={{ duration: reducedMotion ? 0 : .6, ease: 'easeOut' }} />
          </svg>
          <div className="ctf-countdown-value" role="timer" aria-live="polite" aria-atomic="true">
            <motion.b key={seconds} className={seconds ? '' : 'is-start'}
              initial={reducedMotion ? false : { scale: .88 }} animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}>
              {seconds || 'GO'}
            </motion.b>
            <span>{tr('เริ่มใน', 'STARTING IN')}{seconds ? ` ${tr('วินาที', 'SECONDS')}` : ''}</span>
          </div>
        </div>
        <div className="ctf-countdown-room"><span className="ctf-countdown-dot" aria-hidden="true" />
          <span>{roomName || 'Network CTF'}</span><b>{code}</b>
        </div>
        <p className="ctf-countdown-footer">{missionCount} {tr('ภารกิจ', 'MISSIONS')} <span>·</span> {tr('เตรียม Packet Tracer ให้พร้อม', 'GET YOUR PACKET TRACER READY')}</p>
      </div>
    </section>, document.body,
  );
}
