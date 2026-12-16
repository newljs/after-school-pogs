// M06 真假圆卡视图
import { createFakeTest, answerFake, fakeResult, betterFake, currentFake, FAKE_ROUNDS, ANSWER_MS } from '../fakecard.mjs';
import { completeTask } from '../bingo.mjs';

const FIELDS = [['stars', '星级'], ['attack', '攻击'], ['defense', '防御']];

export async function mount(ctx) {
  ctx.title('真假圆卡');
  ctx._openHelp = () => ctx.help.open(`<h2>真假圆卡</h2>
    <p>上部一张真卡放在检验灯下，下部三张同 ID 样卡，各贴一张标签写着「星级 / 攻击 / 防御」。</p>
    <p>每局 8 题，每题有效作答 10 秒：两张标签完全正确，一张只改了一个字段——星级换成相邻的另一档，或攻击/防御加 1000（超过 99999 时减 1000）。找出贴错标签的那张卡。不修改原文件、卡池或真实库存。</p>
    <p>答对 +1，错误或超时 0，满分 8。最佳纪录先比正确数，再比总有效用时。单局答对至少 5 题点亮九宫格 M06 格。</p>`);
  let test = createFakeTest(ctx.cards, Math.random);
  let stage = 'ask', qStart = performance.now(), raf = 0, last = null, zoom = false, asked = null;
  const card = id => ctx.card(id);
  function loop() {
    if (stage !== 'ask') return;
    const e = performance.now() - qStart;
    const bar = ctx.root.querySelector('#fake-bar'), t = ctx.root.querySelector('#fake-time');
    if (bar) bar.style.width = Math.max(0, 100 - e / ANSWER_MS * 100).toFixed(1) + '%';
    if (t) t.textContent = Math.max(0, (ANSWER_MS - e) / 1000).toFixed(1) + ' 秒';
    if (e >= ANSWER_MS) { submit(-1, e); return; }
    raf = requestAnimationFrame(loop);
  }
  async function submit(choice, elapsed) {
    cancelAnimationFrame(raf);
    asked = currentFake(test);
    const res = answerFake(test, choice, elapsed);
    if (!res.ok) return;
    last = res; stage = 'reveal'; ctx.sfx(res.correct ? 'perfect' : res.timedOut ? 'land' : 'hit');
    render();
    if (res.done) {
      const result = fakeResult(test);
      const rec = ctx.save.campus.records.fake;
      const next = { correct: result.correct, ms: test.totalMs };
      const better = betterFake(rec, next);
      await ctx.tx(save => {
        if (better) save.campus.records.fake = next;
        if (result.correct >= 5) completeTask(save, 'm06');
        return true;
      });
    }
  }
  function render() {
    if (stage === 'done' || test.phase === 'done') {
      const res = fakeResult(test);
      const rec = ctx.save.campus.records.fake;
      ctx.root.innerHTML = `<div class="head"><div><h2>真假圆卡 · 答对 ${res.correct} / ${FAKE_ROUNDS}</h2><p>${res.correct >= 5 ? '答对至少 5 题，九宫格 M06 已点亮。' : '答对 5 题以上可以点亮九宫格 M06 格。'}</p></div>
        <div class="record">${rec ? `最佳答对 ${rec.correct} / 8 · 用时 ${(rec.ms / 1000).toFixed(1)} 秒` : ''}</div></div>
        <section class="panel">
          <ol class="duel-log full">${test.questions.map((q, i) => { const a = test.answers[i]; return `<li><div class="row between"><b class="gold">第 ${q.number} 题 · ${card(q.targetId).name}</b><span class="tag ${a?.correct ? 'good' : 'bad'}">${a?.correct ? '答对 +1' : a?.chosen === null ? '超时' : '答错'}</span></div><div>改错的字段：${FIELDS.find(f => f[0] === q.field)[1]} · 错的那张在第 ${q.wrongIndex + 1} 张</div></li>`; }).join('')}</ol>
          <div class="row" style="margin-top:14px"><button class="arc-btn primary" data-act="again">再来一局</button><a class="arc-btn" href="#m07">看九宫格</a></div>
        </section>`;
      return;
    }
    const q = stage === 'reveal' ? (asked ?? test.questions[Math.max(0, test.index - 1)]) : currentFake(test);
    const target = card(q.targetId);
    if (stage === 'reveal') {
      const correct = last.correct;
      ctx.root.innerHTML = `<div class="head"><div><h2>第 ${q.number} / ${FAKE_ROUNDS} 题 · ${correct ? '答对了！' : last.timedOut ? '超时了' : '答错了'}</h2><p>这张「${target.name}」的标签里，第 ${q.wrongIndex + 1} 张的<b>${FIELDS.find(f => f[0] === q.field)[1]}</b>被改过。</p></div>
        <div class="record">答对 <b>${test.correct}</b> 题</div></div>
        <section class="panel">
          <div class="row" style="justify-content:center;gap:18px;flex-wrap:wrap;margin-bottom:10px">
            <div class="rows center"><span class="pcard ring tier-${target.tier}" style="--sz:108px"><img src="${target.src}" alt=""></span><small class="soft">真卡</small></div>
          </div>
          <div class="fake-row">${q.labels.map((label, i) => `<div class="fake-card ${i === q.wrongIndex ? 'wrong' : ''}">
            <img class="ci" src="${target.src}" alt="" style="--sz:64px">
            ${FIELDS.map(([key, name]) => {
              const bad = i === q.wrongIndex && key === q.field;
              const wasChosenWrong = i === q.wrongIndex && last.chosen === i;
              return `<div class="fake-field ${bad ? 'bad-field' : ''}"><small>${name}</small><b>${label[key]}</b>${bad ? `<em class="good">正确：${q.truth[key]}</em>` : ''}</div>`;
            }).join('')}
            <span class="tag ${i === q.wrongIndex ? 'bad' : 'good'}">${i === q.wrongIndex ? '贴错了' : '标签正确'}</span>
          </div>`).join('')}</div>
          <div class="row" style="justify-content:center;margin-top:12px"><button class="arc-btn primary" data-act="next">${last.done ? '看本局成绩' : '下一题 ›'}</button></div>
        </section>`;
      return;
    }
    const miss = test.answers.length;
    ctx.root.innerHTML = `<div class="head"><div><h2>真假圆卡 · 第 ${q.number} / ${FAKE_ROUNDS} 题</h2><p>找出标签贴错的那张圆卡：只有它有一个字段不对。</p></div>
      <div class="record">答对 <b>${test.correct}</b> 题 · 用时 ${(test.totalMs / 1000).toFixed(1)} 秒</div></div>
      <section class="panel rows">
        <div class="row between"><span class="muted">检验灯下的真卡</span><span class="row"><div class="progressbar" style="width:160px"><i id="fake-bar" style="width:100%"></i></div><span class="timer" id="fake-time">10.0 秒</span></span></div>
        <div class="row" style="justify-content:center"><div class="lamp"><span class="pcard ring tier-${target.tier}" style="--sz:clamp(104px,20vw,150px)"><img src="${target.src}" alt="真卡 ${target.name}"></span>
          <div class="lamp-label"><b>${target.name}</b><span>★${target.stars} · 攻 ${target.attack} · 防 ${target.defense}</span></div></div></div>
        <p class="muted center">下面是三张同 ID 的样卡，各贴了一张手写标签。哪一张至少有一项写错了？</p>
        ${zoom ? '' : `<div class="fake-row">${q.labels.map((label, i) => `<button class="fake-card" data-pick="${i}" ${last ? 'disabled' : ''}>
          <img class="ci" src="${target.src}" alt="" style="--sz:64px">
          ${FIELDS.map(([key, name]) => `<div class="fake-field"><small>${name}</small><b>${label[key]}</b></div>`).join('')}
          <span class="tag">选这张</span>
        </button>`).join('')}</div>`}
        <div class="row center" style="justify-content:center"><button class="arc-btn ghost small" data-act="zoom">${zoom ? '收起放大镜' : '🔍 放大看真卡'}</button></div>
        ${zoom ? `<div class="banner"><div class="row" style="justify-content:center"><span class="pcard ring tier-${target.tier}" style="--sz:min(60vw,300px)"><img src="${target.src}" alt=""></span></div><p class="muted center">放大查看中——原图和答案暂时遮住。</p></div>` : ''}
      </section>`;
  }
  ctx.root.addEventListener('click', event => {
    const pick = event.target.closest('[data-pick]');
    if (pick && !pick.disabled) { submit(Number(pick.dataset.pick), performance.now() - qStart); return; }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'next') {
      if (test.phase === 'done') { stage = 'done'; render(); return; }
      stage = 'ask'; last = null; asked = null; zoom = false; qStart = performance.now(); render(); raf = requestAnimationFrame(loop);
    } else if (act === 'again') {
      test = createFakeTest(ctx.cards, Math.random); stage = 'ask'; last = null; asked = null; zoom = false; qStart = performance.now(); render(); raf = requestAnimationFrame(loop);
    } else if (act === 'zoom') { zoom = !zoom; render(); }
  });
  render(); raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}
