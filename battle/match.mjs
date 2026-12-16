import { battle, buy, rankScale, roles, rollShop, rulesFor, synergies, traps } from './engine.mjs';

const roleIds = Object.keys(roles);
const trapIds = Object.keys(traps);
const choose = (pool, random) => pool[Math.floor(random()*pool.length)];
const occupied = team => team.filter(Boolean);
const army = state => occupied(state.slots.slice(0,6));
const ranged = u => ['射手','辅助'].includes(roles[u.id][1]);
const strength = u => {
  const [,,atk,hp] = roles[u.id];
  return (atk*2.5 + hp) * rankScale[u.rank];
};

// Four difficulty tiers. Only the economy bonus is an explicit handicap; the rest
// changes how thriftily the computer shops, pairs copies and reads your last table.
export const levels = {
  rookie:    {label:'新手', stars:1, note:'优先补齐阵容，后期才偶尔刷新找合成。', income:0, budget:0, bonus:1, bonusFrom:6, refresh:1, read:false, focus:false},
  standard:  {label:'标准', stars:2, note:'会刷新商店追合成，并盯住你上一轮的站位布防。', income:0, budget:0, bonus:1, bonusFrom:6, refresh:1, read:true, focus:false},
  hard:      {label:'困难', stars:3, note:'每轮多 1 战币，更早凑对升阶，后排专挑你最虚的一路。', income:1, budget:0, bonus:2, bonusFrom:5, refresh:2, read:true, focus:true},
  nightmare: {label:'噩梦', stars:4, note:'每轮多 2 战币，第 6 轮起阵容满了还继续囤卡换牌，伏击专克你的主力。', income:2, budget:1, budgetFrom:6, bonus:2, bonusFrom:5, refresh:2, read:true, focus:true},
};
export const levelIds = Object.keys(levels);
// The player always draws the base income; only the computer's tier adds coins.
export const botIncome = (level,round) => rulesFor(round).income + (levels[level]?.income ?? 0);
export const levelConfig = level => levels[level] ?? levels.rookie;

// Separate deterministic streams keep the opponent independent of player rerolls.
function generator(state) {
  return () => {
    state.seed = (Math.imul(1664525,state.seed)+1013904223) >>> 0;
    return state.seed / 4294967296;
  };
}
function deal(state,round,extra=0) {
  const random = generator(state);
  if (round===1) {
    const draw = (fee,job) => choose(roleIds.filter(id=>roles[id][0]===fee && (!job || roles[id][1]===job)),random);
    state.shop = [draw(1,'守卫'),draw(1,'射手'),draw(1,'斗士'),draw(1),draw(2)];
  } else state.shop = rollShop(random,round);
  // Milestone shops help finish a pair without forcing repeated paid rolls.
  if (round===4 || round===7) {
    const pair=roleIds.find(id=>state.slots.filter(u=>u?.id===id && u.rank===1).length===2);
    if (pair && !state.shop.includes(pair)) state.shop[4]=pair;
  }
  const pool = [...trapIds];
  state.hand = Array.from({length:3},()=>pool.splice(Math.floor(random()*pool.length),1)[0]);
  state.coins += rulesFor(round).income + extra;
}
export const refreshPrice = state => state.round>=4 ? 3 : 2;
export function reroll(state) {
  const price=refreshPrice(state);
  if (state.coins < price || (state.coins<price+2 && !state.slots.some(Boolean))) return false;
  state.coins -= price;
  state.shop = rollShop(state.round ? generator(state) : Math.random,state.round);
  return true;
}

export const valueOf = u => roles[u.id][0] * 3**(u.rank-1);
export function sell(state,index) {
  const u = state.slots[index];
  if (!u || occupied(state.slots).length<2) return false;
  state.coins += valueOf(u);
  state.slots[index] = null;
  return true;
}

// Preserve manual positions. Fill only empty spaces with cards already on the bench.
export function fillBench(state) {
  let moved = false;
  while (army(state).length < rulesFor(state.round).limit) {
    const bench = occupied(state.slots.slice(6)).sort((a,b)=>strength(b)-strength(a));
    if (!bench.length) break;
    const u=bench[0];
    const order = ranged(u) ? [4,3,5,1,0,2] : [1,0,2,4,3,5];
    const to = order.find(i=>!state.slots[i] && (i<3 || state.slots[i-3])) ?? order.find(i=>!state.slots[i]);
    state.slots[state.slots.indexOf(u,6)] = null;
    state.slots[to] = u;
    moved = true;
  }
  return moved;
}

export function opening(state) {
  if (state.round!==1 || occupied(state.slots).length || state.coins<5 || state.shop.some(id=>!id)) return false;
  for (const i of [0,1,2]) buy(state,i);
  return fillBench(state);
}

function arrange(bot,cards,opponent,order,cfg=levels.standard) {
  const pool=occupied(bot.slots);
  const chosen=[];
  const score = u => strength(u) + synergies([...chosen,u],cards).length*4
    + (ranged(u) && !chosen.some(ranged) ? 5 : 0);
  while (chosen.length<rulesFor(bot.round).limit && pool.length) {
    pool.sort((a,b)=>score(b)-score(a));
    chosen.push(pool.shift());
  }
  // Put the most durable card in front of last round's busiest lane.
  const pressure = lane => [opponent[lane],opponent[lane+3]].reduce((n,u)=>n+(u?roles[u.id][2]*u.rank:0),0);
  const lanes = [...order].sort((a,b)=>pressure(b)-pressure(a));
  chosen.sort((a,b)=>Number(ranged(a))-Number(ranged(b)) || roles[b.id][3]*b.rank-roles[a.id][3]*a.rank);
  const frontCount = Math.min(3,Math.max(chosen.length-3,Math.ceil(chosen.length/2),chosen.filter(u=>!ranged(u)).length));
  // Higher tiers aim their back line at the opponent's softest lane.
  const soft = lane => occupied([opponent[lane],opponent[lane+3]])
    .reduce((n,u)=>n+roles[u.id][3]*u.rank-(roles[u.id][1]==='守卫'?5:0),0);
  const back = cfg.focus && opponent.some(Boolean)
    ? [...lanes].sort((a,b)=>soft(a)-soft(b))
    : lanes;
  const slots=Array(6).fill(null);
  chosen.forEach((u,i)=>{slots[i<frontCount ? lanes[i] : back[i-frontCount]+3]=u;});
  bot.slots=[...slots,...pool,...Array(5-pool.length).fill(null)];
}

function planBot(bot,cards,previous,level) {
  const cfg=levels[level]??levels.standard;
  const {round} = bot;
  const {limit,traps:capacity}=rulesFor(round);
  deal(bot,round,cfg.income);
  // Random tie breaks never consume the player's or the bot's shop sequence.
  const random=generator({seed:bot.seed^0x7c512ab3});
  const order=[0,1,2];
  for (let i=2;i>0;i--) {
    const j=Math.floor(random()*(i+1));
    [order[i],order[j]]=[order[j],order[i]];
  }
  if (round===1) opening(bot);
  // A beginner fills open seats before collecting pairs. It only looks for upgrades late in the game.
  if (level==='rookie') {
    const orderByPair=bot.shop.map((id,i)=>({i,n:id?bot.slots.filter(u=>u?.id===id && u.rank===1).length:0}))
      .sort((a,b)=>Number(b.n===2)-Number(a.n===2));
    for (const {i} of orderByPair) {
      const id=bot.shop[i];
      if (!id) continue;
      const filled=army(bot).length>=limit;
      if (filled && (round<3 || !bot.slots.some(u=>u?.id===id && u.rank===1))) continue;
      if (buy(bot,i)) fillBench(bot);
      if (filled && army(bot).length===limit) break;
    }
    fillBench(bot);
    if ((round===5 || round===8) && bot.coins>=6 && reroll(bot)) {
      const i=bot.shop.findIndex(id=>bot.slots.filter(u=>u?.id===id && u.rank===1).length===2);
      if (i>=0 && buy(bot,i)) fillBench(bot);
    }
    const lineup=bot.slots.slice(0,6);
    for (let i=0;i<6;i++) bot.slots[i]=lineup[order[i%3]+(i<3?0:3)];
    const covers=[null,null,null];
    order.filter(i=>bot.slots[i]||bot.slots[i+3]).slice(0,capacity)
      .forEach((lane,j)=>{covers[lane]=bot.hand[j];});
    return covers;
  }
  // Limit shopping tempo so the computer cannot build a full upgraded roster
  // before the player has had a chance to expand their team.
  let budget=(round<4?0:round<7?1:2)+(round>=(cfg.budgetFrom??1)?cfg.budget:0);
  let bonus=round>=cfg.bonusFrom?cfg.bonus:0;
  for (let refresh=0;refresh<=cfg.refresh;refresh++) {
    if (!budget && !bonus && army(bot).length>=limit) break;
    if (refresh && (bot.coins<refreshPrice(bot)+1 || !reroll(bot))) break;
    while (bot.coins>0) {
      const all=occupied(bot.slots);
      const same=id=>all.filter(u=>u.id===id && u.rank===1).length;
      const need=all.length<limit;
      const choices=bot.shop.flatMap((id,i)=>{
        if (!id || roles[id][0]>bot.coins) return [];
        const unit={id,rank:1};
        const matching=same(id);
        if (!need && !budget && !(bonus && matching===2)) return [];
        if (need && matching===2) return [];
        const score=matching*9+(matching===2?50:0)+strength(unit)+synergies([...army(bot),unit],cards).length*3;
        return [{id,i,score}];
      }).sort((a,b)=>b.score-a.score);
      if (!choices.length) break;
      const {i,id}=choices[0];
      if (all.length>=limit && !same(id) && roles[id][0]===1) break;
      if (bot.slots.slice(6).every(Boolean) && same(id)<2) {
        const spare=occupied(bot.slots.slice(6)).filter(u=>u.rank===1 && same(u.id)===1)
          .sort((a,b)=>strength(a)-strength(b))[0];
        if (!spare || (!same(id) && strength(spare)>=strength({id,rank:1}))) break;
        sell(bot,bot.slots.indexOf(spare,6));
      }
      if (!buy(bot,i)) break;
      if (budget) budget--;
      else if (!need) bonus--;
      arrange(bot,cards,previous,order,cfg);
    }
  }
  arrange(bot,cards,previous,order,cfg);
  const covers=[null,null,null];
  const available=[...bot.hand];
  const lanes=order.filter(i=>bot.slots[i] || bot.slots[i+3]);
  const score = (id,lane)=>{
    const foes=occupied([previous[lane],previous[lane+3]]);
    if (cfg.focus && foes.length) {
      const guard=foes.some(u=>roles[u.id][1]==='守卫');
      const heavy=foes.some(u=>roles[u.id][2]>=6);
      if (id==='table-09' && guard) return 10;
      if (id==='p-6' && foes.length===1 && heavy) return 10;
      if (id==='p-11' && foes.length===2) return 9;
      if (id==='p-10' && previous[lane+3]) return 5;
      if (id==='p-4' && foes.length) return 6;
      if (id==='p-15' && foes.length) return 5;
    }
    if (id==='table-09') return foes.some(u=>roles[u.id][1]==='守卫')?6:0;
    if (id==='p-11') return foes.length===2?6:0;
    if (id==='p-10') return bot.slots[lane+3]?2:0;
    if (id==='p-6' && foes.some(u=>['p-9','z-212'].includes(u.id))) return 7;
    return 2+foes.length;
  };
  for(let n=0;n<capacity && lanes.length;n++) {
    const options=lanes.flatMap(lane=>available.map(id=>({lane,id,score:score(id,lane)})));
    const {id,lane}=options.sort((a,b)=>b.score-a.score)[0];
    covers[lane]=id;
    lanes.splice(lanes.indexOf(lane),1);
    available.splice(available.indexOf(id),1);
  }
  return covers;
}

function prepareRound(game,cards) {
  const previous = levels[game.level]?.read?game.slots.slice(0,6):[];
  game.phase='prep';
  game.bot.round=game.round;
  const covers=planBot(game.bot,cards,previous,game.level);
  game.enemy=game.bot.slots.slice(0,6);
  game.covers=[null,null,null,...covers];
  deal(game,game.round);
}

export function startGame(cards,level='rookie',seed=Math.floor(Math.random()*2**32)) {
  const tier=levels[level]?level:'rookie';
  const player = seed=>({seed,coins:0,slots:Array(11).fill(null)});
  const game={...player(seed),openingSeed:seed,bot:player((seed^0xacf21d9b)>>>0),round:1,level:tier,hp:[20,20],records:[]};
  prepareRound(game,cards);
  return game;
}
export function nextRound(game,cards) {
  if (game.phase!=='review' || game.round>=9) return false;
  game.round++;
  prepareRound(game,cards);
  return true;
}
export function settle(game,cards) {
  if (game.phase!=='prep' || !army(game).length) return false;
  const run=battle(game,cards);
  const hp=[...game.hp];
  const loser=run.winner===1?1:0;
  hp[loser]=Math.max(0,hp[loser]-run.cost);
  game.records.push({rules:2,winner:run.winner,beats:run.frames.length,cost:run.cost,hp,
    survivors:run.teams.map(t=>t.length),units:army(game).map(u=>u.id),traps:occupied(game.covers.slice(0,3))});
  game.hp=hp;
  if (hp.includes(0) || game.round===9) {
    game.phase='done';
    game.result=Math.sign(hp[0]-hp[1]);
  } else game.phase='review';
  return run;
}

export function validGame(g) {
  if (!g || !Number.isInteger(g.round) || g.round<1 || g.round>9 ||
      !['prep','review','done'].includes(g.phase) || !levelIds.includes(g.level)) return false;
  const list=(v,n,check)=>Array.isArray(v) && v.length===n && v.every(check);
  const unit=u=>u===null || (u && roleIds.includes(u.id) && [1,2,3].includes(u.rank));
  const life=hp=>list(hp,2,n=>Number.isInteger(n)&&n>=0&&n<=20);
  const player=p=>p && list(p.slots,11,unit) && army(p).length<=rulesFor(g.round).limit &&
    Number.isInteger(p.seed) && Number.isSafeInteger(p.coins) && p.coins>=0;
  return player(g) && player(g.bot) && life(g.hp) && list(g.enemy,6,unit) && g.enemy.some(Boolean) &&
    list(g.shop,5,id=>id===null||roleIds.includes(id)) && list(g.hand,3,id=>trapIds.includes(id)) &&
    list(g.covers,6,id=>id===null||trapIds.includes(id)) && (g.phase==='prep' || army(g).length>0) &&
    list(g.records,g.round-Number(g.phase==='prep'),r=>r && life(r.hp) && [-1,0,1].includes(r.winner) &&
      Number.isInteger(r.beats) && Array.isArray(r.units) && r.units.every(id=>roleIds.includes(id)) &&
      Array.isArray(r.traps) && r.traps.every(id=>trapIds.includes(id))) &&
    (g.phase!=='done'||[-1,0,1].includes(g.result));
}
