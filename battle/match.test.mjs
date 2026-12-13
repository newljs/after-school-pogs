import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buy,cover,deploy,rulesFor} from './engine.mjs';
import {startGame,sell,reroll,opening,settle,nextRound,validGame,fillBench} from './match.mjs';
import {mergeProfile,readProfile,recordRound} from './save.mjs';
import {newGame,parseSave,buyPack,startMatch,STARTER_CARDS} from '../game-state.mjs';

const pool=JSON.parse(readFileSync(new URL('../实物圆卡重绘/manifest.json',import.meta.url),'utf8')).cards;
const cards=Object.fromEntries(pool.map(c=>[c.id,c]));

test('Opening shop, sale, refresh and limits',()=>{
  const g=startGame(cards,'rookie',3);
  assert.equal(g.coins,5);
  assert.deepEqual(g.hp,[20,20]);
  assert.ok(validGame(g));
  assert.equal(cover(g,g.hand[0],1),true);
  assert.equal(cover(g,g.hand[1],0),false);
  assert.equal(opening(g),true);
  assert.equal(g.coins,2);
  assert.equal(g.slots.slice(0,6).filter(Boolean).length,3);
  assert.ok(buy(g,3));
  assert.equal(deploy(g,6,2),false);
  assert.ok(sell(g,6));
  assert.equal(g.coins,2);
  const enemy=structuredClone(g.enemy);
  assert.ok(reroll(g));
  assert.deepEqual(g.enemy,enemy);
  assert.equal(g.coins,0);
  assert.ok(sell(g,0));
  assert.ok(sell(g,1));
  assert.equal(sell(g,4),false);
});

test('Unaffordable empty-board reroll never strands the player',()=>{
  const g=startGame(cards);
  assert.ok(reroll(g));
  assert.equal(reroll(g),false);
  assert.ok(buy(g,0));
  assert.ok(fillBench(g));
});

test('Deterministic nine-round match, restoring from JSON between each stage',()=>{
  let g=startGame(cards,'rookie',3);
  const orders=[[3],[0],[3],[1],[],[0,2],[2],[2],[]];
  for (let i=0;i<9;i++) {
    const rules=rulesFor(i+1);
    if (i===0) opening(g);
    for (const index of orders[i]) {
      assert.ok(buy(g,index));
      fillBench(g);
    }
    fillBench(g);
    for (let j=0;j<rules.traps;j++) assert.ok(cover(g,g.hand[j],1-j));
    assert.ok(validGame(g));
    const slots=structuredClone(g.slots);
    const coins=g.coins;
    const result=settle(g,cards);
    assert.ok(result);
    assert.equal(settle(g,cards),false);
    assert.equal(g.records.length,i+1);
    g=JSON.parse(JSON.stringify(g));
    assert.ok(validGame(g));
    if (i===8) break;
    assert.ok(nextRound(g,cards));
    assert.equal(nextRound(g,cards),false);
    assert.equal(g.coins,coins+rulesFor(i+2).income);
    assert.deepEqual(g.slots,slots);
    assert.deepEqual(g.covers.slice(0,3),[null,null,null]);
    assert.equal(g.covers.filter(Boolean).length,rulesFor(i+2).traps);
  }
  assert.deepEqual(g.hp,[7,1]);
  assert.equal(g.result,1);
  assert.equal(g.phase,'done');
  assert.equal(nextRound(g,cards),false);
});

test('Early defeat and final round tiebreak by remaining life',()=>{
  const g=startGame(cards,'standard',5);
  g.slots[0]={id:'sunflower',rank:1};
  g.hp=[1,20];
  settle(g,cards);
  assert.equal(g.result,-1);
  assert.equal(nextRound(g,cards),false);
  for (const [hp,expected] of [[[8,7],1],[[6,6],0],[[4,9],-1]]) {
    const tied=startGame(cards);
    tied.round=9;
    tied.hp=hp;
    tied.enemy=[{id:'p-9',rank:1},null,null,null,null,null];
    tied.slots[0]=tied.enemy[0];
    tied.covers.fill(null);
    assert.equal(settle(tied,cards).cost,0);
    assert.equal(tied.result,expected);
  }
});

test('Reward is once per day across tabs and preserves unrelated progress',()=>{
  const save=newGame(pool);
  buyPack(save,0);
  startMatch(save,STARTER_CARDS,pool);
  const original=structuredClone(save);
  for (const [revision,day,reward] of [['a',1,1],['b',1,1],['c',2,2]]) {
    const next=readProfile(save);
    const expected=next.revision;
    const g=startGame(cards);
    g.slots[0]={id:'z-212',rank:3};
    g.enemy=[{id:'sunflower',rank:1},null,null,null,null,null];
    g.covers.fill(null);
    g.hp=[20,1];
    settle(g,cards);
    next.game=g;
    next.revision=revision;
    recordRound(next,g,day);
    assert.ok(mergeProfile(save,expected,next));
    assert.equal(mergeProfile(save,expected,next),false);
    assert.equal(save.coins,original.coins+reward);
    assert.deepEqual(save.match,original.match);
    assert.deepEqual(save.owned,original.owned);
    assert.deepEqual(save.pending,original.pending);
    assert.ok(readProfile(parseSave(JSON.stringify(save),pool)).game);
  }
  assert.equal(save.brawl.wins,3);
  assert.equal(save.brawl.appearances['z-212'],3);
  save.brawl.game.round=10;
  assert.equal(readProfile(save).game,null);
  assert.equal(readProfile(save).rewardDay,2);
});
