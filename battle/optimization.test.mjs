import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SAVE_KEY, newGame, buyPack, tearPack, revealCard, startMatch, STARTER_CARDS} from '../game-state.mjs';
import {BACKUP_KEY, RECOVERY_KEY, readStored, writeStored, recoverStored} from '../save-storage.mjs';
import {startGame, opening, nextRound, refreshPrice, reroll, settle} from './match.mjs';

const pool=JSON.parse(readFileSync(new URL('../实物圆卡重绘/manifest.json',import.meta.url),'utf8')).cards;
const cards=Object.fromEntries(pool.map(c=>[c.id,c]));
function storage() {
  const entries=new Map();
  return {
    getItem:key=>entries.get(key)??null,
    setItem(key,value) {
      if (key===this.blocked) throw Error('quota');
      entries.set(key,value);
    }
  };
}

test('Truncated box keeps pending reveals, match and brawl, even when the last pack is missing',()=>{
  for (const mirror of [false,true]) {
    const db=storage(), g=newGame(pool);
    if (mirror) writeStored(db,g,pool);
    buyPack(g,39);
    tearPack(g);
    revealCard(g,0);
    startMatch(g,STARTER_CARDS,pool);
    g.brawl={version:1,game:startGame(cards,'standard',5)};
    const expected=structuredClone(g);
    g.box.pop();
    const raw=JSON.stringify(g);
    db.setItem(SAVE_KEY,raw);
    const entry=readStored(db,pool);
    assert.equal(entry.status,'repaired');
    assert.ok(recoverStored(db,entry,pool));
    assert.equal(db.getItem(RECOVERY_KEY),raw);
    const {save}=readStored(db,pool);
    assert.equal(save.box[39].bought,true);
    if (!mirror) expected.box[39]=save.box[39];
    assert.deepEqual(save,expected);
  }
});

test('Invalid data cannot overwrite the original on quota failure or a concurrent write',()=>{
  const db=storage(), g=newGame(pool);
  db.setItem(SAVE_KEY,'{');
  assert.equal(readStored(db,pool).status,'invalid');
  assert.equal(db.getItem(SAVE_KEY),'{');
  writeStored(db,g,pool);
  db.setItem(SAVE_KEY,'');
  const entry=readStored(db,pool);
  assert.equal(entry.status,'restored');
  db.blocked=RECOVERY_KEY;
  assert.throws(()=>recoverStored(db,entry,pool),/quota/);
  assert.equal(db.getItem(SAVE_KEY),'');
  db.blocked=BACKUP_KEY;
  g.coins=99;
  assert.equal(writeStored(db,g,pool),false);
  assert.equal(recoverStored(db,entry,pool),false);
  assert.equal(readStored(db,pool).save.coins,99);
});

test('Newer versions stay untouched, damaged inventory and invalid turns fall back to mirror',()=>{
  const db=storage(), g=newGame(pool);
  writeStored(db,g,pool);
  for (const patch of [{version:2},{poolVersion:g.poolVersion+'|unknown'},{brawl:{version:2}}]) {
    const raw=JSON.stringify({...g,...patch});
    db.setItem(SAVE_KEY,raw);
    assert.equal(readStored(db,pool).status,'incompatible');
    assert.equal(db.getItem(SAVE_KEY),raw);
  }
  startMatch(g,STARTER_CARDS,pool);
  for (const patch of [{owned:{'table-07':-1}},{match:{...g.match,turn:7}}]) {
    db.setItem(SAVE_KEY,JSON.stringify({...g,...patch}));
    assert.equal(readStored(db,pool).status,'restored');
  }
});

test('Opponent varies its lanes across seeds while remaining reproducible',()=>{
  for (const level of ['rookie','standard']) {
    const lanes=new Set();
    for(let seed=0;seed<64;seed++) {
      const game=startGame(cards,level,seed);
      assert.deepEqual(game,startGame(cards,level,seed));
      lanes.add([0,1,2].find(i=>!game.enemy[i] && !game.enemy[i+3]));
    }
    assert.deepEqual(lanes,new Set([0,1,2]));
  }
});

test('Rounds 4 and 7 offer a third copy and the paid reroll price changes only once',()=>{
  for(const round of [2,3,4,5,6,7,8,9]) {
    const game=startGame(cards,'standard',round);
    opening(game);
    settle(game,cards);
    game.round=round-1;
    game.slots[6]=game.slots[7]={id:'p-13',rank:1};
    assert.ok(nextRound(game,cards));
    if([4,7].includes(round)) assert.ok(game.shop.includes('p-13'));
    const price=round>=4?3:2;
    assert.equal(refreshPrice(game),price);
    const before=game.coins;
    assert.ok(reroll(game));
    assert.equal(game.coins,before-price);
  }
});
