import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLearningSummary, buildMissionSummary } from '../src/pages/dashboardModel.ts';

const modules = [{ id: '01' }, { id: '02' }, { id: '03' }];
const mission = (id, status, order_index = id) => ({ id, status, order_index, completionPercentage: 50 });

test('new learners retain zero progress and receive the first real module', () => {
  const summary = buildLearningSummary(modules, []);
  assert.equal(summary.completed, 0);
  assert.equal(summary.percent, 0);
  assert.equal(summary.next.module.id, '01');
  assert.equal(summary.allComplete, false);
});
test('saved in-progress learning takes precedence over earlier unstarted modules', () => {
  const summary = buildLearningSummary(modules, [{ moduleId: '03', status: 'in_progress', progressPercent: 60 }]);
  assert.equal(summary.next.module.id, '03');
  assert.equal(summary.percent, 20);
});
test('unknown module records do not inflate curriculum totals and percentages are bounded', () => {
  const summary = buildLearningSummary(modules, [
    { moduleId: '01', status: 'completed', progressPercent: 100 },
    { moduleId: '02', status: 'in_progress', progressPercent: 120 },
    { moduleId: '03', status: 'in_progress', progressPercent: -40 },
    { moduleId: 'old-module', status: 'completed', progressPercent: 100 },
  ]);
  assert.equal(summary.completed, 1);
  assert.equal(summary.percent, 67);
  assert.deepEqual(summary.progress.map(row => row.percent), [100, 100, 0]);
});
test('completed curriculum offers review and no fabricated next module', () => {
  const summary = buildLearningSummary(modules, modules.map(({ id }) => ({ moduleId: id, status: 'completed', progressPercent: 100 })));
  assert.equal(summary.allComplete, true);
  assert.equal(summary.percent, 100);
  assert.equal(summary.next.module.id, '01');
  assert.equal(buildLearningSummary([], []).next, null);
});
test('mission selection prioritizes actual in-progress status without displaying fallback percentages', () => {
  const summary = buildMissionSummary([mission(4, 'locked'), mission(2, 'unlocked'), mission(9, 'in_progress'), mission(1, 'completed')]);
  assert.equal(summary.next.id, 9);
  assert.equal(summary.completed, 1);
  assert.deepEqual(summary.suggested.map(item => item.id), [2]);
  assert.equal('percent' in summary, false);
});
test('empty, locked and completed mission sets remain distinct', () => {
  assert.equal(buildMissionSummary([]).allComplete, false);
  const locked = buildMissionSummary([mission(10, 'locked')]);
  assert.equal(locked.next, null);
  assert.equal(locked.review, null);
  const completed = buildMissionSummary([mission(8, 'completed', 2), mission(5, 'completed', 1)]);
  assert.equal(completed.next, null);
  assert.equal(completed.allComplete, true);
  assert.equal(completed.review.id, 5);
});
