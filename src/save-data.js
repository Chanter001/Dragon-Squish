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


/**
 * Persist a merged restore as one best-effort transaction. localStorage has no
 * multi-key transaction API, so snapshot all keys first and roll back every
 * key if any write fails.
 */
export function restoreSaveData(storage, merged, keys = {}) {
  const entries = [
    [keys.totalScore ?? "dragon-squish-total-v1", String(merged.totalScore)],
    [keys.bestRoundScore ?? "dragon-squish-best-round-v1", String(merged.bestRoundScore)],
    [keys.collection ?? "dragon-squish-collection-v1", JSON.stringify(merged.collection)]
  ];
  let snapshot;
  try {
    snapshot = entries.map(([key]) => [key, storage.getItem(key)]);
  } catch {
    return { ok: false, rollbackSucceeded: true, error: "无法读取当前存档，未执行导入。" };
  }
  try {
    for (const [key, value] of entries) storage.setItem(key, value);
    return { ok: true, rollbackSucceeded: true };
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
    return {
      ok: false,
      rollbackSucceeded,
      error: rollbackSucceeded
        ? "存档写入失败，已恢复导入前的数据。"
        : "存档写入失败，且浏览器拒绝回滚；请勿关闭页面，检查存储权限后重试。"
    };
  }
}
