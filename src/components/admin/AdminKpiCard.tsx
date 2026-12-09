import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface AdminKpiCardProps {
  label: string;
  value: string;
  note: string;
  icon: LucideIcon;
  tone: 'cyan' | 'blue' | 'violet' | 'emerald' | 'amber' | 'rose';
}

export const AdminKpiCard: React.FC<AdminKpiCardProps> = ({ label, value, note, icon: Icon, tone }) => (
  <article className={`admin-kpi admin-kpi-${tone} group relative min-h-44 overflow-hidden rounded-2xl border p-5 shadow-xl transition duration-200 hover:-translate-y-1`}>
    <div className="admin-kpi-glow absolute -right-10 -top-12 h-32 w-32 rounded-full blur-3xl" />
    <div className="relative flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="admin-kpi-label text-sm font-semibold">{label}</p>
        <p className="admin-kpi-value mt-4 break-words font-mono text-3xl font-black tracking-tight sm:text-[2rem]">{value}</p>
      </div>
      <div className="admin-kpi-icon grid h-11 w-11 shrink-0 place-items-center rounded-xl border">
        <Icon className="h-5 w-5" />
      </div>
    </div>
    <p className="admin-kpi-note relative mt-4 text-xs leading-5">{note}</p>
  </article>
);
