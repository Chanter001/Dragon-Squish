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
