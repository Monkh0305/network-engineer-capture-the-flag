import type { Mission } from '../types/index.ts';

export interface LearningProgressRow { moduleId: string; status: string; progressPercent: number }

export function buildLearningSummary<T extends { id: string }>(modules: T[], rows: LearningProgressRow[]) {
  const progress = modules.map(module => {
    const row = rows.find(item => item.moduleId === module.id);
    const percent = row?.status === 'completed' ? 100 : Math.max(0, Math.min(100, Number.isFinite(row?.progressPercent) ? row!.progressPercent : 0));
    return { module, status: row?.status || 'not_started', percent };
  });
  const next = progress.find(item => item.status === 'in_progress') || progress.find(item => item.status !== 'completed') || progress[0] || null;
  return {
    progress, next,
    completed: progress.filter(item => item.status === 'completed').length,
    percent: progress.length ? Math.round(progress.reduce((sum, item) => sum + item.percent, 0) / progress.length) : 0,
    allComplete: progress.length > 0 && progress.every(item => item.status === 'completed'),
  };
}

export function buildMissionSummary(missions: Mission[]) {
  const ordered = [...missions].sort((a, b) => a.order_index - b.order_index);
  const next = ordered.find(mission => mission.status === 'in_progress') || ordered.find(mission => mission.status === 'unlocked') || null;
  const completed = ordered.filter(mission => mission.status === 'completed');
  return {
    next, completed: completed.length, total: ordered.length,
    allComplete: ordered.length > 0 && completed.length === ordered.length,
    review: completed[0] || null,
    suggested: ordered.filter(mission => mission.status === 'unlocked' && mission.id !== next?.id).slice(0, 3),
  };
}
