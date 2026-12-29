export const SAVE_VERSION = 1;
const VALID_REWARDS = Object.freeze({ encourage: 500, standard: 1000, full: 1500 });
function validScore(value) { return Number.isSafeInteger(value) && value >= 0 ? value : 0; }
export function createSaveBackup({ totalScore, bestRoundScore, collection, exportedAt = new Date().toISOString() }) {
  const score = validScore(totalScore);
  return { app: "dragon-squish", version: SAVE_VERSION, exportedAt, totalScore: score,
    bestRoundScore: validScore(bestRoundScore),
    collection: [...new Set((Array.isArray(collection) ? collection : []).filter(id => Object.hasOwn(VALID_REWARDS, id) && VALID_REWARDS[id] <= score))] };
}
export function parseSaveBackup(raw) {
  let data;
  try { data = typeof raw === "string" ? JSON.parse(raw) : raw; } catch { return { ok: false, error: "文件不是有效的 JSON 备份。" }; }
  if (!data || typeof data !== "object" || Array.isArray(data) || data.app !== "dragon-squish" || data.version !== SAVE_VERSION)
    return { ok: false, error: "备份文件格式或版本不受支持。" };
  if (!Number.isSafeInteger(data.totalScore) || data.totalScore < 0 || !Number.isSafeInteger(data.bestRoundScore) || data.bestRoundScore < 0 || !Array.isArray(data.collection))
    return { ok: false, error: "备份数据不完整或包含无效分数。" };
  return { ok: true, backup: createSaveBackup(data) };
}
export function mergeSaveBackup(current, incoming) {
  const totalScore = Math.max(validScore(current.totalScore), incoming.totalScore);
  const bestRoundScore = Math.max(validScore(current.bestRoundScore), incoming.bestRoundScore);
  const collection = [...new Set([...(Array.isArray(current.collection) ? current.collection : []), ...incoming.collection])]
    .filter(id => Object.hasOwn(VALID_REWARDS, id) && VALID_REWARDS[id] <= totalScore);
  return { totalScore, bestRoundScore, collection };
}


function parseStoredCollection(value,totalScore){
  try{const parsed=JSON.parse(value);if(!Array.isArray(parsed))return[];
    return [...new Set(parsed.filter(id=>Object.hasOwn(VALID_REWARDS,id)&&VALID_REWARDS[id]<=totalScore))];}
  catch{return[];}
}
function stateFromSnapshot(snapshot){
  const totalScore=validScore(Number(snapshot[0][1]));
  const bestRoundScore=validScore(Number(snapshot[1][1]));
  return {totalScore,bestRoundScore,collection:parseStoredCollection(snapshot[2][1],totalScore)};
}
function readActualState(storage,entries){
  try{return stateFromSnapshot(entries.map(([key])=>[key,storage.getItem(key)]));}
  catch{return null;}
}

/**
 * Persist a merged restore as one best-effort transaction. localStorage has no
 * multi-key transaction API, so snapshot all keys first and roll back every
 * key if any write fails. The snapshot is re-merged at write time so a restore
 * can never overwrite higher progress another tab persisted after this tab
 * computed its merge. Success is only reported after reading all three keys
 * back and finding the intended values; every result carries `state`, the
 * actual persisted state as last read (null when storage cannot be read), so
 * the UI can always display what storage really holds.
 */
export function restoreSaveData(storage, merged, keys = {}) {
  const keyList=[
    keys.totalScore ?? "dragon-squish-total-v1",
    keys.bestRoundScore ?? "dragon-squish-best-round-v1",
    keys.collection ?? "dragon-squish-collection-v1"
  ];
  const fields = ["totalScore", "bestRoundScore", "collection"];
  // Per-key persistence evidence: each of the three states is reported
  // separately, never as one blanket flag. A key is only "available" when
  // its own write was read back verbatim; a key that was never attempted
  // keeps null (unknown), not a guessed true/false.
  const persistence = { totalScore: null, bestRoundScore: null, collection: null };
  let snapshot;
  try {
    snapshot = keyList.map(key => [key, storage.getItem(key)]);
  } catch {
    keyList.forEach((key, index) => {
      try { storage.getItem(key); persistence[fields[index]] = true; }
      catch { persistence[fields[index]] = false; }
    });
    return { ok: false, attempted: false, rollbackSucceeded: false, state: null, persistence, error: "无法读取当前存档，未执行导入。" };
  }
  const persisted = stateFromSnapshot(snapshot);
  const effective = mergeSaveBackup(persisted, {
    totalScore: validScore(merged.totalScore),
    bestRoundScore: validScore(merged.bestRoundScore),
    collection: Array.isArray(merged.collection) ? merged.collection : []
  });
  const entries = [
    [keyList[0], String(effective.totalScore)],
    [keyList[1], String(effective.bestRoundScore)],
    [keyList[2], JSON.stringify(effective.collection)]
  ];
  try {
    entries.forEach(([key, value], index) => {
      try {
        storage.setItem(key, value);
        if (storage.getItem(key) !== value) throw new Error("read-back mismatch");
        persistence[fields[index]] = true;
      } catch (error) {
        persistence[fields[index]] = false;
        throw error;
      }
    });
    return { ok: true, attempted: true, rollbackSucceeded: true, state: effective, persistence };
  } catch {
    let rollbackSucceeded = true;
    for (const [key, value] of [...snapshot].reverse()) {
      try {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, value);
      } catch {
        rollbackSucceeded = false;
      }
    }
    if (rollbackSucceeded) {
      const verify = readActualState(storage, entries);
      // Rollback writes that silently did not stick are not a rollback.
      rollbackSucceeded = verify !== null &&
        verify.totalScore === persisted.totalScore &&
        verify.bestRoundScore === persisted.bestRoundScore &&
        JSON.stringify(verify.collection) === JSON.stringify(persisted.collection);
    }
    return {
      ok: false,
      attempted: true,
      rollbackSucceeded,
      state: readActualState(storage, entries),
      persistence,
      error: rollbackSucceeded
        ? "存档写入失败，已恢复导入前的数据。"
        : "存档写入失败，且浏览器拒绝回滚；界面已按实际存储刷新，请勿关闭页面，检查存储权限后重试。"
    };
  }
}
