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
function readActualSnapshot(storage,keyList){
  try{return keyList.map(key=>[key,storage.getItem(key)]);}
  catch{return null;}
}

const PROBE_KEY_MAX_ATTEMPTS = 8;
function probeToken() {
  try {
    const uuid = globalThis.crypto?.randomUUID?.();
    if (uuid) return uuid;
  } catch { /* fall through to the non-crypto token below */ }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Non-destructive persistence probe for one save key. A successful getItem
 * only proves readability, so also write a unique, namespaced probe key
 * (never a save key), read it back verbatim, then remove it and verify it
 * is gone. Before writing, the candidate probe key is confirmed absent: an
 * occupied candidate is never overwritten or removed, a fresh token is
 * tried instead, and after a bounded number of collisions (or if occupancy
 * cannot be verified) the probe fails closed as unavailable without
 * touching any existing key. Each save field is probed separately, so
 * total / best-round / collection availability stay independent.
 * `available` is only true when read, write+read-back and cleanup all
 * verifiably succeeded; a cleanup failure is reported as not fully
 * available even though the write itself worked.
 */
export function probeStoragePersistence(storage, key) {
  const result = { available: false, readable: false, writable: false, cleanupSucceeded: null };
  if (!storage) return result;
  try {
    storage.getItem(key);
    result.readable = true;
  } catch {
    return result;
  }
  let token = null;
  let probeKey = null;
  for (let attempt = 0; attempt < PROBE_KEY_MAX_ATTEMPTS; attempt++) {
    const candidateToken = probeToken();
    const candidateKey = `dragon-squish-storage-probe-v1:${key}:${candidateToken}`;
    let existing;
    try {
      existing = storage.getItem(candidateKey);
    } catch {
      // Occupancy cannot be verified, so writing might overwrite an
      // existing key: fail closed without writing or removing anything.
      return result;
    }
    if (existing === null) {
      token = candidateToken;
      probeKey = candidateKey;
      break;
    }
    // Occupied: leave that key exactly as found and try a fresh token.
  }
  if (probeKey === null) return result;
  try {
    storage.setItem(probeKey, token);
    result.writable = storage.getItem(probeKey) === token;
  } catch {
    result.writable = false;
  }
  // Cleanup is attempted even when setItem threw: the write may have taken
  // effect before the exception. Success is judged by the verified actual
  // state afterwards, not by whether removeItem threw.
  try { storage.removeItem(probeKey); } catch { /* verified below */ }
  try { result.cleanupSucceeded = storage.getItem(probeKey) === null; }
  catch { result.cleanupSucceeded = false; }
  result.available = result.readable && result.writable && result.cleanupSucceeded === true;
  return result;
}

/**
 * Persist a merged restore on a best-effort, non-atomic basis.
 *
 * One call first snapshots all three keys at entry and merges the incoming
 * values with that entry snapshot. It then writes each field and reads that
 * field back immediately. If a write or read-back fails, it attempts to roll
 * back exactly the keys whose write was attempted — a key is recorded before
 * its setItem call, because a storage backend may apply the write and then
 * throw — and never calls setItem/removeItem on a key that was not touched.
 * Success is only reported after each intended value has been read back;
 * every result carries `state`, the actual persisted state as last read
 * (null when storage cannot be read). `rollbackSucceeded` is judged from the
 * verified post-rollback contents of the touched keys, never assumed from
 * the absence of exceptions.
 *
 * This does not guarantee global monotonicity under true cross-tab
 * concurrency. localStorage provides no multi-key transaction, atomic
 * lock, or compare-and-swap here: the merge only accounts for progress that
 * was already present in the entry snapshot. Another writer can update a
 * key after that snapshot and before or during this call's writes (or its
 * rollback), and this call may then overwrite that newer, higher progress
 * with values derived from the older snapshot. The read-backs verify this
 * call's intended writes at the moments they are read; they do not make the
 * snapshot-merge-write sequence atomic.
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
    // A readable key is not necessarily persistable: report each field from
    // its own write probe's `available`, never from a bare getItem, and
    // fail closed (false) whenever the probe cannot prove persistence.
    keyList.forEach((key, index) => {
      persistence[fields[index]] = probeStoragePersistence(storage, key).available;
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
  // Indices of keys whose write was attempted, in attempt order. Recorded
  // before setItem so a write that lands and then throws is still rolled back.
  const touched = [];
  try {
    entries.forEach(([key, value], index) => {
      touched.push(index);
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
    // Roll back only the touched keys, newest first. Untouched keys get no
    // setItem/removeItem call at all, so their storage behaviour (even a
    // refused removeItem) cannot affect the rollback outcome.
    for (const index of [...touched].reverse()) {
      const [key, value] = snapshot[index];
      try {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, value);
      } catch { /* judged by the verified state below, not by exceptions */ }
    }
    const actualSnapshot = readActualSnapshot(storage, keyList);
    // Rollback is only a success when every touched key verifiably holds its
    // snapshot value again (raw comparison: silently dropped rollback writes
    // and refused removals both show up here). Unreadable storage cannot
    // verify a rollback, so it is never reported as one.
    const rollbackSucceeded = actualSnapshot !== null &&
      touched.every(index => actualSnapshot[index][1] === snapshot[index][1]);
    return {
      ok: false,
      attempted: true,
      rollbackSucceeded,
      state: actualSnapshot === null ? null : stateFromSnapshot(actualSnapshot),
      persistence,
      error: rollbackSucceeded
        ? "存档写入失败，已恢复导入前的数据。"
        : "存档写入失败，且浏览器拒绝回滚；界面已按实际存储刷新，请勿关闭页面，检查存储权限后重试。"
    };
  }
}
