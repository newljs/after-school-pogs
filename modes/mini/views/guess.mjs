// M02 猜卡王视图
import { createQuiz, answerQuestion, quizResult, betterQuiz, currentQuestion, FAST_MS, LIMIT_MS, QUIZ_ROUNDS } from '../guess.mjs';
import { completeTask } from '../bingo.mjs';

export async function mount(ctx) {
  ctx.title('猜卡王');
  ctx._openHelp = () => ctx.help.open(`<h2>猜卡王</h2>
    <p>一只圆形纸窗，窗下四条写着完整卡名的选项。每局 10 个不同目标：奇数题显示压暗的中心局部剪影，偶数题放大中心 40% 图案。</p>
    <p>每题 8 秒：前 4 秒答对 10 分；4 秒后纸窗揭开更大范围并提示阵营，答对 6 分；8 秒算超时，错误或超时 0 分。</p>
    <p>答案带 3 个不同中文名干扰项（优先同阵营）。答后展示完整卡面、名称和世界。单局答对至少 6 题点亮九宫格 M02 格。</p>`);
  let quiz = createQuiz(ctx.cards, Math.random);
  let stage = 'ask', qStart = performance.now(), raf = 0, last = null, hint = false, answeredMs = 0, asked = null;
  const card = id => ctx.card(id);
  function startTimer() {
    cancelAnimationFrame(raf); qStart = performance.now(); hint = false;
    const loop = () => {
      if (stage !== 'ask') return;
      const e = performance.now() - qStart;
      updateBar(e);
      if (e >= FAST_MS && !hint) { hint = true; render(); }
      if (e >= LIMIT_MS) { submit(-1, e); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  function updateBar(e) {
    const bar = ctx.root.querySelector('#guess-bar'), t = ctx.root.querySelector('#guess-time');
    if (bar) bar.style.width = Math.max(0, 100 - e / LIMIT_MS * 100).toFixed(1) + '%';
    if (t) t.textContent = Math.max(0, (LIMIT_MS - e) / 1000).toFixed(1) + ' 秒';
  }
  async function submit(choice, elapsed) {
    cancelAnimationFrame(raf);
    asked = currentFakeOrQ();
    const res = answerQuestion(quiz, choice, elapsed);
    if (!res.ok) return;
    answeredMs = elapsed;
    last = res;
    ctx.sfx(res.correct ? 'perfect' : res.timedOut ? 'land' : 'hit');
    stage = 'reveal';
    render();
    if (res.done) await finishAfterReveal();
  }
  async function finishAfterReveal() {
    const res = quizResult(quiz);
    const rec = ctx.save.campus.records.guess;
    const next = { correct: res.correct, score: res.score, ms: quiz.totalMs };
    const better = betterQuiz(rec, next);
    await ctx.tx(save => {
      if (better) save.campus.records.guess = next;
      if (res.correct >= 6) completeTask(save, 'm02');
      return true;
    });
  }
  const currentFakeOrQ = () => currentQuestion(quiz);
  function render() {
    const q = stage === 'reveal' || stage === 'done' ? (asked ?? quiz.questions[Math.max(0, quiz.index - 1)]) : currentQuestion(quiz);
    const rec = ctx.save.campus.records.guess;
    if (stage === 'done' || quiz.phase === 'done') {
      const res = quizResult(quiz);
      ctx.root.innerHTML = `<div class="head"><div><h2>猜卡王 · 答对 ${res.correct} / ${QUIZ_ROUNDS}</h2><p>总分 ${res.score} 分。${res.correct >= 6 ? '答对至少 6 题，九宫格 M02 已点亮。' : '答对 6 题以上可以点亮九宫格 M02 格。'}</p></div>
        <div class="record">${rec ? `最佳答对 ${rec.correct} / 10 · ${rec.score} 分` : ''}</div></div>
        <section class="panel">
          <ol class="duel-log full">${quiz.answers.map(a => `<li><div class="row between"><b class="gold">第 ${a.q} 题</b><span class="tag ${a.correct ? 'good' : 'bad'}">${a.correct ? '+' + a.points + ' 分' : a.timedOut ? '超时 0 分' : '答错 0 分'}</span></div>
            <div>正确答案：<b>${card(quiz.questions[a.q - 1].targetId).name}</b> · ${card(quiz.questions[a.q - 1].targetId).world}</div></li>`).join('')}</ol>
          <div class="row" style="margin-top:14px"><button class="arc-btn primary" data-act="again">再测一次</button><a class="arc-btn" href="#m07">看九宫格</a></div>
        </section>`;
      return;
    }
    if (stage === 'reveal') {
      const target = card(q.targetId);
      const chosenId = last && !last.timedOut && quiz.answers.at(-1)?.chosen !== null && quiz.answers.at(-1)?.chosen !== undefined ? q.options[quiz.answers.at(-1).chosen] : null;
      ctx.root.innerHTML = `<div class="head"><div><h2>第 ${q.number} / ${QUIZ_ROUNDS} 题</h2><p>${last?.correct ? '答对了！' : last?.timedOut ? '超时了。' : '答错了。'}正确答案是「${target.name}」。</p></div>
        <div class="record">当前 <b>${quiz.score}</b> 分 · 答对 ${quiz.correct} 题</div></div>
        <section class="panel cols narrow">
          <div class="rows center" style="align-items:center">
            <span class="pcard ring tier-${target.tier}" style="--sz:clamp(130px,24vw,200px)"><img src="${target.src}" alt="${target.name}"></span>
            <div><h3>${target.name}</h3><p class="soft">${target.tier} · ${target.stars} 星 · 攻 ${target.attack} / 防 ${target.defense}<br>${target.world} · ${target.faction}</p></div>
            ${chosenId && !last.correct ? `<p class="bad">你选的是「${card(chosenId).name}」</p>` : ''}
            <button class="arc-btn primary" data-act="next">${last?.done ? '看本局成绩' : '下一题 ›'}</button>
          </div>
          <div class="panel rows"><h3>本题选项</h3>${q.options.map((id, i) => `<div class="row between"><span>${String.fromCharCode(65 + i)}. ${card(id).name}</span>${id === q.targetId ? '<span class="tag good">正确</span>' : (quiz.answers.at(-1)?.chosen === i ? '<span class="tag bad">你选的</span>' : '')}</div>`).join('')}
            <p class="muted">${q.number % 2 === 1 ? '奇数题：中心剪影' : '偶数题：中心放大'} · 用时 ${(answeredMs / 1000).toFixed(1)} 秒</p></div>
        </section>`;
      return;
    }
    const t = card(q.targetId);
    ctx.root.innerHTML = `<div class="head"><div><h2>猜卡王 · 第 ${q.number} / ${QUIZ_ROUNDS} 题</h2><p>${q.mode === 'silhouette' ? '看中心剪影，猜是哪张卡。' : '看中心放大的 40% 图案，猜是哪张卡。'}${hint ? ` 提示：它是<b class="gold">${t.faction}</b>。` : ''}</p></div>
      <div class="record">得分 <b>${quiz.score}</b> · 答对 ${quiz.correct} 题</div></div>
      <div class="cols">
        <section class="panel rows" style="align-items:center">
          <div class="guess-window ${q.mode} ${hint ? 'hinted' : ''}" aria-label="圆形纸窗，${q.mode === 'silhouette' ? '中心剪影' : '中心放大'}">
            <img src="${t.src}" alt="" draggable="false">
            <span class="peek-line"></span>
          </div>
          <div class="row" style="width:100%;max-width:420px"><div class="progressbar grow"><i id="guess-bar" style="width:100%"></i></div><span class="timer" id="guess-time">8.0 秒</span></div>
          <p class="muted">前 4 秒答对 10 分；4 秒后纸窗会多露一点并提示阵营，答对 6 分。</p>
        </section>
        <aside class="panel rows">
          <h3>它是哪张卡？</h3>
          ${q.options.map((id, i) => `<button class="arc-btn choice" data-choice="${i}" style="text-align:left;padding:13px 15px"><b class="gold">${String.fromCharCode(65 + i)}</b>　${card(id).name}</button>`).join('')}
        </aside>
      </div>`;
  }
  ctx.root.addEventListener('click', event => {
    const opt = event.target.closest('[data-choice]');
    if (opt) { submit(Number(opt.dataset.choice), performance.now() - qStart); return; }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act === 'next') {
      if (quiz.phase === 'done') { stage = 'done'; render(); return; }
      stage = 'ask'; last = null; asked = null; hint = false; qStart = performance.now(); render(); startTimer();
    } else if (act === 'again') {
      quiz = createQuiz(ctx.cards, Math.random); stage = 'ask'; last = null; asked = null; hint = false; qStart = performance.now(); render(); startTimer();
    }
  });
  render(); startTimer();
  return () => cancelAnimationFrame(raf);
}
