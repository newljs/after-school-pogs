import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {battle,buy,cover,deploy,prepare,roles,setup,synergies,target,traps} from './engine.mjs';

const base = new URL('../实物圆卡重绘/',import.meta.url);
const {cards:pool} = JSON.parse(readFileSync(new URL('manifest.json',base),'utf8'));
const cards = Object.fromEntries(pool.map(c=>[c.id,c]));

test('Each role and ambush uses an existing card',()=>{
  for (const id of [...Object.keys(roles),...Object.keys(traps)]) {
    assert.ok(existsSync(new URL(cards[id].file,base)),id);
  }
});

test('Reference round: simultaneous attacks, healing, retaliation and no mutation',()=>{
  const s=setup();
  cover(s,'p-4',0);
  cover(s,'p-6',1);
  const before=structuredClone(s);
  const result=battle(s,cards);
  assert.deepEqual(result.frames.map(f=>f.units.map(u=>u?.hp??0)),[
    [8,16,0,14,11,0,6,8,0,14,12,0],
    [1,1,0,14,11,0,0,0,0,14,12,0],
    [0,0,0,14,11,0,0,0,0,14,5,0],
    [0,0,0,11,2,0,0,0,0,13,0,0],
    [0,0,0,10,2,0,0,0,0,1,0,0],
    [0,0,0,7,2,0,0,0,0,0,0,0],
  ]);
  assert.equal(result.cost,3);
  assert.equal(result.winner,1);
  assert.deepEqual(result.frames.flatMap(f=>f.flips.map(x=>x.id)),['p-4','p-6','p-10']);
  assert.deepEqual(s,before);
  assert.deepEqual(result,battle(s,cards));
});

test('Opposite plans have different outcomes; merge keeps front slot',()=>{
  const s=setup();
  assert.equal(battle(s,cards).winner,-1);
  assert.equal(battle(s,cards).frames[1].units[1].hp,0);
  cover(s,'p-4',0);
  assert.equal(battle(s,cards).winner,-1);
  assert.equal(buy(s,0).merged,1);
  assert.equal(s.coins,2);
  assert.equal(s.slots[6],null);
  assert.equal(s.slots[1].rank,2);
  assert.equal(battle(s,cards).frames[1].units[1].hp,1);
  assert.equal(buy(s,0),false);
  assert.equal(buy(s,1),false);
  assert.equal(s.coins,2);
  cover(s,'p-6',0);
  cover(s,'p-4',1);
  assert.equal(battle(s,cards).teams[0].length,3);
});

test('Pre-update review still reconstructs its original result',()=>{
  const old=setup();
  cover(old,'p-4',0);
  cover(old,'p-6',1);
  const run=battle({...old,phase:'review',records:[{beats:5}]},cards);
  assert.equal(run.frames.length,5);
  assert.equal(run.cost,2);
  assert.equal(run.teams[0][0].hp,13);
});

test('Bench limits, lane retargeting and duplicate names',()=>{
  const s=setup();
  assert.equal(deploy(s,6,2),false);
  assert.equal(deploy(s,1,2),true);
  assert.equal(target(prepare(s,cards).units,7).i,4);
  assert.equal(deploy(s,4,5),true);
  assert.equal(target(prepare(s,cards).units,7).i,0);
  assert.equal(deploy(s,6,0),true);
  assert.deepEqual(synergies(s.slots.slice(0,6),cards),['射手']);
  s.slots.fill({id:'z-2',rank:1},7);
  const before=structuredClone(s);
  assert.equal(buy(s,4),false);
  assert.deepEqual(s,before);
  assert.equal(buy(s,0).merged,0);
});

test('Move, replace and remove a cover without touching the opponent',()=>{
  const s=setup();
  cover(s,'p-4',0);
  cover(s,'p-6',1);
  assert.equal(cover(s,'p-10',2),false);
  cover(s,'p-4',2);
  cover(s,'p-10',1);
  cover(s,'p-4',2);
  assert.deepEqual(s.covers,[null,'p-10',null,'p-10',null,'p-11']);
});

test('All six ambush types trigger at most once per lane',()=>{
  for (const id of Object.keys(traps)) {
    const s=setup();
    s.hand=[id];
    cover(s,id,0);
    const result=battle(s,cards);
    assert.equal(result.frames.flatMap(f=>f.flips).filter(f=>f.k===0).length,1,id);
    assert.ok(result.frames.length<=12);
  }
});
