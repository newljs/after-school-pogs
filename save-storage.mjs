import { SAVE_KEY, BOX_SIZE, makeBox, parseSave } from './game-state.mjs';

export const BACKUP_KEY = SAVE_KEY + '-last-valid';
export const RECOVERY_KEY = SAVE_KEY + '-damaged';

function inspect(raw, cards) {
  let data;
  try { data = JSON.parse(raw); } catch { return {status:'invalid'}; }
  const ids = new Set(cards.map(c=>c.id));
  if (data?.version > 1 || data?.brawl?.version > 1 ||
      (typeof data?.poolVersion==='string' && data.poolVersion.split('|').some(id=>!ids.has(id)))) {
    return {status:'incompatible'};
  }
  const save = parseSave(raw,cards);
  return save ? {status:'valid',save} : {status:'invalid',data};
}

// Only repair a truncated box when the other fields pass validation. Missing
// packs without a matching backup remain unavailable until daily restocking.
export function readStored(storage, cards) {
  const raw=storage.getItem(SAVE_KEY);
  if (raw===null) return {status:'empty'};
  const current=inspect(raw,cards);
  if (current.status!=='invalid') return current;
  const backup=inspect(storage.getItem(BACKUP_KEY),cards);
  if (backup.status==='incompatible') return backup;
  const {data}=current;
  if (Array.isArray(data?.box) && data.box.length<BOX_SIZE) {
    const old=backup.save;
    const compatible=old && old.boxDay===data.boxDay && old.boxNumber===data.boxNumber &&
      data.box.every((p,i)=>JSON.stringify(p?.cards)===JSON.stringify(old.box[i].cards));
    const tail=compatible ? old.box : makeBox(cards).map(pack=>({...pack,bought:true}));
    const box=data.box.concat(tail.slice(data.box.length));
    if (data.pending && box[data.pending.slot]) box[data.pending.slot].bought=true;
    const repaired=parseSave(JSON.stringify({...data,box}),cards);
    if (repaired) return {status:'repaired',save:repaired,raw};
  }
  if (backup.save) return {status:'restored',save:backup.save,raw};
  return {status:'invalid'};
}

export function writeStored(storage,save,cards) {
  const text=JSON.stringify(save);
  if (inspect(text,cards).status!=='valid') throw Error('拒绝写入无效存档');
  storage.setItem(SAVE_KEY,text);
  // A full storage quota must not turn a successful primary write into a retry.
  try { storage.setItem(BACKUP_KEY,text); } catch { return false; }
  return true;
}

// The caller holds the same write lock as the shop. Never replace the damaged
// original if it changed underneath us or could not be archived.
export function recoverStored(storage,entry,cards) {
  if (typeof entry.raw!=='string' || !entry.save || storage.getItem(SAVE_KEY)!==entry.raw) return false;
  let key=RECOVERY_KEY;
  if (storage.getItem(key)!==null) key+='-'+Date.now();
  storage.setItem(key,entry.raw);
  writeStored(storage,entry.save,cards);
  return true;
}
