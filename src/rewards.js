export const REWARDS=[
  {id:"encourage",threshold:500,title:"再接再厉",description:"专属鼓励反馈",detail:"你已经完成第一阶段挑战！这份奖励代表你的坚持。继续积累积分，向下一张龙娘插画前进。",asset:"./assets/rewards/encourage.webp"},
  {id:"standard",threshold:1000,title:"普通版龙娘",description:"普通版角色插画奖励",detail:"普通版龙娘插画解锁资格。解锁后可在收藏详情查看正式高清作品。",asset:"./assets/rewards/standard.webp"},
  {id:"full",threshold:1500,title:"丰满版龙娘",description:"特别版角色插画奖励",detail:"特别版龙娘插画解锁资格。解锁后可在收藏详情查看正式高清作品。",asset:"./assets/rewards/full.webp"}
];
export function getUnlockedRewards(score){return REWARDS.filter(reward=>score>=reward.threshold)}
export function getNextReward(score){return REWARDS.find(reward=>score<reward.threshold)??null}
export function getProgress(score){const next=getNextReward(score);if(!next)return 100;const previous=REWARDS[REWARDS.indexOf(next)-1]?.threshold??0;return Math.max(0,Math.min(100,((score-previous)/(next.threshold-previous))*100))}
