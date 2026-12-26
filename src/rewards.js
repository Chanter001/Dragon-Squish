export const REWARDS=[
  {id:"encourage",threshold:500,title:"再接再厉",description:"专属鼓励反馈",detail:"你已经完成第一阶段挑战！这份专属鼓励属于坚持到这里的你。继续积累积分，下一站是 1000 分的普通版龙娘！",asset:null},
  {id:"standard",threshold:1000,title:"普通版龙娘",description:"普通版角色插画奖励",detail:"普通版龙娘插画奖励已解锁，可在收藏详情查看作品。",asset:null},
  {id:"full",threshold:1500,title:"丰满版龙娘",description:"特别版角色插画奖励",detail:"丰满版龙娘特别插画奖励已解锁，可在奖励详情中查看作品。",asset:null}
];
export function getUnlockedRewards(score){return REWARDS.filter(reward=>score>=reward.threshold)}
export function getNextReward(score){return REWARDS.find(reward=>score<reward.threshold)??null}
export function getProgress(score){const next=getNextReward(score);if(!next)return 100;const previous=REWARDS[REWARDS.indexOf(next)-1]?.threshold??0;return Math.max(0,Math.min(100,((score-previous)/(next.threshold-previous))*100))}
