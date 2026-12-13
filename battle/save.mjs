import {SAVE_KEY, newGame, shopDay} from '../game-state.mjs';
import {readStored, writeStored} from '../save-storage.mjs';
import {validGame} from './match.mjs';

export function readProfile(save) {
  const b=save?.brawl;
  const count=n=>Number.isSafeInteger(n)&&n>0?n:0;
  return {
    version:1, revision:b?.revision??null,
    game:b?.version===1 && validGame(b.game)?b.game:null,
    rewardDay:count(b?.rewardDay), wins:count(b?.wins), losses:count(b?.losses), draws:count(b?.draws),
    appearances:b?.appearances??{},
  };
}

// Only the prep -> review/done transition counts. Seeking or replaying never calls this.
export function recordRound(profile,game,day=shopDay()) {
  const r=game.records.at(-1);
  for (const id of new Set([...r.units,...r.traps])) {
    profile.appearances[id]=(Number(profile.appearances[id])||0)+1;
  }
  if (game.phase!=='done') return;
  profile[game.result===1?'wins':game.result===-1?'losses':'draws']++;
  game.rewarded=game.result===1 && profile.rewardDay<day;
  if (game.rewarded) profile.rewardDay=day;
}

// Preserve purchases, pack reveals and arena changes made in another tab. Reward and
// game progress must be in the same localStorage write.
export function mergeProfile(save,expected,next) {
  if ((save.brawl?.revision??null)!==expected) return false;
  if (next.rewardDay>(save.brawl?.rewardDay??0) && next.game?.rewarded) save.coins++;
  save.brawl=next;
  return true;
}

export function createStore(cards, onSync, onError, onCollection) {
  const pool=Object.values(cards);
  let pending=Promise.resolve(), offline=false;
  function read() {
    if (offline) return null;
    try {
      const {status,save}=readStored(localStorage,pool);
      if (status==='empty') return newGame(pool);
      if (status!=='valid') {
        offline=true;
        onError('原档已保留，请返回圆卡摊恢复或更新存档。');
        return null;
      }
      return save;
    } catch {
      offline=true;
      onError();
      return null;
    }
  }
  const base=read();
  let revision=base?.brawl?.revision??null;
  let collection=JSON.stringify(base?.owned);
  function sync() {
    const latest=read();
    if (!latest) return;
    const inventory=JSON.stringify(latest.owned);
    if (collection!==inventory) {
      collection=inventory;
      onCollection?.(latest.owned);
    }
    if (revision===(latest.brawl?.revision??null)) return;
    revision=latest.brawl?.revision??null;
    onSync(readProfile(latest),latest.owned);
  }
  function save(profile) {
    if (offline) return;
    const expected=revision;
    revision=profile.revision=crypto.getRandomValues(new Uint32Array(4)).join('-');
    const snapshot=structuredClone(profile);
    const write=()=>{
      const latest=read();
      if (!latest || !mergeProfile(latest,expected,snapshot)) return;
      writeStored(localStorage,latest,pool);
    };
    pending=pending.then(()=>navigator.locks?navigator.locks.request(SAVE_KEY,write):write())
      .then(()=>{ if (revision===snapshot.revision) sync(); })
      .catch(()=>{offline=true;onError();});
  }
  window.addEventListener('storage',e=>{if (e.key===SAVE_KEY || !e.key) pending.then(sync);});
  window.addEventListener('pageshow',e=>{if (e.persisted) pending.then(sync);});
  return {profile:readProfile(base), owned:base?.owned??{}, save, get offline(){return offline;}};
}
