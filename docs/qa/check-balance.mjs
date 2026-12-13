// Run with node docs/qa/check-balance.mjs. No browser profile or save file is opened.
import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {makeBox,newGame,buyPack,tearPack,revealCard,collectPack,refreshDailyBox,refreshPool,
  startMatch,recordStrike,timedShot,evaluateStrike,parseSave,STARTER_CARDS} from '../../game-state.mjs';
import {startGame,opening,settle,nextRound,fillBench,validGame,refreshPrice,reroll} from '../../battle/match.mjs';
import {roles,traps,battle,buy,cover,rulesFor,synergies,setup} from '../../battle/engine.mjs';
const base=new URL('../../实物圆卡重绘/',import.meta.url);
const {cards:pool,back,packaging}=JSON.parse(readFileSync(new URL('manifest.json',base),'utf8'));
const cards=Object.fromEntries(pool.map(c=>[c.id,c]));
const ids=Object.keys(roles), labels=Object.keys(traps);
const result={};
function generator(seed) {
  return () => {
    seed=(seed+0x6D2B79F5)>>>0;
    let x=Math.imul(seed^seed>>>15,seed|1);
    x^=x+Math.imul(x^x>>>7,x|61);
    return ((x^x>>>14)>>>0)/4294967296;
  };
}
const pick=(pool,r)=>pool[Math.floor(r()*pool.length)];
const fixed=n=>+n.toFixed(3);
const tally=(obj,k,n=1)=>obj[k]=(obj[k]??0)+n;
const avg=(v,n)=>fixed(v/n);
const pct=(v,n)=>avg(100*v,n);
const tiers={};
for(const c of pool) tally(tiers,c.tier);
result.assets={total:pool.length,uniqueIds:Object.keys(cards).length,uniqueNames:new Set(pool.map(c=>c.name)).size,
  tiers,missing:[...pool,...packaging,back].filter(c=>!existsSync(new URL(c.file,base))).map(c=>c.file),
  combat:ids.length+labels.length};
function packTest() {
  const rng=generator(14000);
  const save=newGame(pool,rng);
  assert.ok(buyPack(save,0)); assert.equal(buyPack(save,1),false);
  tearPack(save);revealCard(save,0);
  assert.equal(revealCard(save,0),false);
  const pending=structuredClone(save.pending);
  assert.ok(refreshDailyBox(save,pool,save.boxDay+1));
  assert.equal(refreshDailyBox(save,pool,save.boxDay),false);
  assert.deepEqual(save.pending,pending);
  for(let i=1;i<5;i++)revealCard(save,i);
  assert.ok(collectPack(save));assert.equal(collectPack(save),false);
  assert.equal(Object.values(save.owned).reduce((a,b)=>a+b),8);
  assert.ok(startMatch(save,STARTER_CARDS,pool,rng));
  for(let i=0;i<6;i++){assert.ok(recordStrike(save,i,true));assert.equal(recordStrike(save,i,true),false);}
  assert.equal(save.coins,3);
  const old=newGame(pool.slice(0,-1),rng);buyPack(old,2);
  const pack=structuredClone(old.pending);
  assert.ok(refreshPool(old,pool,rng));assert.deepEqual(pack,old.pending);
  assert.ok(parseSave(JSON.stringify(old),pool));
  const counts={}, rarity={}, n=2000;
  let withRare=0,duplicates=0;
  for(let i=0;i<n;i++){
    const box=makeBox(pool,rng), all=new Set(STARTER_CARDS);
    let champions=0;
    for(const {cards:pack} of box) {
      let high=false;
      for(const id of pack) {
        const tier=cards[id].tier;
        tally(counts,tier);
        if(['黑金','勇士'].includes(tier))high=true;
        if(tier==='勇士')champions++;
        all.add(id);
      }
      withRare+=Number(high);
      if(new Set(pack).size<5) duplicates++;
    }
    tally(rarity,champions===0?'noChampion':'withChampion');
    tally(rarity,'distinct',all.size);
  }
  const fullTimes=[],collection={};
  for(let i=0;i<3000;i++){
    const bag=new Set(STARTER_CARDS);
    let packs=0;
    while(bag.size<pool.length && packs<2000){
      for(const p of makeBox(pool,rng,packs===0)) {
        p.cards.forEach(id=>bag.add(id));
        packs++;
        if([1,3,10,40,80,120,200].includes(packs))tally(collection,packs,bag.size);
        if(bag.size===pool.length)break;
      }
    }
    for(const k of [1,3,10,40,80,120,200])if(k>packs)tally(collection,k,pool.length);
    fullTimes.push(packs);
  }
  fullTimes.sort((a,b)=>a-b);
  return {ordinaryPacks:40*n,counts,highPct:pct(withRare,40*n),duplicatesPct:pct(duplicates,40*n),
    noChampionBoxPct:pct(rarity.noChampion,n),meanKindsByPack:Object.fromEntries(Object.entries(collection).map(([k,v])=>[k,avg(v,3000)])),
    fullAlbumPacks:{p10:fullTimes[300],median:fullTimes[1500],p90:fullTimes[2700],censored:fullTimes.filter(v=>v===2000).length}};
}
result.packs=packTest();
function arena(){
  const rng=generator(703);
  let success=0;
  const n=100000;
  for(let i=0;i<n;i++) {
    const edge=rng()<.78, precision=rng();
    const timing=precision<.30?.625:precision<.78?.43+rng()*.32:.22;
    if(evaluateStrike(timedShot({x:edge?-.85:-.25,y:rng()*.18-.09},timing),'经典','经典').flip)success++;
  }
  const radius={};
  for(const r of [.55,.6,.7,.78,.86,.95,1,1.1,1.15]) {
    const masks=['经典','勇士'].map(t=>Array.from({length:10000},(_,i)=>evaluateStrike(timedShot({x:r,y:0},(i+.5)/10000),t,'经典').flip).filter(Boolean).length);
    radius[r]=masks.map(x=>pct(x,10000));
  }
  return {cpuFlipPct:pct(success,n),radiusUniformTimePct:radius};
}
result.arena=arena();
const practice=setup();
result.practice={};
for(const merge of [false,true]) {
  const freq=[0,0,0];
  let best=0,solutions=[];
  for (const a of [-1,0,1,2]) for(const b of [-1,0,1,2]) for(const c of [-1,0,1,2]){
    const used=[a,b,c].filter(x=>x>=0);
    if(new Set(used).size!==used.length||used.length>2)continue;
    const s=structuredClone(practice);
    if(merge)buy(s,0);
    [a,b,c].forEach((x,i)=>{if(x>=0)cover(s,s.hand[x],i)});
    const run=battle(s,cards);
    freq[run.winner+1]++;
    if(run.teams[0].length>best){best=run.teams[0].length;solutions=[];}
    if(run.teams[0].length===best)solutions.push([a,b,c]);
  }
  result.practice[merge?'merge':'hold']={lossDrawWin:freq,best,solutions:solutions.length};
}

// Fixed deck choices, with no inspection of covered enemy cards.
const seedSource=generator(1138);
const seeds=Array.from({length:1000},()=>Math.floor(seedSource()*2**32));
const triggers={},synergy={},common={},botUsage={};
function shop(g) {
  let merged=false;
  const order=g.shop.flatMap((id,i)=>id?[[i,g.slots.filter(u=>u?.id===id && u.rank===1).length*10+roles[id][0]]]:[])
    .sort((a,b)=>b[1]-a[1]);
  for(const [i] of order){
    const id=g.shop[i];
    if(g.slots.filter(Boolean).length<rulesFor(g.round).limit||g.slots.some(u=>u?.id===id&&u.rank===1)) {
      if(buy(g,i)?.merged>=0) merged=true;
      fillBench(g);
    }
  }
  fillBench(g);
  return merged;
}
function matches(level,policy) {
  let games=0,rounds=0,ending=0,twoByFive=0,reachFive=0,three=0,turns=0,time=0,coins=0,cpuCoins=0,cpuShort=0,
    cpuSame=0,equal=0,posChange=0,trapChange=0,reachedCap=0,cpuTurn1=0,prev2=0,firstWin=0,afterLead=0,lead=0;
  const freq=[0,0,0];
  for(const seed of seeds) {
    const g=startGame(cards,level,seed);
    games++;
    let prev,rank3=false,rank2=false,lead3=false;
    const startEnemy=JSON.stringify(g.enemy);
    do {
      const {limit,traps:cap}=rulesFor(g.round);
      if(g.round===1)assert.ok(opening(g));
      if(policy!=='idle')shop(g);
      if((policy==='refresh' || (policy==='late' && g.round>=5)) && g.coins>=4 && reroll(g))shop(g);
      if(['cover','refresh','late'].includes(policy))for(let i=0;i<cap;i++)cover(g,g.hand[i],1-i);
      if(policy==='cover') {
        assert.ok(validGame(g));
        const formations=g.slots.slice(0,6);
        const same=JSON.stringify(formations);
        if(same===prev)equal++;
        prev=same;
        for(const tag of synergies(formations,cards))tally(synergy,tag);
        for(const u of formations)if(u)tally(common,u.id);
        for(const u of g.enemy)if(u)tally(botUsage,level+':'+u.id);
        if(g.round===2 && JSON.stringify(g.enemy)===startEnemy)cpuSame++;
        if(g.round===1 && !g.enemy[2]&&!g.enemy[5])cpuTurn1++;
        const ab=battle({...g,covers:[null,null,null,...g.covers.slice(3)]},cards);
        const alt=battle({...g,slots:[...formations.slice(3),...formations.slice(0,3),...g.slots.slice(6)]},cards);
        const actual=battle(g,cards);
        if(ab.winner!==actual.winner)trapChange++;
        if(alt.winner!==actual.winner)posChange++;
        for(const [i,id] of g.covers.slice(0,3).entries())if(id) {
          const t=triggers[id]??={placed:0,used:0,modified:0,better:0};
          t.placed++;
          if(actual.frames.at(-1).used[i])t.used++;
          const next=[...g.covers];next[i]=null;
          const counter=battle({...g,covers:next},cards);
          if(counter.winner!==actual.winner)t.modified++;
          if(counter.winner<actual.winner)t.better++;
        }
      }
      if(g.enemy.filter(Boolean).length<limit)cpuShort++;
      if(g.slots.some(u=>u?.rank===3))rank3=true;
      if(g.slots.some(u=>u?.rank>=2))rank2=true;
      if(g.round===5){reachFive++;twoByFive+=Number(rank2);}
      const run=settle(g,cards);
      if(g.round===1 && run.winner===1)firstWin++;
      if(g.round===3 && g.hp[0]>g.hp[1]){lead3=true;lead++;}
      rounds++;
      turns+=run.frames.length;
      time+=450+360*run.frames.length+run.frames.slice(0,-1).reduce((sum,f)=>sum+(f.flips.length?1660:1030),0);
      if(run.frames.length===12)reachedCap++;
      if(g.round===9)ending++;
    } while(nextRound(g,cards));
    if(lead3&&g.result===1)afterLead++;
    prev2+=Number(rank2);three+=Number(rank3);coins+=g.coins;cpuCoins+=g.bot.coins;
    freq[g.result+1]++;
  }
  return {games,lossDrawWin:freq,winPct:pct(freq[2],games),rounds,meanRounds:avg(rounds,games),
    ninthPct:pct(ending,games),animationSec:avg(time,games*1000),meanBeats:avg(turns,rounds),
    capPct:pct(reachedCap,rounds),meanCoins:avg(coins,games),botCoins:avg(cpuCoins,games),
    botShortPct:pct(cpuShort,rounds),twoByFivePct:pct(twoByFive,reachFive),reachFive,rank3:three,rank2:prev2,
    winR1:firstWin,leadR3:lead,winAfterLeading:lead?pct(afterLead,lead):null,
    ...(policy==='cover'?{rightEmptyR1:cpuTurn1,unchangedR2:cpuSame,samePlayerPct:pct(equal,rounds-games),
      noTrapChangePct:pct(trapChange,rounds),swapChangePct:pct(posChange,rounds)}:{})};
}
result.games={};
for(const level of ['rookie','standard'])for(const policy of ['idle','shop','cover','refresh','late'])result.games[level+'_'+policy]=matches(level,policy);
Object.assign(result,{triggers,synergy,common,botUsage});

// Same four-card formation apart from one tested slot, held to the same price.
// Pair every unit with all five alternatives; reverse sides to check symmetry.
const unit=id=>id?{id,rank:1}:null;
function duel(){
  const out={},rand=generator(1338);
  const record=(id,slot,w)=>{
    const line=out[id]??={front:[0,0,0],back:[0,0,0]};
    line[slot][w+1]++;
  };
  for(const [i,id] of ids.entries()) for(const other of ids.slice(i+1)) {
    if(roles[id][0]!==roles[other][0])continue;
    for (let j=0;j<200;j++) {
      const pool=ids.filter(v=>![id,other].includes(v));
      const lineup=[null,null,null,null,null,null];
      const index=j%2?4:1;
      for (const pos of [0,1,3,4]) if(pos!==index) lineup[pos]=unit(pool.splice(Math.floor(rand()*pool.length),1)[0]);
      const slots=lineup.slice(),enemy=lineup.slice();
      slots[index]=unit(id);enemy[index]=unit(other);
      const game={slots,enemy,covers:Array(6).fill(null)};
      const {winner}=battle(game,cards);
      assert.ok(winner===-battle({...game,slots:enemy,enemy:slots},cards).winner);
      record(id,j%2?'back':'front',winner);
      record(other,j%2?'back':'front',-winner);
    }
  }
  const score=([l,d,w])=>pct(w+d*.5,w+l+d);
  return Object.fromEntries(ids.map(id=>{
    const {front,back}=out[id];
    return [cards[id].name,[roles[id][0],score(front),score(back),fixed((score(front)+score(back))/2)]];
  }));
}
result.duel=duel();

// Attribute the immediate effect of each extra shop on its own actual before/after board.
// Prices/hand/enemy are identical during each individual pair comparison.
const effects={};
for (const level of ['rookie','standard']) {
  const sample=effects[level]={};
  for(const seed of seeds){
    const g=startGame(cards,level,seed);
    do {
      if(g.round===1)opening(g);
      shop(g);
      for(let i=0;i<rulesFor(g.round).traps;i++)cover(g,g.hand[i],1-i);
      const n=()=>g.slots.slice(0,6).filter(Boolean).length;
      if(g.coins>=4){
        const before=battle(g,cards),count=n(),coins=g.coins;
        reroll(g);
        const merged=shop(g);
        const kind=merged?'upgrade':n()>count?'fill':g.coins<coins-refreshPrice(g)?'reserve':'pass';
        const after=battle(g,cards);
        const row=sample[kind]??={n:0,better:0,worse:0};
        row.n++;
        if(after.winner>before.winner)row.better++;
        if(after.winner<before.winner)row.worse++;
      }
      settle(g,cards);
    }while(nextRound(g,cards));
  }
}
result.reroll=effects;
// Move the same player trio as a group to test whether a fixed lane bias is learnable.
const first={};
for(const level of ['rookie','standard']){
  const a=first[level]={};
  for(const seed of seeds){
    const g=startGame(cards,level,seed);
    opening(g);
    const original=g.slots.slice(0,6);
    for(const [k,permutation] of Object.entries({default:[0,1,2],leftRight:[2,1,0],pushLeft:[1,0,2],pushRight:[2,0,1],
      swapRight:[0,2,1],rotateLeft:[1,2,0],allFront:[0,1,2]})){
      const slots=[...permutation,...permutation.map(i=>i+3)].map(i=>original[i]);
      if(k==='allFront'){slots[2]=slots[4];slots[4]=null;}
      const win=battle({...g,slots},cards).winner;
      (a[k]??=[0,0,0])[win+1]++;
    }
  }
}
result.first=first;
// Three copies of a one-coin unit vs one three-coin unit of the same class.
const upgrade={};
const draws=generator(14601);
for(const id of ids.filter(x=>roles[x][0]===1)){
  const peers=ids.filter(x=>roles[x][0]===3&&roles[x][1]===roles[id][1]);
  const counts=upgrade[cards[id].name]=[0,0,0];
  for(let j=0;j<1000;j++){
    const enemyId=pick(peers,draws);
    const at=['辅助','射手'].includes(roles[id][1])?4:1;
    const options=ids.filter(k=>k!==id&&k!==enemyId);
    const slots=Array(6).fill(null);
    for(const i of [0,1,3,4])if(i!==at) slots[i]=unit(options.splice(Math.floor(draws()*options.length),1)[0]);
    const enemy=slots.slice();
    slots[at]={id,rank:2};
    enemy[at]=unit(enemyId);
    counts[battle({slots,enemy,covers:Array(6).fill(null)},cards).winner+1]++;
  }
}
result.upgrade=upgrade;
console.log(JSON.stringify(result,null,2));
