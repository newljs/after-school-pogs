// M07 幸运九宫格视图
import { TASKS, LINES, sheetOf } from '../bingo.mjs';
import { shopDay } from '../../../game-state.mjs';

const LINKS = {
  m01: '#m01', m02: '#m02', m03: '#m03', m04: '#m04', m05: '#m05', m06: '#m06', m07: '#m07',
  p04: '#p04', b03: '#b03', p01: 'index.html#arena',
};
const DETAIL = {
  m01: '翻翻乐', m02: '猜卡王', m03: '圆卡弹射', m04: '圆卡保龄球',
  p01: '借卡练习', m05: '抢拍大战', m06: '真假圆卡', p04: '叠卡 · 限次桌', b03: '每日残局',
};

export async function mount(ctx) {
  ctx.title('幸运九宫格');
  ctx._openHelp = () => ctx.help.open(`<h2>幸运九宫格</h2>
    <p>每天荣誉墙贴一张 3×3 集章纸，日期写左上。九格固定摆放，点未完成格直达对应模式；全部免费可完成，无卡无币也能玩。</p>
    <p>首个横、竖、对角任一三连，在触发玩法结算那次自动 +1 枚零花钱（只发一次，已领显示「首线奖励已收到」）。</p>
    <p>满九格额外盖一枚当日纪念章，累计纪念章数，不再加币。次日清空九格，已有的外观与最佳纪录不丢。</p>`);
  const dateText = d => { const s = String(d); return `${s.slice(0, 4)} 年 ${Number(s.slice(4, 6))} 月 ${Number(s.slice(6, 8))} 日`; };
  function render() {
    const save = ctx.save;
    const sheet = sheetOf(save.campus);
    const today = shopDay();
    const lineSet = new Set(sheet.lines.flat());
    const note = sheet.full ? '今日九格已集满，纪念章已盖。' : sheet.lineClaimed ? '首线奖励已收到，再连成线也不重复发。' : sheet.lines.length ? '已连成线，奖励已自动发放。' : '今天再连 1 条线就有 1 枚零花钱。';
    ctx.root.innerHTML = `
      <div class="head"><div><h2>幸运九宫格</h2><p>${dateText(today)} · ${note}</p></div>
        <div class="record">今日 ${sheet.done.filter(Boolean).length} / 9 格 · 纪念章 <b>${sheet.stamps}</b> 枚 · 零花钱 <b>${save.coins}</b></div></div>
      <div class="cols">
        <section class="panel bingo-paper">
          <div class="bingo-head"><span>${dateText(today)}</span><span>${sheet.lineClaimed ? '首线奖励已收到' : '再连 1 条线 → 零花钱 +1'}</span></div>
          <div class="bingo-grid">
            ${TASKS.map((t, i) => {
              const done = sheet.done[i];
              const inLine = lineSet.has(i);
              const target = LINKS[t.id];
              const inner = `<span class="bingo-idx">${t.id.toUpperCase()}</span>
                <b>${t.label.split(' ').slice(1).join(' ')}</b>
                <small>${DETAIL[t.id]}</small>
                ${done ? '<i class="bingo-stamp" aria-hidden="true">已完成</i>' : '<span class="bingo-go">去完成 ›</span>'}`;
              return done
                ? `<div class="bingo-cell done ${inLine ? 'line' : ''}">${inner}</div>`
                : `<a class="bingo-cell ${inLine ? 'line' : ''}" href="${target}" data-cell="${t.id}">${inner}</a>`;
            }).join('')}
          </div>
          <p class="muted" style="margin-top:10px">点任意未完成格直达对应玩法。九格全部完成可领取当日纪念章（自动盖）。</p>
        </section>
        <aside class="rows">
          <section class="panel rows">
            <h3>今日进度</h3>
            <div class="stat-row"><div class="stat"><b>${sheet.done.filter(Boolean).length}/9</b><small>完成格数</small></div><div class="stat"><b>${sheet.lines.length}</b><small>连线数</small></div></div>
            <p class="muted">${sheet.rewardPending ? '有一条线已经连成，奖励将在下次结算写入。' : sheet.lineClaimed ? '今天的首线奖励已领：零花钱 +1。' : '还没有连线成功。'}</p>
            <hr class="divider">
            <p class="muted">纪念章是每日集满九格累计的本机纪录，不会消耗零花钱，也不影响卡册。</p>
          </section>
          <section class="panel">
            <h3>怎么算完成</h3>
            <p class="muted">各玩法结算时自动写入：比如翻翻乐 90 秒内找齐 8 对、猜卡王答对 6 题、圆卡弹射 20 分、保龄球 10 分、抢拍赢 3 轮、真假卡答对 5 题、限次叠卡翻 4 张、每日残局亲自解出。</p>
            <p class="muted">P01「亲自拍翻 1 次」在拍卡场练习里完成，点左上角回圆卡摊即可。</p>
          </section>
        </aside>
      </div>`;
  }
  render();
  const un = ctx.store.listen(() => render());
  return () => un();
}
