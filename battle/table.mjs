import {roles,traps,bonds,lanes,setup,rulesFor,buy,deploy,cover,prepare,battle,target,synergies} from './engine.mjs';
import {createGameAudio} from '../game-audio.mjs';
import {bindControls,focusSelector} from './controls.mjs';

import {startGame, nextRound, opening, fillBench, sell, valueOf, refreshPrice, reroll, settle, levels} from './match.mjs';
import {createStore, recordRound} from './save.mjs';
import {shopDay} from '../game-state.mjs';

const root = document.querySelector('#play');
const rules = document.querySelector('#rules');
const audio = createGameAudio();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let cards, back, initial = setup(), game = structuredClone(initial), history = [];
let pick = null, armed = null, panel = 'shop', sound = false, table = 1;
const badges=new Set();
const goals=['赢下本轮','留 3 币取胜','存活≥3张'];
let warnedRoll=false;
let run = null, pos = 0, playing = false, speed = 1, timer, toastTimer, previous, comparison, celebrated = false;
const sides = ['我方','对手'];
const team = i => sides[Number(i>=6)];
const name = id => cards[id].name;
const image = id => '<img draggable="false" alt="" src="'+(id ? cards[id].src : back)+'">';
const btn = (action,label,cl='',disabled=false) =>
  `<button data-act="${action}" class="${cl}" ${disabled?'disabled':''}>${label}</button>`;
const rankName = rank => ['','一阶','二阶','三阶'][rank];
const playingCount = () => game.slots.slice(0,6).filter(Boolean).length;
const covers = () => game.covers.slice(0,3);
const frame = () => run?.frames[pos-1];
const summary = r => ['战败','平局','胜利'][r.winner+1]+' · '+r.frames.length+' 拍'+
  (r.cost ? ' · '+(r.winner>0?'对手':'我方')+' −'+r.cost : '');
const note = (msg) => {
  const t = document.querySelector('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidden=true,2200);
};
const sheet=document.querySelector('#sheet');
const progress=document.querySelector('#progress');
let practice=location.hash==='#practice', profile, owned, store;
const limits=()=>rulesFor(game.round);
const currentLife=()=>practice?[18,17]:(run && pos!==run.frames.length ? game.records.at(-2)?.hp??[20,20] : game.hp);
const full=()=>playingCount()===limits().limit;
const fresh=()=>!practice && game.round===1 && !game.slots.some(Boolean) && game.coins===5;
const difficulty=()=>levels[game.level]?.label ?? '新手';
const stars=key=>'★'.repeat(levels[key].stars)+'☆'.repeat(4-levels[key].stars);
const outcome=g=>['整局落败','整局平局','整局胜利'][g.result+1];
const saveGame=()=>{
  if (practice) return;
  profile.game=game;
  store.save(profile);
};
function showSheet(title,body) {
  if (playing) review(pos);
  sheet.innerHTML='<div class="sheet-title"><h2 id="sheet-title">'+title+'</h2>'+btn('close','×','close')+'</div>'+body;
  if (!sheet.open) sheet.showModal();
}
function stopSheet() {if (sheet.open) sheet.close();}
function showStats() {
  const g=profile.game;
  const total=profile.wins+profile.losses+profile.draws;
  const report=g?.records.map((r,i)=>'<li><strong>第 '+(i+1)+' 轮</strong><b class="tone'+r.winner+'">'+['负','平','胜'][r.winner+1]+'</b><span>'+r.beats+' 拍</span><span>'+r.hp.join(' ∶ ')+'</span></li>').join('');
  const status= !g?'尚未开局':g.phase==='done'?outcome(g):'第 '+g.round+' 轮 · '+(g.phase==='prep'?'准备中':'已结算');
  showSheet('对战记录',`<div class="totals"><strong>${total}<small>对局</small></strong><strong>${profile.wins}<small>胜</small></strong><strong>${profile.draws}<small>平</small></strong><strong>${profile.losses}<small>负</small></strong></div>
    <p>${store.offline?'本次进度仅在当前页有效':profile.rewardDay===shopDay()?'今日首胜已领 · 零花钱 +1':'今日首次赢下整局，可得 1 枚零花钱'}</p>
    <h3>${status}</h3><ol class="scores">${report||'<p>完成一轮对战后，这里会显示双方体力。</p>'}</ol>
    ${practice?btn('mode','返回正式对战','primary'):game.phase==='done'?btn('another','再来一局','primary'):btn('retire','认输并结束本局','retire')}`);
}
function selectLevel() {
  const picks=Object.keys(levels).map(key=>{
    const cfg=levels[key];
    const tag=game.level===key?'<em>当前</em>':'';
    return btn('level-'+key,cfg.label+' <span class="stars">'+stars(key)+'</span>'+tag+
      '<small>'+cfg.note+'</small>','choice'+(game.level===key?' picked':''));
  }).join('');
  showSheet('选择对手 · 小明', '<p>双方都从 20 点体力开始，商店概率相同。难度越高，小明越会囤币、凑对升阶和读你的站位。</p>'+picks);
}
function showProgress() {
  document.querySelector('#mode').textContent=practice?'单轮练习':'九轮对战';
  document.querySelector('[data-act=mode]').textContent=practice?'正式局':'练习';
  if (practice) {progress.innerHTML='';return;}
  const alive=!(run && pos!==run.frames.length);
  const dots=Array.from({length:9},(_,i)=>{
    const r=game.records[i];
    const show=r && (alive || i+1!==game.round);
    return '<span class="'+(show?'mark'+r.winner:i+1===game.round?'now':'')+'">'+
      (show?['负','平','胜'][r.winner+1]:i+1)+'</span>';
  }).join('');
  progress.innerHTML=`<div class="track"><strong>第 ${game.round} 轮</strong><div class="dots">${dots}</div>
    <span class="saving">${store.offline?'仅本页有效':profile.rewardDay===shopDay() && alive?'今日首胜已领':'首胜 +1 零花钱'}</span>
    ${fresh()?btn('level',difficulty()+' ▾','level'):'<b>'+difficulty()+'</b>'}</div>`;
}
function enterFormal(newLevel,opener) {
  pause(); stopSheet(); practice=false; run=null; previous=null; history=[]; panel='shop'; clearPick();
  game=newLevel?startGame(cards,newLevel,opener?.openingSeed??opener?.seed):profile.game;
  if (opener) {
    game.hand=opener.hand;
    game.shop=opener.shop;
    game.seed=opener.seed;
    game.covers.splice(0,3,...opener.covers.slice(0,3));
  }
  if (!game) game=startGame(cards);
  if (game!==profile.game) saveGame();
  if (game.phase!=='prep') {
    run=battle(game,cards);
    pos=run.frames.length;
    celebrated=true;
    comparison=comparePlan();
  }
  draw();
}
function switchMode() {
  stopSheet();
  window.history.replaceState(null,'',practice?location.pathname+location.search:'#practice');
  if (practice) return enterFormal();
  practice=true;
  initial=setup();table=1;previous=null;restart();
}
function benchTools() {
  if (practice) return '';
  if (pick!==null) {
    const unit=game.slots[pick];
    return btn('sell','出售 +'+valueOf(unit),'sell',game.slots.filter(Boolean).length===1);
  }
  if (!full() && game.slots.slice(6).some(Boolean)) return btn('fill','补上场','fill');
  return '';
}
function goButton() {
  if (fresh()) return btn('opening','3 币开局','primary opening');
  if (!practice && !playingCount() && game.slots.some(Boolean)) return btn('fill','快速上场','primary');
  return btn('fight','开 战 <span>›</span>','primary',!playingCount());
}
function nextButton(end) {
  if (practice) return btn('edit','重新布阵','primary');
  if (!end) return btn('finish','看结果','primary');
  return game.phase==='done'?btn('another','再来一局','primary'):btn('continue','第 '+(game.round+1)+' 轮 ›','primary');
}
function practiceProgress() {
  if (!practice || table!==1) return '';
  return '<div class="milestones">'+goals.map((label,i)=>'<span class="'+(badges.has(i)?'achieved':'')+'">'+(badges.has(i)?'★ ':'☆ ')+label+'</span>').join('')+'</div>';
}
function ending() {
  if (practice) return practiceProgress();
  if (game.phase==='done') return '<div class="final"><strong>'+outcome(game)+'　'+game.hp.join(' ∶ ')+'</strong>'+
    '<small>'+(store.offline?'本局仅保留在当前页':game.rewarded?'今日首胜 · 零花钱 +1':game.result===1?'今日首胜奖励已领取':'已记录本局战绩')+'</small></div>';
  const next=rulesFor(game.round+1);
  return '<p class="upcoming">下轮 +'+next.income+' 战币'+(next.limit!==limits().limit?' · 可上 '+next.limit+' 张':'')+(next.traps!==limits().traps?' · 可盖 2 张':'')+'</p>';
}
function fight() {
  stopSheet();
  if (!practice && game.phase!=='prep') return;
  clearPick();
  run=practice?battle(game,cards):settle(game,cards);
  if (!run) return;
  if (!practice) {
    recordRound(profile,game);
    saveGame();
    history=[];
  }
  comparison=comparePlan(); pos=0; play();
}
function sellPicked() {
  stopSheet();
  if (pick===null || run || practice) return;
  commit(()=>sell(game,pick));
}
function officialAction(key) {
  if (key==='stats') showStats();
  else if (key==='close') stopSheet();
  else if (key==='mode') switchMode();
  else if (key==='level'||key==='another') selectLevel();
  else if (key.startsWith('level-') && levels[key.slice(6)]) {
    const level=key.slice(6);
    if (game.phase==='done') enterFormal(level);
    else if (fresh() && game.level!==level) enterFormal(level,game);
    else stopSheet();
  } else if (key==='retire') {
    showSheet('确认认输？','<p>本局记为一次负场，已收集的卡和零花钱不变。</p>'+btn('confirm-retire','认输并重新开始','retire'));
  } else if (key==='confirm-retire' && !practice && game.phase!=='done') {
    profile.losses++;enterFormal(game.level);
  } else if (key==='opening') commit(()=>opening(game));
  else if (key==='fill') commit(()=>fillBench(game));
  else if (key==='sell' && pick!==null) {
    const u=game.slots[pick];
    if (u.rank===1) sellPicked();
    else showSheet('出售'+rankName(u.rank)+name(u.id)+'？','<p>返还 '+valueOf(u)+' 枚战币。三张同名卡会合成。</p>'+btn('confirm-sell','确认出售','retire'));
  } else if (key==='confirm-sell') sellPicked();
  else if (key==='confirm-fight') fight();
  else if (key==='continue' && run && pos===run.frames.length && nextRound(game,cards)) {
    pause();run=null;panel='shop';history=[];clearPick();saveGame();draw();
    note('第 '+game.round+' 轮 · 到账 '+limits().income+' 战币 · 可上场 '+limits().limit+' 张');
  }
}

function info(id) {
  const [fee,job,attack,hp,text] = roles[id];
  return name(id)+' · '+job+' · '+attack+' 攻 '+hp+' 命 · '+text;
}
function stats(u) {
  return `<span class="num atk" title="攻击">${u.attack}</span><span class="num hp" title="生命">${u.hp}</span>`+
    (u.shield ? `<span class="num shield" title="护盾">+${u.shield}</span>` : '');
}
function piece(u) {
  return `<span class="disc rank${u.rank}">${image(u.id)}${stats(u)}${u.rank>1?'<span class="rank">'+rankName(u.rank)+'</span>':''}</span>`;
}
const spot = i => lanes[i%3]+(i%6<3?'前排':'后排');
function row(start,units,aim) {
  return '<div class="row">'+[start,start+1,start+2].map(i => {
    const u = units[i], live = u?.hp>0;
    const home = i<6;
    const desc = team(i)+spot(i)+(live?' '+name(u.id)+' '+rankName(u.rank)+' '+u.attack+'攻 '+u.hp+'命 '+u.shield+'盾':' 空位');
    const focus = !run && (pick===i?'selected':aim===i?'aimed':pick!==null && home?'drop':'');
    return `<button class="cell ${home?'home':'away'} ${focus||''}" data-cell="${i}"
      aria-label="${desc}" title="${live?desc+' · '+roles[u.id][4]:desc}">
      ${live?piece(u):'<span class="hole">'+(u?'退场':(i%6<3?'前排':'后排'))+'</span>'}
      ${live?'<span class="caption">'+name(u.id)+'</span>':''}</button>`;
  }).join('')+'</div>';
}
function laneBar(end) {
  return '<div class="lanes">'+lanes.map((label,i) => {
    const own = game.covers[i], other = game.covers[i+3], seen = frame()?.used[i+3] || end;
    const enemy = other ? '<span class="their '+(seen?'open':'')+'" title="'+(seen?name(other):'对手盖卡')+'">'+image(seen?other:null)+'</span>' : '';
    const text = own ? image(own)+'<span>'+name(own)+'</span>' : run ? '—' : '＋ 盖卡';
    return `<button data-lane="${i}" class="${armed?'ready':''} ${own?'filled':''} ${frame()?.used[i]?'spent':''}" aria-label="${label} ${own?name(own):'盖卡'}${other?' 对手有伏击':''}">
      <b>${label}</b>${enemy}<span class="trap">${text}</span></button>`;
  }).join('')+'</div>';
}
function board() {
  const {units:base,buffs} = prepare(game,cards);
  const units = frame()?.units || base;
  const aim = pick!==null && pick<6 ? target(units,pick)?.i : -1;
  const end = run && pos===run.frames.length;
  function bar(side) {
    const cost = practice && end && run.winner === (side?1:-1) ? run.cost : 0;
    const badges = buffs[side].map(k=>'<span title="'+bonds[k][1]+'">'+k+' '+bonds[k][0]+'</span>').join('');
    return `<div class="player ${side?'enemy':''}"><strong>${side?'对手 · 小明':'我方'}</strong><b>♥ ${currentLife()[side]-cost}</b>
      ${badges}<small>${side?'阵容锁定':run?'存活 '+units.slice(0,6).filter(u=>u?.hp>0).length:'上场 '+playingCount()+' / '+limits().limit}</small></div>`;
  }
  return `<section id="board" aria-label="三路战场">${bar(1)}${row(9,units,aim)}${row(6,units,aim)}
    ${laneBar(end)}${row(0,units,aim)}${row(3,units,aim)}${bar(0)}</section>`;
}
function bench() {
  return '<section class="bench"><strong>备战区</strong>'+game.slots.slice(6).map((u,j)=>
    `<button data-cell="${j+12}" class="${pick===6+j?'selected':''}" aria-label="备战区 ${j+1} ${u?name(u.id):'空位'}"
    title="${u?info(u.id):'备战区空位'}">${u?image(u.id)+(u.rank>1?'<small>'+rankName(u.rank)+'</small>':''):'＋'}</button>`).join('')+benchTools()+'</section>';
}
// Cells 6..11 belong to the opponent; bench buttons are 12..16.
const slotIndex = n => n>=12?n-6:n;
function shop() {
  const price=refreshPrice(game);
  const field=game.slots.slice(0,6);
  const active=synergies(field,cards);
  const items = game.shop.map((id,i) => {
    if (!id) return '<div class="offer sold">已买入</div>';
    const [cost,job,atk,hp] = roles[id];
    const pair = rank => game.slots.filter(u=>u?.id===id && u.rank===rank).length===2;
    const combo = pair(1) ? rankName(pair(2)?3:2) : '';
    const unlock = !combo && !full() ? synergies([...field,{id}],cards).filter(k=>!active.includes(k)) : [];
    const hint = unlock.length ? '上场激活'+unlock.join('、') : '';
    return `<button data-buy="${i}" class="offer ${combo?'combo':hint?'link-bond':''}" title="${info(id)}${hint?' · '+hint:''} · ${owned[id]?'已收藏':'借卡'}" ${game.coins<cost?'disabled':''}
      aria-label="购买${name(id)} ${cost}战币 ${hint}">${image(id)}<span><strong>${name(id)}</strong>${hint?'<em>＋'+unlock[0]+'</em>':''}<small>${combo?'升至'+combo:job+' · '+atk+'攻 '+hp+'命'}</small></span><b>${cost}</b></button>`;
  }).join('');
  return `<aside class="store"><h2>本轮商店 <b class="gold">◉ ${game.coins} 战币</b></h2><div class="offers">${items}</div>
    <div class="tools">${btn('roll','换一批 · '+price,'',game.coins<price || (!game.slots.some(Boolean) && game.coins<price+2))}${btn('undo','撤销','',!history.length)}</div>
    <p>${practice?'点卡购买，同名三张自动合成':'三张合成 · 换一批后不可撤销'}</p></aside>`;
}
function hand() {
  return `<aside class="hand"><h2>伏击卡 <small>已盖 ${covers().filter(Boolean).length} / ${limits().traps}</small></h2>
    <div class="traps">${game.hand.map(id=>{
      const lane = covers().indexOf(id);
      return `<button data-trap="${id}" class="offer ${armed===id?'selected':lane>=0?'set':''}" title="${traps[id]}">
        ${image(id)}<span><strong>${name(id)}${lane>=0?'<em>'+lanes[lane]+'</em>':''}</strong><small>${traps[id]}</small></span></button>`;
    }).join('')}</div><p>选一张，再点棋盘中线盖卡</p></aside>`;
}
function instruction() {
  if (armed==='table-09') {
    const {units}=prepare(game,cards);
    const shields=lanes.map((_,i)=>[units[6+i],units[9+i]].reduce((n,u)=>n+Math.min(6,u?.shield??0),0));
    return '每路可移除的护盾 · 左 '+shields[0]+' / 中 '+shields[1]+' / 右 '+shields[2];
  }
  if (armed) return name(armed)+' · '+traps[armed]+'，请选择一路';
  if (pick!==null) {
    const u=game.slots[pick];
    return name(u.id)+' · '+roles[u.id][4]+'。再点一格换位';
  }
  if (fresh()) return '一键买下前三张并布阵，或在商店自己挑。换牌后不能撤销。';
  if (!playingCount() && !game.slots.some(Boolean)) return '点商店里的圆卡购买，战币可留到下轮。';
  if (!playingCount()) return '从备战区选一张圆卡，再点空位上场。';
  if (!practice && !full()) return '还有 '+(limits().limit-playingCount())+' 个上场位。'+(game.slots.slice(6).some(Boolean)?'去备战区选卡，或点「补上场」。':'买卡补强，或攒钱留到下一轮。');
  if (!practice && !covers().some(Boolean)) return '选伏击卡，再点中线盖卡。可盖 '+limits().traps+' 张，开战后阵型锁定。';
  if (covers().some(Boolean)) return '已盖 '+covers().filter(Boolean).length+' 张。点已盖的卡可收回。';
  if (game.slots.some(u=>u?.rank>1)) return '升阶成功。试试给另一条路盖伏击。';
  if (history.length || table!==1) return '点选己方圆卡查看目标，再点另一格可换位。试试让至少 3 张卡存活。';
  return '中路首拍要挨 15 点伤害。合成坚果，还是盖张生菜？';
}
function prep() {
  const tabs = ['shop','trap','bench'].map((k,i)=>btn('tab-'+k,['商店 · '+game.coins,'伏击 '+covers().filter(Boolean).length+'/'+limits().traps,'备战 '+game.slots.slice(6).filter(Boolean).length][i],panel===k?'active':'')).join('');
  return `<div class="tabbar">${tabs}${btn('undo','撤销','',!history.length)}</div>
    ${shop()}${hand()}${bench()}
    <section class="command"><div>${practiceProgress()}<h3>${armed?'点选保护路线':pick!==null?'移动或交换':practice?'第 4 回合 · 布阵':'第 '+game.round+' 轮 · 布阵'}</h3><p>${instruction()}</p></div>
    ${goButton()}</section>`;
}
function flipText(f) {
  return (f.k<3?'我方':'对手')+lanes[f.k%3]+' · '+name(f.id)+' '+f.effect;
}

// Change exactly one decision. No additional randomness or edits to the player's table.
function comparePlan() {
  const alternatives=[];
  const lines=covers().flatMap((id,i)=>id?[i]:[]);
  if (lines.length===2) {
    const [a,b]=lines, next=structuredClone(game);
    [next.covers[a],next.covers[b]]=[next.covers[b],next.covers[a]];
    alternatives.push(['交换两张伏击',next]);
  }
  for (const i of lines) {
    const next=structuredClone(game);
    next.covers[i]=null;
    alternatives.push(['撤下'+lanes[i]+name(game.covers[i]),next]);
  }
  game.slots.slice(0,6).forEach((u,i)=>{
    if (u?.rank>1) {
      const next=structuredClone(game);
      next.slots[i].rank=1;
      alternatives.push(['将'+name(u.id)+'换回一阶',next]);
    }
  });
  if (practice && game.shop[0]==='table-07') {
    const next=structuredClone(game);
    if (buy(next,0)?.merged>=0) alternatives.push(['买下第三张坚果',next]);
  }
  let fallback='';
  for (const [change,plan] of alternatives) {
    const alt=battle(plan,cards);
    const text='如果'+change+'，'+['会输','会打平','会赢'][alt.winner+1]+'，我方剩 '+alt.teams[0].length+' 张。';
    if (alt.winner!==run.winner) return text;
    if (!fallback && alt.teams[0].length!==run.teams[0].length) fallback=text;
  }
  return fallback || (run.teams[0].length===playingCount()?'全员存活！': '下次试试换位，让前排保护后排。');
}
function replay() {
  const f = frame(), end = pos===run.frames.length;
  if (practice && table===1 && end && run.winner===1) {
    badges.add(0);
    if (game.coins>=3) badges.add(1);
    if (run.teams[0].length>=3) badges.add(2);
  }
  const status = end?summary(run):pos?'第 '+pos+' 拍':'阵容锁定';
  const story = f ? f.flips.map(flipText).concat(f.log) : [];
  const peek = f ? f.hits.map(h=>{
    const u=f.units[h.from],v=f.units[h.to];
    return '<li class="'+(h.from<6?'ally':'foe')+'">'+name(u.id)+' → '+name(v.id)+'<b>'+(h.cancel?'被挡':'−'+h.amount)+'</b></li>';
  }).join('') : '';
  const missed = end ? game.covers.filter((id,i)=>id&&!f.used[i]).map(name) : [];
  return `<aside class="report"><h2>逐拍战报 <small>${pos} / ${run.frames.length}</small></h2>
    <ol>${peek}</ol><p>${f?'伤害先扣护盾，再扣生命。':'双方同时出手，优先同路前排。'}</p></aside>
    <section class="timeline">${btn('back','‹','step',pos===0)}
      ${[0,...run.frames.map(x=>x.beat)].map(n=>btn('seek-'+n,n||'始',n===pos?'active':'')).join('')}
      ${btn('next','›','step',end)}</section>
    <aside class="events"><h2>${status}</h2><div class="stories">${end?ending()+'<div class="compare"><b>存活 '+run.teams[0].length+' / '+playingCount()+'　·　剩 '+game.coins+' 战币</b><br>'+comparison+'</div>':''}${story.map(s=>'<p>'+s+'</p>').join('')||'<p>双方交锋中</p>'}
      ${missed.length?'<p>未触发 · '+missed.join('、')+'</p>':''}
      ${end && previous?'<p>上次 · '+previous+'</p>':''}</div></aside>
    <section class="command playback"><div class="tools">${btn('play',playing?'暂停':end?'重播':'继续')}${btn('speed',speed+' 倍')}${practice?btn('finish','跳过','',end):btn('stats','战绩')}</div>
    ${nextButton(end)}</section>`;
}
function draw() {
  const focus=focusSelector();
  showProgress();
  root.className = (run?'watch':'edit')+' tab-'+panel+' lv-'+(game.level||'practice');
  root.innerHTML = board()+(run?replay():prep())+
    (practice?'<div class="foot"><span>第 '+table+' 桌 · 仅练习</span>'+btn('reset','重置')+btn('shuffle',table===1?'换桌挑战 ↻':'回到原题 ↻')+'</div>':
      '<div class="foot"><span>'+(store.offline?'临时对局 · 刷新会丢失进度':'自动存档 · 不消耗收藏')+'</span>'+btn('catalog','卡牌图鉴 · 24 张')+'</div>');
  if (run) root.querySelector('.foot').insertAdjacentHTML('afterbegin',btn('report','战报','land-report'));
  if (focus) {
    const restored=[...root.querySelectorAll(focus)].find(el=>!el.disabled && el.getClientRects().length);
    restored?.focus({preventScroll:true});
  }
}
function clearPick() { pick=null; armed=null; }
function commit(edit,barrier=false) {
  const before = structuredClone(game);
  const result = edit();
  if (!result) return false;
  if (barrier) history=[]; else history.push(before);
  saveGame();
  clearPick();
  audio.effect('land');
  draw();
  return result;
}
function cell(n) {
  if (n>=6 && n<12 || run) {
    const u = (frame()?.units || prepare(game,cards).units)[n];
    if (u) note(name(u.id)+' · '+u.job+' · '+roles[u.id][4]);
    return;
  }
  const index=slotIndex(n);
  if (armed && n<6) return assign(n%3);
  if (pick!==null && pick!==index) {
    if (!commit(()=>deploy(game,pick,index))) note('已上场 '+limits().limit+' 张，请点一张场上的卡交换');
    return;
  }
  armed=null;
  pick=pick===index?null:game.slots[index]?index:null;
  if (pick!==null && pick<6) panel='bench';
  draw();
}
function assign(lane) {
  if (run) {
    const shown=game.covers.filter((id,k)=>id && k%3===lane && (k<3 || frame()?.used[k] || pos===run.frames.length));
    note(lanes[lane]+' · '+(shown.map(name).join('、')||'尚无翻开的伏击'));
    return;
  }
  if (!armed && !game.covers[lane]) {
    panel='trap'; clearPick(); draw(); note('先选择一张伏击卡，再点要保护的路'); return;
  }
  if (!commit(()=>cover(game,armed||game.covers[lane],lane))) return note('最多 '+limits().traps+' 张伏击。请换掉已盖的卡。');
  audio.effect('flip');
  if (game.covers[lane] && game.covers[lane]!=='table-09' && !game.slots[lane] && !game.slots[lane+3]) note('这一路没有我方角色');
}
function purchase(i) {
  const id=game.shop[i];
  panel=practice || full()?'bench':'shop';
  const result=commit(()=>buy(game,i));
  if (!result) return note('战币不足或备战区已满');
  if (result.merged<0 && !practice && !full()) { pick=game.slots.findIndex((u,j)=>j>=6 && u?.id===id && u.rank===1);panel='bench';draw(); }
  if (result.merged<0) return note(name(id)+'已放入备战区');
  const j=result.merged;
  const disc=root.querySelector('[data-cell="'+(j<6?j:j+6)+'"] img');
  if (!reduced.matches && disc) disc.animate([
    {transform:'scale(.6) rotate(-30deg)'},{transform:'scale(1.32)',filter:'brightness(1.9)'},{transform:'scale(1)'}
  ],{duration:540});
  audio.effect('perfect');
  note('合成成功 · '+rankName(game.slots[j].rank)+name(id));
}
function pause() {
  playing=false;
  clearTimeout(timer);
}
function review(n) {
  pause();
  pos=Math.max(0,Math.min(n,run.frames.length));
  draw();
  if (run && pos===run.frames.length && !celebrated) {
    celebrated=true;
    finishFx();
  }
}
const NS='http://www.w3.org/2000/svg';
// Board-relative centre of a slot, used by every combat effect.
function boardPoint(boardEl,i) {
  const el=boardEl.querySelector('[data-cell="'+i+'"] .disc');
  if (!el) return null;
  const r=el.getBoundingClientRect(), b=boardEl.getBoundingClientRect();
  return {x:r.left+r.width/2-b.left, y:r.top+r.height/2-b.top, size:r.width};
}
function burst(boardEl,p,color,count=8,reach=30,life=260) {
  for (let n=0;n<count;n++) {
    const dot=document.createElement('i');
    dot.className='spark';
    dot.style.background=color;
    dot.style.color=color;
    dot.style.left=p.x+'px';
    dot.style.top=p.y+'px';
    boardEl.append(dot);
    const angle=Math.PI*2*n/count+.35;
    const dist=reach*(.45+((n*7)%10)/10*.75);
    dot.animate([
      {transform:'translate(-50%,-50%) scale(1)',opacity:1},
      {transform:'translate(calc(-50% + '+Math.cos(angle)*dist+'px), calc(-50% + '+Math.sin(angle)*dist+'px)) scale(.15)',opacity:0}
    ],{duration:life,easing:'cubic-bezier(.2,.7,.3,1)',fill:'forwards'}).finished.then(()=>dot.remove(),()=>{});
  }
}
function ringFx(layer,p,color,r0,r1,width=3,dur=300) {
  const c=document.createElementNS(NS,'circle');
  c.setAttribute('cx',p.x);
  c.setAttribute('cy',p.y);
  c.setAttribute('r',r1);
  c.setAttribute('class','ring');
  c.setAttribute('stroke',color);
  c.setAttribute('stroke-width',width);
  layer.append(c);
  c.animate([{transform:'scale('+(r0/r1)+')',opacity:.95},{transform:'scale(1)',opacity:0}],
    {duration:dur,easing:'ease-out',fill:'forwards'}).finished.then(()=>c.remove(),()=>{});
}
// 射手飞卡、斗士挥砍、守卫盾撞、辅助撒光：按角色职业区分攻击表现。
function beatFx(f) {
  const boardEl=root.querySelector('#board');
  if (!boardEl || reduced.matches) return;
  const layer=document.createElementNS(NS,'svg');
  layer.classList.add('trails');
  boardEl.append(layer);
  const T=340/speed;
  const slash=(p,dx,dy,color,power)=>{
    const len=26+Math.min(power,10)*2;
    const a=Math.atan2(dy,dx)-Math.PI/2;
    const x1=p.x+Math.cos(a)*len, y1=p.y+Math.sin(a)*len;
    const x2=p.x-Math.cos(a)*len, y2=p.y-Math.sin(a)*len;
    const path=document.createElementNS(NS,'path');
    path.setAttribute('d','M '+x1+' '+y1+' A '+len+' '+len+' 0 0 1 '+x2+' '+y2);
    path.setAttribute('class','slash');
    path.setAttribute('stroke',color);
    layer.append(path);
    path.animate([{opacity:0,strokeWidth:2},{opacity:1,strokeWidth:6+power*.4,offset:.35},{opacity:0,strokeWidth:1}],
      {duration:T*.8,easing:'ease-out',fill:'forwards'}).finished.then(()=>path.remove(),()=>{});
  };
  for (const hit of f.hits) {
    const a=boardPoint(boardEl,hit.from), b=boardPoint(boardEl,hit.to);
    if (!a || !b) continue;
    const u=f.units[hit.from], job=roles[u.id][1];
    const dx=b.x-a.x, dy=b.y-a.y, dist=Math.hypot(dx,dy)||1;
    if (hit.cancel) { ringFx(layer,b,'#84eafe',b.size*.2,b.size*.85,4,T); continue; }
    if (job==='射手') {
      const dart=document.createElement('img');
      dart.className='shot';
      dart.src=cards[u.id].src;
      dart.alt='';
      dart.style.left=a.x+'px';
      dart.style.top=a.y+'px';
      boardEl.append(dart);
      dart.animate([
        {transform:'translate(-50%,-50%) scale(.55) rotate(0deg)',opacity:.2},
        {transform:'translate(-50%,-50%) translate('+dx*.55+'px,'+(dy*.55-14)+'px) scale(.92) rotate(190deg)',opacity:1,offset:.55},
        {transform:'translate(-50%,-50%) translate('+dx+'px,'+dy+'px) scale(.72) rotate(360deg)',opacity:1}
      ],{duration:T*.62,easing:'cubic-bezier(.35,.6,.4,1)'}).finished.then(()=>{
        dart.remove();
        burst(boardEl,b,'#ffe9b0',11,38,250);
      },()=>{});
      continue;
    }
    if (job==='斗士') {
      const disc=boardEl.querySelector('[data-cell="'+hit.from+'"] .disc');
      const lunge=Math.min(30,dist*.4);
      disc?.animate([{transform:'translate(0,0)'},
        {transform:'translate('+dx/dist*lunge+'px,'+dy/dist*lunge+'px)'},
        {transform:'translate(0,0)'}],{duration:T*.7,easing:'ease-in-out'});
      slash(b,dx,dy,hit.amount>=8?'#fff3c4':'#ffd08a',hit.amount);
      burst(boardEl,b,'#ffcf8a',7,28,230);
      continue;
    }
    if (job==='守卫') {
      const disc=boardEl.querySelector('[data-cell="'+hit.from+'"] .disc');
      const lunge=Math.min(14,dist*.2);
      disc?.animate([{transform:'translate(0,0)'},
        {transform:'translate('+dx/dist*lunge+'px,'+dy/dist*lunge+'px)'},
        {transform:'translate(0,0)'}],{duration:T*.5,easing:'ease-out'});
      ringFx(layer,b,'#cbe9a6',b.size*.28,b.size*.92,4,T*.8);
      burst(boardEl,b,'#d9f0b8',6,24,220);
      continue;
    }
    burst(boardEl,b,'#b7f0d0',8,26,300);
    ringFx(layer,b,'#b7f0d0',b.size*.24,b.size*.62,2,T*.9);
  }
}
function chip(cell,cls,text,life,lift) {
  const el=document.createElement('b');
  el.className='damage '+cls;
  el.textContent=text;
  cell.append(el);
  el.animate([
    {opacity:1,transform:'translateY(0) scale(.72)'},
    {opacity:1,transform:'translateY(-9px) scale(1.06)',offset:.42},
    {opacity:0,transform:'translateY(-'+lift+'px) scale(1)'}
  ],{duration:life,easing:'ease-out',fill:'forwards'}).finished.then(()=>el.remove(),()=>{});
}
function impact(f) {
  audio.effect(f.flips.length?'flip':'hit');
  if (reduced.matches) return;
  const boardEl=root.querySelector('#board');
  if (!boardEl) return;
  let total=0, heavy=false;
  for (let i=0;i<12;i++) {
    const raw=f.loss[i]||0;
    if (!raw) continue;
    const cell=root.querySelector('[data-cell="'+i+'"]');
    if (!cell) continue;
    const blocked=f.absorb?.[i]||0;
    const hp=Math.max(0,raw-blocked);
    total+=raw;
    if (raw>=8) heavy=true;
    if (blocked) chip(cell,'dmg-shield','盾 −'+blocked,620/speed,24);
    if (hp) chip(cell,hp>=8?'dmg-crit':'dmg-hp','−'+hp,hp>=8?900/speed:780/speed,hp>=8?44:32);
    const flash=document.createElement('i');
    flash.className='flash';
    cell.append(flash);
    flash.animate([{opacity:.7,transform:'scale(.5)'},{opacity:0,transform:'scale(1.22)'}],
      {duration:300/speed,easing:'ease-out'}).finished.then(()=>flash.remove(),()=>{});
    cell.querySelector('.disc')?.animate([
      {transform:'translate(0,0) scale(1)'},
      {transform:'translate(-2.5px,2px) scale(.93)'},
      {transform:'translate(0,0) scale(1)'}
    ],{duration:240/speed,easing:'ease-out'});
    if (!f.units[i]?.hp) {
      const ghost=document.createElement('div');
      ghost.className='faint';
      ghost.innerHTML=image(null);
      cell.append(ghost);
      ghost.animate([{transform:'rotateY(90deg)'},{transform:'rotateY(0deg)',opacity:1,offset:.45},
        {transform:'translateX(26px) rotate(28deg) translateY(18px)',opacity:0}],
        {duration:680/speed,fill:'forwards'}).finished.then(()=>ghost.remove(),()=>{});
      cell.querySelector('.disc')?.animate([{filter:'grayscale(0) brightness(1.7)'},
        {filter:'grayscale(1) brightness(.55)'}],{duration:620/speed,fill:'forwards'});
      const p=boardPoint(boardEl,i);
      if (p) burst(boardEl,p,'#ffd9a0',13,40,360);
    } else {
      cell.querySelector('img')?.animate([{filter:'brightness(2.2) saturate(.5)'},{filter:'brightness(1)'}],
        {duration:320/speed});
    }
  }
  for (const heal of f.heals||[]) {
    const cell=root.querySelector('[data-cell="'+heal.to+'"]');
    if (!cell) continue;
    chip(cell,'dmg-heal','+'+heal.amount,920/speed,40);
    const p=boardPoint(boardEl,heal.to);
    if (p) burst(boardEl,{x:p.x,y:p.y+p.size*.22},'#a8f0bf',6,22,420);
  }
  for (const gain of f.shields||[]) {
    const cell=root.querySelector('[data-cell="'+gain.to+'"]');
    if (cell) chip(cell,'dmg-gain','盾 +'+gain.amount,760/speed,30);
  }
  for(const flip of f.flips) {
    const el=root.querySelector('[data-lane="'+flip.k%3+'"] '+(flip.k<3?'.trap':'.their'));
    el?.animate([{transform:'rotateY(90deg)'},{transform:'scale(1.3)',filter:'brightness(2)'},{transform:'scale(1)'}],
      {duration:650/speed});
  }
  if (heavy || total>=14) {
    const amp=Math.min(9,4+Math.floor(total/6));
    boardEl.animate([{transform:'translate(0,0)'},{transform:'translate('+amp+'px,'+(-amp/2)+'px)'},
      {transform:'translate('+(-amp)+'px,'+(amp/2)+'px)'},{transform:'translate(0,0)'}],
      {duration:280/speed,easing:'ease-out'});
  }
}
// 一轮结束时给胜方圆卡一次集体闪光，输方压暗。
function finishFx() {
  if (!run) return;
  audio.effect(run.winner>0?'perfect':'land');
  if (reduced.matches || !run.winner) return;
  const boardEl=root.querySelector('#board');
  if (!boardEl) return;
  const winning=run.winner>0?0:1;
  run.teams[winning].forEach((u,n)=>{
    root.querySelector('[data-cell="'+u.i+'"] .disc')?.animate([
      {transform:'scale(1)',filter:'brightness(1)'},
      {transform:'scale(1.13)',filter:'brightness(1.55)',offset:.45},
      {transform:'scale(1)',filter:'brightness(1)'}
    ],{duration:620,delay:n*70,easing:'ease-out'});
  });
  const sweep=document.createElement('div');
  sweep.className='sweep';
  boardEl.append(sweep);
  sweep.animate([{opacity:0,transform:'translateX(-55%)'},{opacity:.55,offset:.45},{opacity:0,transform:'translateX(55%)'}],
    {duration:900,fill:'forwards'}).finished.then(()=>sweep.remove(),()=>{});
  if (run.winner<0) boardEl.animate([{filter:'grayscale(0)'},{filter:'grayscale(.55)'}],{duration:600,fill:'forwards'});
}
function advance() {
  const f=run.frames[pos];
  beatFx(f);
  timer=setTimeout(()=>{
    pos++;
    if (pos===run.frames.length) pause();
    draw();
    impact(f);
    if (pos===run.frames.length && !celebrated) {
      celebrated=true;
      finishFx();
    } else if (playing) timer=setTimeout(advance,(f.flips.length?1660:1030)/speed);
    else if (run.winner>0) audio.effect('perfect');
  },reduced.matches?40:360/speed);
}
function play() {
  if (pos===run.frames.length) pos=0;
  playing=true;
  celebrated=false;
  draw();
  timer=setTimeout(advance,450/speed);
}
function restart() {
  pause(); run=null; history=[]; game=structuredClone(initial);
  panel='shop'; clearPick(); draw();
}
function shuffle() {
  initial=setup();
  table=table===1?2:1;
  if (table===2) {
    const drawSome=(pool,count)=>Array.from({length:count},()=>pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
    const randomLanes=drawSome([0,1,2],2);
    initial.enemy.fill(null);
    const byJob = jobs => Object.keys(roles).filter(id=>jobs.includes(roles[id][1]));
    const front = drawSome(byJob(['守卫','斗士']),2);
    const back = drawSome(byJob(['射手','辅助']),2);
    const enemyTraps=drawSome(Object.keys(traps),2);
    initial.covers.fill(null);
    randomLanes.forEach((lane,i)=>{
      initial.enemy[lane]={id:front[i],rank:1};
      initial.enemy[lane+3]={id:back[i],rank:1};
      initial.covers[lane+3]=enemyTraps[i];
    });
    reroll(initial);initial.coins=3;
    initial.shop[0]='table-07';
    initial.hand=drawSome(Object.keys(traps),3);
  }
  previous=null;
  restart();
}
function action(key) {
  if (key==='sound') {
    sound=!sound;
    audio.update('arena',sound);
    if (sound) audio.unlock();
    const b=document.querySelector('#sound');
    b.textContent=sound?'有声':'静音';
    b.setAttribute('aria-label',sound?'关闭声音':'开启声音');
  } else if (key==='help') {
    if (playing) review(pos);
    rules.showModal();
  } else if (key==='report') {
    showSheet('逐拍战报','<div class="report">'+root.querySelector('.report ol').outerHTML+'</div>');
  } else if (key==='reset') restart();
  else if (key==='shuffle') shuffle();
  else if (key.startsWith('tab-')) {panel=key.slice(4); draw();}
  else if (key==='undo' && history.length) {game=history.pop();clearPick();saveGame();draw();}
  else if (key==='roll' && !practice && !warnedRoll) {
    showSheet('更换本轮商店？','<p>花 '+refreshPrice(game)+' 枚战币换一批卡。换牌后，之前的购买和操作将锁定。之后的布阵仍可撤销。</p>'+btn('confirm-roll','确认换牌','primary'));
  } else if (key==='roll' || key==='confirm-roll') {
    stopSheet();
    if (commit(()=>reroll(game),!practice) && !practice) warnedRoll=true;
  }
  else if (key==='fight' && playingCount()) {
    if (!practice && !full()) showSheet('只上 '+playingCount()+' 张卡？','<p>还有 '+(limits().limit-playingCount())+' 个空位。确认后将立即结算本轮。</p>'+btn('close','继续布阵','choice')+btn('confirm-fight','直接开战','primary'));
    else fight();
  } else if (key==='play') playing?review(pos):play();
  else if (key==='speed') {
    speed=speed===1?2:1;
    root.querySelector('[data-act=speed]').textContent=speed+' 倍';
  } else if (key==='finish') review(run.frames.length);
  else if (key==='back') review(pos-1);
  else if (key==='next') review(pos+1);
  else if (key.startsWith('seek-')) review(Number(key.slice(5)));
  else if (key==='edit') {
    if (pos===run.frames.length) previous=summary(run);
    pause(); run=null; draw();
  } else if (key==='catalog') {
    const entries=[...Object.keys(roles),...Object.keys(traps)].map(id=>{
      const text=roles[id]?info(id):name(id)+' · 伏击 · '+traps[id];
      return '<div class="entry">'+image(id)+'<div>'+text+'<small>'+cards[id].world+' · '+(owned[id]?'已收藏':'借卡')+' · 出战 '+(Number(profile.appearances[id])||0)+' 轮</small></div></div>';
    }).join('');
    showSheet('乱斗图鉴 · 18 角色 / 6 伏击',entries);
  } else officialAction(key);
}
document.addEventListener('click',event=>{
  const b=event.target.closest('button');
  if (!b || b.disabled || !cards) return;
  const d=b.dataset;
  if (d.act) action(d.act);
  else if (d.cell!==undefined) cell(Number(d.cell));
  else if (d.lane!==undefined) assign(Number(d.lane));
  else if (d.buy!==undefined) purchase(Number(d.buy));
  else if (d.trap) {
    pick=null;armed=armed===d.trap?null:d.trap;draw();
  }
});
document.addEventListener('keydown',e=>{
  if (rules.open || sheet.open || !cards) return;
  if (e.key==='Escape') {clearPick(); if(playing) pause(); draw();}
  if (run && ['ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault();
    review(pos+(e.key==='ArrowLeft'?-1:1));
  }
});
document.addEventListener('visibilitychange',()=>{
  if (document.hidden && playing) review(pos);
  audio.update('arena',sound && !document.hidden);
});

// Start dragging only once the pointer has left the tap tolerance.
let drag;
root.addEventListener('pointerdown',e=>{
  if (run || !e.isPrimary || e.button!==0) return;
  const b=e.target.closest('[data-cell],[data-trap]');
  if (!b) return;
  const n=Number(b.dataset.cell);
  if (!b.dataset.trap && ((n>=6&&n<12)||!game.slots[slotIndex(n)])) return;
  drag={b,x:e.clientX,y:e.clientY,pointer:e.pointerId};
});
document.addEventListener('pointermove',e=>{
  if (e.pointerId!==drag?.pointer) return;
  if (!drag.ghost && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<8) return;
  if (!drag.ghost) {
    drag.ghost=drag.b.querySelector('img').cloneNode();
    drag.ghost.className='ghost';
    document.body.append(drag.ghost);
    drag.b.setPointerCapture(e.pointerId);
  }
  drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';
});
document.addEventListener('pointercancel',()=>{drag?.ghost?.remove();drag=null;});
document.addEventListener('pointerup',e=>{
  if (e.pointerId!==drag?.pointer) return;
  const {b,ghost}=drag;
  drag=null;
  if (!ghost) return;
  ghost.remove();
  const dest=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-cell],[data-lane]');
  // Replace the captured button so the synthetic click after dropping cannot select it.
  draw();
  if (!dest) return;
  const n=Number(dest.dataset.cell);
  if (b.dataset.trap && (n<6||dest.dataset.lane!==undefined)) {
    armed=b.dataset.trap;assign(n<6?n%3:Number(dest.dataset.lane));
  } else if (b.dataset.cell && (n<6||n>=12) && b.dataset.cell!==dest.dataset.cell) {
    pick=slotIndex(Number(b.dataset.cell));armed=null;cell(n);
  }
});

async function load() {
  const base='./实物圆卡重绘/';
  const manifest=await (await fetch(base+'manifest.json')).json();
  back=base+manifest.back.file;
  cards=Object.fromEntries(manifest.cards.map(c=>[c.id,{...c,src:base+c.file}]));
  document.querySelector('#bond-list').innerHTML='<h3>羁绊 · 同名只算一次</h3>'+Object.entries(bonds).map(([label,[n,desc]])=>'<p>'+label+' × '+n+'　'+desc+'</p>').join('');
  store=createStore(cards,(next,collection)=>{
    profile=next; owned=collection;
    if (!practice) {
      enterFormal();
      note('已同步其他页面的乱斗进度');
    }
  },message=>{note(message||'无法安全保存，当前页可继续游玩');if (store) showProgress();},collection=>{
    owned=collection;
    if (sheet.open && sheet.querySelector('.entry')) {
      const scroll=sheet.scrollTop;
      action('catalog');
      sheet.scrollTop=scroll;
    }
    for (const b of root.querySelectorAll('[data-buy]')) {
      const id=game.shop[Number(b.dataset.buy)];
      b.title=b.title.replace(/(已收藏|借卡)$/,owned[id]?'已收藏':'借卡');
    }
  });
  profile=store.profile;owned=store.owned;
  bindControls(()=>{clearPick();pause();draw();});
  if (!practice) enterFormal();
  else draw();
}
load().catch(err=>{root.textContent='卡池加载失败，请从本地 Web 服务打开并刷新。';console.error(err);});
