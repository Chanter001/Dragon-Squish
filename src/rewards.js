export const REWARDS=[
  {id:"encourage",threshold:500,title:"再接再厉",description:"专属鼓励反馈",detail:"你已经完成第一阶段挑战！这份专属鼓励属于坚持到这里的你。继续积累积分，下一站是 1000 分的普通版龙娘！",asset:null},
  {id:"standard",threshold:1000,title:"普通版龙娘",description:"普通版角色插画奖励",detail:"普通版龙娘奖励资格已解锁。正式插画仍在制作中，完成后会在这里开放查看与收藏。",asset:null},
  {id:"full",threshold:1500,title:"丰满版龙娘",description:"特别版角色插画奖励",detail:"丰满版龙娘特别奖励资格已解锁。正式插画仍在制作中，完成后会在这里开放查看与收藏。",asset:null}
];
export function getUnlockedRewards(score){return REWARDS.filter(reward=>score>=reward.threshold)}
export function getNextReward(score){return REWARDS.find(reward=>score<reward.threshold)??null}
export function getProgress(score){const next=getNextReward(score);if(!next)return 100;const previous=REWARDS[REWARDS.indexOf(next)-1]?.threshold??0;return Math.max(0,Math.min(100,((score-previous)/(next.threshold-previous))*100))}

export function getProgressDetails(score){const next=getNextReward(score);if(!next)return {nextReward:null,remainingPoints:0,tapsRemaining:0,progress:100};const remainingPoints=Math.max(0,next.threshold-score);return {nextReward:next,remainingPoints,tapsRemaining:Math.ceil(remainingPoints/2),progress:getProgress(score)};}
