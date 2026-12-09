import React from 'react';

const palettes: Record<string, { nodes: string[]; links: string[] }> = {
  physical: { nodes: ['PC', 'SWITCH', 'ROUTER', 'INTERNET'], links: ['Ethernet', 'Uplink', 'WAN'] },
  ipv4: { nodes: ['192.168.10.25', '/24', 'GATEWAY', 'REMOTE'], links: ['Host', 'Prefix', 'Route'] },
  vlan: { nodes: ['VLAN 10', 'SWITCH A', 'SWITCH B', 'VLAN 20'], links: ['Access', '802.1Q Trunk', 'Access'] },
  routing: { nodes: ['LAN A', 'ROUTER A', 'ROUTER B', 'LAN B'], links: ['10.0.1.0/24', 'OSPF AREA 0', '10.0.2.0/24'] },
  'static-routing': { nodes: ['LAN A', 'R1', 'R2', 'IPv6 LAN'], links: ['192.168.1.0/24', '10.0.0.0/30', '2001:DB8:2::/64'] },
  services: { nodes: ['CLIENT', 'DHCP', 'DNS', 'SERVER'], links: ['DORA', 'Query', 'Answer'] },
  troubleshooting: { nodes: ['PHYSICAL', 'IP', 'VLAN', 'ROUTING'], links: ['Verify', 'Isolate', 'Test'] },
};

export const LearningDiagram: React.FC<{ type: string; language: 'th' | 'en' }> = ({ type, language }) => {
  const data = palettes[type] || palettes.physical;
  const aria = language === 'th' ? `แผนภาพแนวคิด ${type}` : `${type} concept diagram`;
  return (
    <figure>
      <svg viewBox="0 0 760 220" role="img" aria-label={aria} className="h-auto w-full rounded-xl border border-slate-700 bg-[#08111b]">
        <defs><linearGradient id={`g-${type}`} x1="0" x2="1"><stop stopColor="#00c2ff"/><stop offset="1" stopColor="#8b5cf6"/></linearGradient></defs>
        <rect width="760" height="220" rx="16" fill="#08111b" />
        <path d="M110 110H650" stroke="#334155" strokeWidth="8" strokeLinecap="round" />
        {data.links.map((label, i) => <text key={label} x={205 + i * 180} y="88" fill="#94a3b8" textAnchor="middle" fontSize="13">{label}</text>)}
        {data.nodes.map((label, i) => {
          const x = 80 + i * 180;
          return <g key={label}><rect x={x - 60} y="105" width="120" height="64" rx="12" fill="#111f2d" stroke={`url(#g-${type})`} strokeWidth="2"/><circle cx={x} cy="105" r="7" fill="#22d3ee"/><text x={x} y="143" fill="#f8fafc" textAnchor="middle" fontSize="14" fontWeight="700">{label}</text></g>;
        })}
        <text x="24" y="32" fill="#64748b" fontSize="12">NETWORK CTF • ORIGINAL REACT/SVG</text>
      </svg>
      <figcaption className="mt-2 text-center text-xs text-slate-500">{language === 'th' ? 'ภาพประกอบจัดทำขึ้นสำหรับระบบ Network CTF' : 'Illustration created for the Network CTF system'}</figcaption>
    </figure>
  );
};
