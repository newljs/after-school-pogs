// M07 幸运九宫格: 3x3 daily task sheet, first line of the day pays 1 coin, full sheet stamps.
import { shopDay } from '../../game-state.mjs';
import { ensureCampus, dailyOf, claimDaily } from '../core.mjs';

export const TASKS = [
  { id: 'm01', label: 'M01 90 秒内找齐 8 对' },
  { id: 'm02', label: 'M02 单局答对至少 6 题' },
  { id: 'm03', label: 'M03 单局至少 20 分' },
  { id: 'm04', label: 'M04 单局至少 10 分' },
  { id: 'p01', label: 'P01 亲自拍翻 1 次' },
  { id: 'm05', label: 'M05 对电脑单局赢至少 3 轮' },
  { id: 'm06', label: 'M06 单局答对至少 5 题' },
  { id: 'p04', label: 'P04 限次桌翻至少 4 张' },
  { id: 'b03', label: 'B03 亲自解出当天题' },
];
export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];
export const TASK_BY_ID = Object.fromEntries(TASKS.map((t, i) => [t.id, { ...t, index: i }]));

export function completedLines(tasks) {
  return LINES.filter(line => line.every(i => tasks.includes(TASKS[i].id)));
}
export function sheetOf(campus, day = shopDay()) {
  const d = dailyOf(campus, day);
  const done = TASKS.map(t => d.tasks.includes(t.id));
  const lines = completedLines(d.tasks);
  return {
    day: d.day, done, lines, lineClaimed: d.claimed.includes('line'),
    full: done.every(Boolean), fullClaimed: d.claimed.includes('full'),
    stamps: campus.records?.bingoStamps ?? 0,
    rewardPending: lines.length > 0 && !d.claimed.includes('line'),
  };
}
// Records a task completion. First completed line of the day pays 1 coin in the same write.
export function completeTask(save, taskId, day = shopDay()) {
  if (!TASK_BY_ID[taskId]) return { ok: false, reason: '未知任务' };
  const campus = ensureCampus(save, day);
  const d = dailyOf(campus, day);
  const added = !d.tasks.includes(taskId);
  if (added) d.tasks.push(taskId);
  const lines = completedLines(d.tasks);
  let coin = 0, firstLine = false;
  if (lines.length && claimDaily(campus, 'line', day)) {
    firstLine = true;
    coin = 1;
    save.coins = (save.coins ?? 0) + 1;
  }
  let stamp = false;
  if (d.tasks.length >= TASKS.length && claimDaily(campus, 'full', day)) {
    stamp = true;
    campus.records.bingoStamps = (campus.records.bingoStamps ?? 0) + 1;
  }
  return { ok: true, added, taskId, lines, firstLine, coin, stamp };
}
