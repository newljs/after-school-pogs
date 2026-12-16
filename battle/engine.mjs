// Slots 0..5 are ours, 6..11 theirs. Each half is front L/M/R then back L/M/R.
export const lanes = ['左路', '中路', '右路'];
export const roles = {
  'table-07': [1, '守卫', 3, 18, '开场获得 4 点护盾'],
  'z-2': [1, '守卫', 4, 17, '首次受击减伤 4'],
  'table-02': [1, '斗士', 5, 15, '半血及以下攻击 +2'],
  'z-1': [1, '斗士', 5, 14, '站前排生命 +3'],
  peashooter: [1, '射手', 5, 11, '每第 3 拍攻击 +3'],
  sunflower: [1, '辅助', 3, 14, '每 2 拍治疗弱友 5 点'],
  'z-3': [2, '守卫', 4, 22, '每次受到攻击减伤 1'],
  'p-9': [2, '斗士', 6, 17, '前排首击攻击 +3'],
  'z-20': [2, '斗士', 6, 18, '站前排攻击后排时攻击 +3'],
  'small-classic-01': [2, '射手', 5, 14, '偶数拍命中使对手下拍攻击 −3'],
  'p-27': [2, '射手', 6, 12, '偶数拍攻击 +3'],
  'z-4': [2, '辅助', 4, 16, '开场给所有前排加 5 点护盾'],
  'p-29': [3, '守卫', 4, 26, '开场同路友军含自己护盾 +5'],
  'z-212': [3, '斗士', 8, 21, '站前排时首击前排攻击 +3'],
  'z-28': [3, '斗士', 7, 22, '友军退场时前排攻击 +2，后排 +1，最多叠三次'],
  'p-19': [3, '射手', 7, 14, '命中使对手下拍攻击 −2'],
  'p-23': [3, '射手', 6, 16, '每第 3 拍攻击 +8'],
  'p-13': [3, '辅助', 5, 18, '开场前排护盾 +3，每 2 拍给弱友加 5 点护盾'],
};
export const traps = {
  'p-6': '首次受击，取消最强一击',
  'p-4': '前排首次受击，反伤最强攻击者 7 点',
  'p-10': '后排首次受击，加 8 点护盾',
  'p-11': '同拍被集火，反伤每个攻击者 4 点',
  'p-15': '首次受击，攻击者下拍攻击 −4',
  'table-09': '开场移除对面同路每人最多 6 点盾',
};
export const bonds = {
  守卫: [2, '守卫开场护盾 +5'], 斗士: [2, '斗士从第二拍起攻击 +2'],
  射手: [2, '后排射手攻击 +1'], 辅助: [2, '每 3 拍前排恢复 3 点'],
  神秘埃及: [3, '后排开场护盾 +5'], 海盗港湾: [3, '全队首击攻击 +2'],
};
const card = id => id ? { id, rank: 1 } : null;
export function setup() {
  return {
    slots: ['table-02','table-07',null,'small-classic-01','peashooter',null,
      'table-07',null,null,null,null].map(card),
    enemy: ['z-3','p-9',null,'sunflower','p-27',null].map(card),
    shop: ['table-07','p-19','z-2','p-9','sunflower'],
    hand: ['p-4','p-6','p-10'], covers: [null,null,null,'p-10',null,'p-11'], coins: 3,
  };
}

export function rulesFor(round=4) {
  return {
    limit: Math.min(6, 3 + Math.floor((round-1)/2)),
    traps: round < 3 ? 1 : 2,
    income: round < 5 ? 5 : 6,
    base: round < 5 ? 1 : round < 7 ? 2 : 3,
    cap: round < 5 ? 4 : round < 7 ? 6 : 7,
  };
}

export function rollShop(random = Math.random, round=4) {
  const [one,two] = round < 3 ? [.65,1] : round < 5 ? [.45,.85] : [.30,.70];
  return Array.from({length: 5}, () => {
    const roll = random();
    const cost = roll < one ? 1 : roll < two ? 2 : 3;
    const pool = Object.keys(roles).filter(id => roles[id][0] === cost);
    return pool[Math.floor(random()*pool.length)];
  });
}

export function buy(state, index) {
  const id = state.shop[index];
  if (!id || state.coins < roles[id][0]) return false;
  const slots = [...state.slots, card(id)];
  let merged = -1;
  for (let rank = 1; rank < 3; rank++) {
    const same = slots.flatMap((u,i) => u?.id === id && u.rank === rank ? [i] : []);
    if (same.length < 3) break;
    merged = same[0];
    slots[merged] = { id, rank: rank+1 };
    slots[same[1]] = slots[same[2]] = null;
  }
  const spare = slots.pop();
  if (spare) {
    const bench = slots.indexOf(null,6);
    if (bench < 0) return false;
    slots[bench] = spare;
  }
  state.coins -= roles[id][0];
  state.shop[index] = null;
  state.slots = slots;
  return {merged};
}

export function deploy(state, from, to) {
  const next = [...state.slots];
  if (!next[from] || from === to) return false;
  [next[from],next[to]] = [next[to],next[from]];
  if (next.slice(0,6).filter(Boolean).length > rulesFor(state.round).limit) return false;
  state.slots = next;
  return true;
}

export function cover(state,id,lane) {
  if (!state.hand.includes(id) || lane < 0 || lane > 2) return false;
  const next = state.covers.map((old,i) => i < 3 && old === id ? null : old);
  next[lane] = state.covers[lane] === id ? null : id;
  if (next.slice(0,3).filter(Boolean).length > rulesFor(state.round).traps) return false;
  state.covers = next;
  return true;
}

export function synergies(team, cards) {
  const counts = {};
  for (const id of new Set(team.filter(Boolean).map(u => u.id))) {
    for (const label of [roles[id][1],cards[id].world]) counts[label] = (counts[label] || 0)+1;
  }
  return Object.keys(bonds).filter(k => counts[k] >= bonds[k][0]);
}

const front = i => i%6 < 3;
const side = i => i < 6 ? 0 : 1;
const living = (units,s) => units.filter(u => u?.hp > 0 && side(u.i) === s);
const snapshot = units => units.map(u => u && {...u});

export const rankScale = [0,1,1.50,2.6];
// A saved pre-update result must replay with the rules used at settlement.
function oldReplay(state) {
  return ['review','done'].includes(state.phase) && !state.records?.at(-1)?.rules;
}

export function prepare(state, cards) {
  const legacy = oldReplay(state);
  const teams = [state.slots.slice(0,6),state.enemy];
  const buffs = teams.map(t => synergies(t,cards));
  const units = teams.flat().map((u,i) => {
    if (!u) return null;
    const {id,rank} = u;
    const [,job,atk,hp] = roles[id];
    const scale = legacy && rank===2 ? 1.65 : rankScale[rank];
    const active = buffs[side(i)];
    const max = Math.floor(hp*scale) + (id === 'z-1' && front(i) ? 3 : 0);
    const baseAttack = legacy && ['z-4','sunflower','p-13'].includes(id) ? atk-1 : atk;
    const attack = Math.floor(baseAttack*scale) + (job === '射手' && !front(i) && active.includes('射手') ? 1 : 0);
    let shield = id === 'table-07' ? 4 : 0;
    if (job === '守卫' && active.includes(job)) shield += 5;
    if (!front(i) && active.includes('神秘埃及')) shield += 5;
    return {i,id,rank,job,hp:max,max,attack,shield,weak:0,hit:false};
  });
  for (const u of units.filter(Boolean)) {
    for (const ally of living(units,side(u.i))) {
      if (u.id === 'z-4' && front(ally.i)) ally.shield += legacy?3:5;
      if (!legacy && u.id==='p-13' && front(ally.i)) ally.shield+=3;
      if (u.id === 'p-29' && u.i%3 === ally.i%3) ally.shield += 5;
    }
  }
  return {units,buffs};
}

export function target(units,i) {
  const score = u => Math.abs(i%3-u.i%3)*10 + (u.i%3)*2 + Number(!front(u.i));
  return living(units,1-side(i)).sort((a,b) => score(a)-score(b))[0];
}

function damage(u,v,beat,buffs,fallen,legacy) {
  let n = u.attack - u.weak;
  if (beat === 1 && buffs.includes('海盗港湾')) n += 2;
  if (beat > 1 && u.job === '斗士' && buffs.includes('斗士')) n += 2;
  if (u.id === 'table-02' && 2*u.hp <= u.max) n += 2;
  if (u.id === 'peashooter' && beat%3 === 0) n += 3;
  if (u.id === 'p-9' && (legacy || front(u.i)) && beat === 1) n += 3;
  if (u.id === 'z-20' && (legacy || front(u.i)) && !front(v.i)) n += 3;
  if (u.id === 'p-27' && beat%2 === 0) n += 3;
  if (u.id === 'z-212' && beat === 1 && (legacy || front(u.i)) && front(v.i)) n += legacy?5:3;
  if (u.id === 'z-28') n += Math.min(3,fallen)*(legacy || front(u.i) ? 2 : 1);
  if (u.id === 'p-23' && beat%3 === 0) n += 8;
  return Math.max(1,n - Number(v.id === 'z-3'));
}

// Resolve a round before rendering. Playback, pause and scrubbing never mutate the setup.
export function battle(state,cards) {
  const {units,buffs} = prepare(state,cards);
  const legacy=oldReplay(state);
  const original = [0,1].map(s => living(units,s).length);
  const frames = [];
  const used = Array(6).fill(false);
  const name = u => cards[u.id].name;
  const start = snapshot(units);
  for (let beat=1; beat<=12 && living(units,0).length && living(units,1).length; beat++) {
    const hits = [], flips = [], log = [], loss = Array(12).fill(0);
    const absorb = Array(12).fill(0), heals = [], shields = [];
    const alive = units.filter(u => u?.hp > 0);
    for (const u of alive) {
      const v = target(units,u.i), s = side(u.i);
      const amount = damage(u,v,beat,buffs[s],original[s]-living(units,s).length,legacy);
      hits.push({from:u.i,to:v.i,amount});
      u.weak = 0;
    }
    state.covers.forEach((id,k) => {
      if (!id || used[k]) return;
      const s = Math.floor(k/3), lane = k%3;
      const incoming = hits.filter(h => side(h.to) === s && h.to%3 === lane)
        .sort((a,b) => b.amount-a.amount);
      const top = incoming[0];
      let effect;
      if (id === 'table-09' && beat === 1) {
        const opponents = living(units,1-s).filter(u => u.i%3 === lane && u.shield);
        if (!opponents.length) return;
        for (const u of opponents) u.shield = Math.max(0,u.shield-6);
        effect = '削弱对面护盾';
      } else if (!top) return;
      else if (id === 'p-6') {
        top.cancel = true;
        effect = '挡下'+name(units[top.from])+'的 '+top.amount+' 点伤害';
      } else if (id === 'p-4' && front(top.to)) {
        loss[top.from] += 7;
        effect = '反伤'+name(units[top.from])+' 7 点';
      } else if (id === 'p-10' && !front(top.to)) {
        units[top.to].shield += 8;
        effect = '后排护盾 +8';
      } else if (id === 'p-11' && incoming.length >= 2) {
        incoming.forEach(h => loss[h.from]+=4);
        effect = '反伤每名攻击者 4 点';
      } else if (id === 'p-15') {
        incoming.forEach(h => units[h.from].weak=4);
        effect = '下拍攻击 −4';
      } else return;
      used[k] = true;
      flips.push({k,id,effect});
    });
    for (const h of hits) {
      if (h.cancel) continue;
      const u = units[h.from], v = units[h.to];
      if (v.id === 'z-2' && !v.hit) h.amount = Math.max(1,h.amount-4);
      v.hit = true;
      loss[v.i] += h.amount;
      if (u.id === 'p-19') v.weak = Math.max(v.weak,2);
      if (u.id === 'small-classic-01' && beat%2 === 0) v.weak = Math.max(v.weak,3);
    }
    for (const u of alive) {
      const blocked = Math.min(loss[u.i],u.shield);
      u.shield -= blocked;
      absorb[u.i] = blocked;
      u.hp = Math.max(0,u.hp-loss[u.i]+blocked);
      if (!u.hp) log.push(name(u)+'退场');
    }
    for (const s of [0,1]) {
      const team = living(units,s);
      const weak = [...team].sort((a,b) => a.hp/a.max-b.hp/b.max)[0];
      for (const u of team) {
        if (u.id === 'sunflower' && beat%(legacy?3:2) === 0) {
          const hp = Math.min(weak.max,weak.hp+(legacy?4:5));
          if (hp > weak.hp) heals.push({to:weak.i,by:u.i,amount:hp-weak.hp});
          weak.hp = hp;
          log.push(name(weak)+'受治疗');
        }
        if (u.id === 'p-13' && beat%2 === 0) {
          weak.shield += 5;
          shields.push({to:weak.i,by:u.i,amount:5});
        }
        if (buffs[s].includes('辅助') && front(u.i) && beat%3 === 0) {
          const hp = Math.min(u.max,u.hp+3);
          if (hp > u.hp) heals.push({to:u.i,by:u.i,amount:hp-u.hp});
          u.hp = hp;
        }
      }
    }
    frames.push({beat,hits,flips,loss,absorb,heals,shields,log,used:[...used],units:snapshot(units)});
  }
  const teams = [living(units,0),living(units,1)];
  const sum = t => t.reduce((n,u)=>n+u.hp,0);
  const winner = Math.sign(teams[0].length-teams[1].length || sum(teams[0])-sum(teams[1]));
  const {base,cap} = rulesFor(state.round);
  const cost = winner ? Math.min(cap,base+teams[winner>0?0:1].length) : 0;
  return {start,frames,winner,cost,teams};
}
