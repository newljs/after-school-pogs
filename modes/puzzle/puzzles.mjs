// B03 每日残局: seven fixed puzzles from the handbook (§18). Day 1..7 = Monday..Sunday.
export const CELL_LABELS = ['左前', '中前', '右前', '左后', '中后', '右后'];
export const LANE_LABELS = ['左路', '中路', '右路'];

export const PUZZLES = [
  {
    day: 1, title: '保住中线', question: '只许盖一张，你守哪路？',
    ours: ['table-02', 'table-07', 'small-classic-01', 'peashooter'],
    theirs: ['z-3', 'p-9', 'sunflower', 'p-27'],
    action: { type: 'trap', trap: 'p-6' }, answer: { type: 'trap', trap: 'p-6', lane: 1 },
    expectBeats: 6, expectSurvivors: [['small-classic-01', 7], ['peashooter', 2]],
    hint: '比较两路首击',
  },
  {
    day: 2, title: '反伤机会', question: '只许盖一张，你守哪路？',
    ours: ['table-07', 'z-20', 'z-28', 'z-2'],
    theirs: ['p-27', 'p-29', 'table-07', 'peashooter'],
    action: { type: 'trap', trap: 'p-4' }, answer: { type: 'trap', trap: 'p-4', lane: 0 },
    expectBeats: 7, expectSurvivors: [['z-28', 16]],
    hint: '看反伤能让谁提前退场',
  },
  {
    day: 3, title: '差一口气', question: '只许盖一张，你守哪路？',
    ours: ['z-20', 'z-212', 'peashooter', 'z-4'],
    theirs: ['z-20', 'z-212', 'small-classic-01', 'peashooter'],
    action: { type: 'trap', trap: 'p-10' }, answer: { type: 'trap', trap: 'p-10', lane: 0 },
    expectBeats: 5, expectSurvivors: [['peashooter', 1]],
    hint: '哪一路先打到后排',
  },
  {
    day: 4, title: '被集火了', question: '只许盖一张，你守哪路？',
    ours: ['z-3', 'p-9', 'peashooter', 'z-4'],
    theirs: ['z-3', 'z-212', 'small-classic-01', 'p-27'],
    action: { type: 'trap', trap: 'p-11' }, answer: { type: 'trap', trap: 'p-11', lane: 1 },
    expectBeats: 5, expectSurvivors: [['peashooter', 5]],
    hint: '看同拍攻击线',
  },
  {
    day: 5, title: '撑过第二拍', question: '只许盖一张，你守哪路？',
    ours: ['z-20', 'z-1', 'z-28', 'small-classic-01'],
    theirs: ['p-23', 'z-212', 'table-07', 'p-19'],
    action: { type: 'trap', trap: 'p-15' }, answer: { type: 'trap', trap: 'p-15', lane: 1 },
    expectBeats: 4, expectSurvivors: [['z-28', 22]],
    hint: '看第二拍敌人还剩多少攻击',
  },
  {
    day: 6, title: '拆盾次序', question: '只许盖一张，你守哪路？',
    ours: ['z-3', 'z-212', 'peashooter', 'p-9'],
    theirs: ['p-29', 'z-4', 'z-20', 'p-19'],
    action: { type: 'trap', trap: 'table-09' }, answer: { type: 'trap', trap: 'table-09', lane: 1 },
    expectBeats: 4, expectSurvivors: [['z-212', 3], ['peashooter', 5], ['p-9', 17]],
    hint: '先看两列护盾',
  },
  {
    day: 7, title: '谁站前排', question: '只许换两个格位，你换哪两格？',
    ours: ['peashooter', 'z-1', 'z-3', 'z-4'],
    theirs: ['z-20', 'z-3', 'p-27', 'z-2'],
    action: { type: 'swap' }, answer: { type: 'swap', a: 0, b: 3 },
    expectBeats: 7, expectSurvivors: [['peashooter', 7]],
    hint: '检查守卫和射手的位置',
  },
];
export const puzzleForDay = day => PUZZLES[(day - 1) % 7];
// Local weekday: Monday = 1 ... Sunday = 7.
export function puzzleDay(date = new Date()) {
  const d = date.getDay();
  return d === 0 ? 7 : d;
}
