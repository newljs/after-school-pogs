import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {battle, roles, rankScale, rulesFor, setup} from './engine.mjs';
import {levels, levelIds, botIncome, levelConfig, startGame, opening, nextRound, settle, validGame} from './match.mjs';
import * as engine from './engine.mjs';

const pool=JSON.parse(readFileSync(new URL('../实物圆卡重绘/manifest.json',import.meta.url),'utf8')).cards;
const cards=Object.fromEntries(pool.map(c=>[c.id,c]));

test('Four tiers load, save and round-trip; unknown tiers are refused',()=>{
  assert.deepEqual(levelIds,['rookie','standard','hard','nightmare']);
  for (const level of levelIds) {
    const g=startGame(cards,level,7);
    assert.equal(g.level,level);
    assert.ok(validGame(g));
    assert.deepEqual(g,startGame(cards,level,7));
    assert.ok(validGame(JSON.parse(JSON.stringify(g))));
  }
  assert.equal(startGame(cards,'impossible',7).level,'rookie');
  assert.equal(levelConfig('impossible').label,'新手');
  const broken=startGame(cards,'hard',11);
  broken.level='grandmaster';
  assert.equal(validGame(broken),false);
  // Older saves keep working: rookie and standard still validate untouched.
  for (const level of ['rookie','standard']) assert.ok(validGame(startGame(cards,level,3)));
});

test('Only the computer gains coins on harder tiers',()=>{
  const base=rulesFor(5).income;
  assert.deepEqual(levelIds.map(level=>botIncome(level,5)),[base,base,base+1,base+2]);
  assert.deepEqual(levelIds.map(level=>levels[level].stars),[1,2,3,4]);
  for (const level of levelIds) {
    const g=startGame(cards,level,3);
    assert.equal(g.coins,5);
    assert.ok(opening(g));
    assert.ok(settle(g,cards));
    const before=g.coins;
    assert.ok(nextRound(g,cards));
    assert.equal(g.coins,before+rulesFor(2).income);
    assert.ok(validGame(g));
  }
});

test('Every tier plays to a finish without breaking the save contract',()=>{
  for (const level of levelIds) {
    const g=startGame(cards,level,23);
    assert.ok(opening(g));
    let rounds=0;
    while (g.phase!=='done' && rounds++<9) {
      assert.ok(settle(g,cards));
      assert.ok(validGame(g));
      if (g.phase==='done') break;
      assert.ok(nextRound(g,cards));
      assert.ok(validGame(g));
    }
    assert.ok(g.records.length>0);
    assert.ok(g.hp.every(n=>Number.isInteger(n)&&n>=0&&n<=20));
    assert.ok(g.records.every(r=>r.hp.length===2));
  }
});

test('Harder tiers field stronger tables by the late rounds',()=>{
  const power=u=>(roles[u.id][2]*2.5+roles[u.id][3])*rankScale[u.rank];
  // Same opening-only player for every tier, so only the computer's growth differs.
  const average=level=>{
    let sum=0;
    for (let seed=0;seed<16;seed++) {
      const g=startGame(cards,level,seed);
      assert.ok(opening(g));
      for (let round=1;round<6 && g.phase!=='done';round++) {
        settle(g,cards);
        if (g.phase!=='done') nextRound(g,cards);
      }
      sum+=g.enemy.filter(Boolean).reduce((n,u)=>n+power(u),0);
    }
    return sum/16;
  };
  const [rookie,standard,hard,nightmare]=levelIds.map(average);
  assert.ok(standard>rookie,'standard outgrows rookie');
  assert.ok(hard>standard,'hard outgrows standard');
  assert.ok(nightmare>hard,'nightmare outgrows hard');
});

test('Frames report absorbed shield and healing for the effects layer',()=>{
  const run=battle(setup(),cards);
  assert.ok(run.frames.length>0);
  let healed=false;
  for (const f of run.frames) {
    assert.equal(f.absorb.length,12);
    assert.ok(Array.isArray(f.heals)&&Array.isArray(f.shields));
    for (let i=0;i<12;i++) {
      assert.ok(f.absorb[i]>=0 && f.absorb[i]<=f.loss[i],'absorb is part of the incoming hit');
    }
    for (const heal of f.heals) {
      assert.ok(heal.amount>0 && Number.isInteger(heal.to) && Number.isInteger(heal.by));
      healed=true;
    }
    for (const shield of f.shields) assert.ok(shield.amount>0);
  }
  assert.ok(healed,'sunflower must heal on an even beat');
  assert.ok(run.frames.some(f=>f.absorb.some(n=>n>0)),'shielded hits must expose the absorbed part');
});
