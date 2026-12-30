export const REWARDS=[
  {id:"encourage",threshold:500,title:"再接再厉",description:"专属鼓励反馈",detail:"你已经完成第一阶段挑战！这份专属鼓励属于坚持到这里的你。继续积累积分，下一站是 1000 分的普通版龙姬！",asset:null},
  {id:"standard",threshold:1000,title:"普通版龙娘",description:"普通版角色插画奖励",detail:"普通版龙娘正式插画已解锁！粉色长发、紫色龙角的龙娘完整单人插画可以在这里查看与收藏。",asset:"./assets/rewards/standard-1000.webp.b64?v=20261229-reward-refresh"},
  {id:"full",threshold:1500,title:"华丽版龙娘",description:"特别版角色插画奖励",detail:"华丽版龙娘特别版正式插画已解锁！同一位粉色长发龙娘的华丽升级版插画可以在这里查看与收藏。",asset:"./assets/rewards/full-1500.webp.b64?v=20261229-reward-refresh"}
];
export function getUnlockedRewards(score){return REWARDS.filter(reward=>score>=reward.threshold)}
export function getNextReward(score){return REWARDS.find(reward=>score<reward.threshold)??null}
export function getProgress(score){const next=getNextReward(score);if(!next)return 100;const previous=REWARDS[REWARDS.indexOf(next)-1]?.threshold??0;return Math.max(0,Math.min(100,((score-previous)/(next.threshold-previous))*100))}

export function getProgressDetails(score){const next=getNextReward(score);if(!next)return {nextReward:null,remainingPoints:0,tapsRemaining:0,progress:100};const remainingPoints=Math.max(0,next.threshold-score);return {nextReward:next,remainingPoints,tapsRemaining:Math.ceil(remainingPoints/2),progress:getProgress(score)};}

// Reward artwork ships as .webp.b64 text transport (the GitHub connector
// cannot push binary images, same as the portrait layers). Decode it to a
// WebP data URL for display; plain asset paths pass through unchanged.
export async function resolveRewardAsset(reward, fetchImpl = globalThis.fetch) {
  if (!reward?.asset) return null;
  if (!reward.asset.includes(".webp.b64")) return reward.asset;
  if (typeof fetchImpl !== "function") return null;
  try {
    const response = await fetchImpl(reward.asset, { cache: "no-cache" });
    if (!response.ok || typeof response.text !== "function") return null;
    const encoded = (await response.text()).replace(/\s+/g, "");
    if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return null;
    return "data:image/webp;base64," + encoded;
  } catch {
    return null;
  }
}
