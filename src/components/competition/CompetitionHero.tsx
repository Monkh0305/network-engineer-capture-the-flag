import React from 'react';
import { Monitor, Radio, Router, Network } from 'lucide-react';
import './CompetitionHero.css';

export function CompetitionHero({ language }: { language: 'th' | 'en' }) {
  const tr = (th: string, en: string) => language === 'th' ? th : en;
  return <header className="ctf-hero">
    <div className="ctf-hero-copy">
      <span className="ctf-hero-eyebrow"><Radio size={15} /> NETWORK CTF <span className="ctf-hero-divider" /> COMPETITION</span>
      <h1>{tr('แก้โจทย์เครือข่าย', 'Solve the network.')}<br /><span>{tr('ท้าทายไปด้วยกัน', 'Take on the challenge.')}</span></h1>
      <p>{tr('ลงสนามด้วย Cisco Packet Tracer วิเคราะห์ปัญหา ค้นหา Flag และพิสูจน์ทักษะเครือข่ายของคุณ', 'Compete with Cisco Packet Tracer. Investigate incidents, capture flags and put your network skills to the test.')}</p>
      <div className="ctf-hero-tags"><span>PACKET TRACER</span><span>{tr('แข่งขันกับผู้เล่นและ Bot', 'PLAYERS & BOTS')}</span><span>{tr('ผลคะแนนหลังจบเกม', 'FINAL SCOREBOARD')}</span></div>
    </div>
    <div className="ctf-hero-topology" aria-hidden="true">
      <div className="ctf-topology-heading"><span><i /> NETWORK LAB</span><small>01 / TOPOLOGY</small></div>
      <svg viewBox="0 0 420 265" fill="none">
        <defs><linearGradient id="ctf-topology-link" x1="0" y1="0" x2="0" y2="265" gradientUnits="userSpaceOnUse"><stop stopColor="#a3d65c" /><stop offset="1" stopColor="#526bae" /></linearGradient></defs>
        <g className="ctf-topology-links"><path d="M210 76V108M210 172V195H90V215M210 195H330V215" /></g>
        <circle cx="210" cy="94" r="3" fill="#b7e77b" /><circle cx="90" cy="195" r="3" fill="#b7e77b" /><circle cx="330" cy="195" r="3" fill="#b7e77b" />
        <rect x="136" y="12" width="148" height="64" rx="14" className="ctf-topology-device" />
        <Router x={152} y={30} size={28} color="#b7e77b" strokeWidth={1.6} /><text x="192" y="40" className="ctf-topology-label">Router</text><text x="192" y="57" className="ctf-topology-caption">GATEWAY</text>
        <rect x="116" y="108" width="188" height="64" rx="14" className="ctf-topology-core" />
        <Network x={134} y={126} size={28} color="#b7e77b" strokeWidth={1.6} /><text x="174" y="136" className="ctf-topology-label">Core Switch</text><text x="174" y="153" className="ctf-topology-caption">LOCAL NETWORK</text>
        <rect x="32" y="215" width="116" height="46" rx="12" className="ctf-topology-device" /><Monitor x={47} y={227} size={22} color="#a5b4fc" strokeWidth={1.6} /><text x="80" y="243" className="ctf-topology-label">PC 01</text>
        <rect x="272" y="215" width="116" height="46" rx="12" className="ctf-topology-device" /><Monitor x={287} y={227} size={22} color="#a5b4fc" strokeWidth={1.6} /><text x="320" y="243" className="ctf-topology-label">PC 02</text>
      </svg>
    </div>
  </header>;
}
