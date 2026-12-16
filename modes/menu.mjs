// 课间玩法总览（无校园底图时的入口骨架）
import { SEALS } from './achievements/rules.mjs';
import { sheetOf, TASKS } from './mini/bingo.mjs';

const GROUPS = [
  { title: '卡册与收藏', items: [
    { id: 'c06', name: '卡册成就馆', desc: '集套、盖章、换卡册外观；已得的纪念章不会收回。' },
    { id: 'c05', name: '重复卡工坊', desc: '5 张经典换 1 张稀有、制闪卡、拆碎片，再用碎片补缺卡。' },
  ] },
  { title: '拍卡场', items: [
    { id: 'p04', name: '叠卡大挑战', desc: '赢卡桌 / 限次挑战 / 百卡挑战，一拍看清翻了几张。' },
    { id: 'p05', name: '同桌双人', desc: '一台设备轮流拍，借卡记分，三局两胜还带加赛。' },
  ] },
  { title: '乱斗新玩法', items: [
    { id: 'b03', name: '每日残局', desc: '每天一道一步解题：只许盖一张，你守哪路？' },
    { id: 'b04', name: '圆卡攻防决斗', desc: '用印刷攻防配五张卡，猜对手这一轮出什么动作。' },
    { id: 'b05', name: '一包定胜负', desc: '两包由摊主借出，拆完就用这五张打。不碰真实商店。' },
  ] },
  { title: '课间小游戏', items: [
    { id: 'm01', name: '翻翻乐', desc: '4×4 圆卡，两秒明牌，90 秒内找齐 8 对。' },
    { id: 'm02', name: '猜卡王', desc: '看局部剪影或中心放大图，从四个名字里猜卡。' },
    { id: 'm03', name: '圆卡弹射', desc: '向后拖再松手，把圆卡送进三环粉笔圈。' },
    { id: 'm04', name: '圆卡保龄球', desc: '六张竖卡三排摆，撞倒越多越好，一发全倒有奖。' },
    { id: 'm05', name: '抢拍大战', desc: '看到「拍！」再出手，比电脑快才得分，抢跑算输。' },
    { id: 'm06', name: '真假圆卡', desc: '三张同 ID 圆卡的标签里，找出改了一个字段的那张。' },
    { id: 'm07', name: '幸运九宫格', desc: '今天的九格任务纸，连成一条线就领 1 枚零花钱。' },
  ] },
];
export const MODE_NAMES = Object.fromEntries(GROUPS.flatMap(g => g.items.map(it => [it.id, it.name])));

function noteFor(id, save, ctx) {
  const rec = save.campus?.records ?? {};
  switch (id) {
    case 'c05': return '碎片 ◆ ' + (save.campus?.wallet?.shards ?? 0) + ' · 已制闪 ' + (save.campus?.foil?.length ?? 0) + ' 张';
    case 'c06': return '已解锁 ' + (save.campus?.unlocks?.length ?? 0) + ' / ' + SEALS.length + ' 枚';
    case 'p04': {
      const s = rec.stack;
      if (!s) return '还没打过';
      return (s.timedBest ? '限次 ' + s.timedBest.flipped + ' 张/' + s.timedBest.shots + ' 拍' : '限次 未玩') +
        (s.hundredBest ? ' · 百卡 ' + s.hundredBest.flipped + ' 张' : '');
    }
    case 'p05': return rec.twop ? `已打 ${rec.twop.played} 局 · 甲胜 ${rec.twop.aWins} / 乙胜 ${rec.twop.bWins} / 平 ${rec.twop.draws}` : '还没和同桌拍过';
    case 'b03': {
      const d = save.campus?.daily;
      const solvedToday = d ? d.claimed?.includes('b03') : false;
      return (rec.puzzle?.solvedDays ? '已解出 ' + rec.puzzle.solvedDays + ' 天' : '还没解出') + (solvedToday ? ' · 今日已领碎片' : '');
    }
    case 'b04': return rec.duel ? `胜 ${rec.duel.wins} 平 ${rec.duel.draws} 负 ${rec.duel.losses} · 最佳连胜 ${rec.duel.bestStreak ?? 0}` : '还没决斗过';
    case 'b05': return rec.packDuel ? `已拆打 ${rec.packDuel.played} 局 · 胜 ${rec.packDuel.wins}` : '还没试过手气';
    case 'm01': return rec.memory?.win ? `最佳 ${rec.memory.moves} 次 · ${(rec.memory.ms / 1000).toFixed(1)} 秒` : '还没找齐过';
    case 'm02': return rec.guess ? `最佳答对 ${rec.guess.correct} / 10` : '还没测过眼力';
    case 'm03': return rec.sling ? `最高 ${rec.sling.score} / 50 分` : '还没弹过';
    case 'm04': return rec.bowling ? `最高 ${rec.bowling.score} / 24 分` : '还没滚过';
    case 'm05': return rec.reaction ? `赢 ${rec.reaction.wins} 局 · 有效中位 ${rec.reaction.median ?? '—'} ms` : '还没抢过拍';
    case 'm06': return rec.fake ? `最佳答对 ${rec.fake.correct} / 8` : '还没验过卡';
    case 'm07': {
      const sheet = sheetOf(save.campus);
      const done = sheet.done.filter(Boolean).length;
      return `今日 ${done} / ${TASKS.length} 格 · 纪念章 ${sheet.stamps}` + (sheet.rewardPending ? ' · 首线奖励待领' : '');
    }
    default: return '';
  }
}

export async function mount(ctx) {
  ctx.title('课间玩法');
  ctx._openHelp = () => ctx.help.open(`<h2>课间玩法</h2>
    <p>这里都是不消耗真实卡册的玩法：工坊与成就会用到你的库存，叠卡赢卡桌和卡册共享真实副本，其余都用借卡。</p>
    <p>每格都从入口玩到结算再返回：结果、依据、得失都在结算里列清楚。碎片只进工坊，九宫格印章只记任务。</p>
    <p>全部免费、无需联网；进度与主站保存在同一份本机存档里。</p>
    <p><span class="kbd">方向键</span> 移动焦点 · <span class="kbd">回车</span> 确认 · <span class="kbd">Esc</span> 返回</p>`);
  ctx.onEscape(() => { ctx.go(''); });
  const render = () => {
    const save = ctx.save;
    ctx.root.innerHTML = `
      <div class="head"><div><h2>课间玩法</h2><p>放学铃响之后的十四个去处：不花零花钱，输了也不丢卡（工坊与赢卡桌除外，会写清楚）。</p></div>
        <div class="record">零花钱 <b>${save.coins}</b> · 碎片 <b>${(save.campus?.wallet?.shards ?? 0)}</b> · 纪念章 <b>${save.campus?.records?.bingoStamps ?? 0}</b></div></div>
      ${GROUPS.map(group => `
        <div class="section-title">${group.title}</div>
        <div class="tiles">${group.items.map(item => `
          <a class="tile" href="#${item.id}">
            <h3>${item.name}<span class="code">${item.id.toUpperCase()}</span></h3>
            <p>${item.desc}</p>
            <div class="note">${noteFor(item.id, save, ctx)}</div>
          </a>`).join('')}</div>`).join('')}
      <p class="footnote">卡册心愿单在「卡册 → 点开缺卡」里；拍卡场原有练习与赢卡场照旧在「拍卡场」。</p>`;
  };
  render();
  const unlisten = ctx.store.listen(() => render());
  return () => unlisten();
}
export { GROUPS };
