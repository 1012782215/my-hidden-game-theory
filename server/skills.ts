export type SkillKind = "charge" | "defend" | "attack" | "func" | "buff";
export type TargetMode = "self" | "enemy" | "ally" | "twoEnemies" | "allEnemies";
export type StyleTag = "origin" | "scifi" | "wuxia" | "magic" | "military";

export type SkillDef = {
  name: string;
  cost: number;
  temp: number;
  damage: number;
  target: TargetMode;
  kind: SkillKind;
  style: StyleTag;
  desc: string;
  fixed?: boolean;
  extra?: boolean;
  teamOnly?: boolean;
  pool?: boolean;
};

export const FIXED_SKILLS = ["蓄能", "防御", "普通攻击", "护盾"] as const;

export const SKILLS: SkillDef[] = [
  { name: "蓄能", cost: 0, temp: 0, damage: 0, target: "self", kind: "charge", style: "origin", desc: "能量 +1", fixed: true },
  { name: "防御", cost: 0, temp: 5, damage: 0, target: "self", kind: "defend", style: "origin", desc: "获得临时护甲 5", fixed: true },
  { name: "普通攻击", cost: 1, temp: 1, damage: 1, target: "enemy", kind: "attack", style: "origin", desc: "对一名敌人造成 1 点伤害", fixed: true },
  { name: "护盾", cost: 0, temp: 0, damage: 0, target: "self", kind: "buff", style: "origin", desc: "护甲 +1，上限 3", fixed: true },

  { name: "吸收", cost: 1, temp: 3, damage: 0, target: "enemy", kind: "func", style: "origin", desc: "对方本回合伤害>0且消耗<3的攻击失败，你获得等于其消耗的能量。对方蓄能视为对你发动。对方消耗为0则你对其造成等于你消耗的伤害。", pool: true },
  { name: "高级蓄能", cost: 1, temp: 0, damage: 0, target: "self", kind: "charge", style: "origin", desc: "能量 +3", pool: true },
  { name: "高级吸收", cost: 3, temp: 5, damage: 0, target: "enemy", kind: "func", style: "origin", desc: "取消门槛改为消耗<5，其余同吸收。", pool: true },
  { name: "高级防御", cost: 1, temp: 7, damage: 0, target: "self", kind: "defend", style: "origin", desc: "获得临时护甲 7", pool: true },
  { name: "捆绑", cost: 0, temp: 0, damage: 0, target: "enemy", kind: "func", style: "origin", desc: "目标这回合技能目标不是你，则其进入束缚。", pool: true },
  { name: "封印", cost: 1, temp: 0, damage: 1, target: "enemy", kind: "func", style: "origin", desc: "按伤害1走公式但不扣护甲；能造成伤害则目标本局不能再使用他这回合的技能。", pool: true },
  { name: "备用蓄能", cost: 0, temp: 0, damage: 0, target: "self", kind: "charge", style: "origin", desc: "效果同蓄能，用来防蓄能被封印。", pool: true },
  { name: "增幅", cost: 0, temp: 0, damage: 0, target: "self", kind: "buff", style: "origin", desc: "下一次伤害类技能伤害 +1", pool: true },
  { name: "脱困", cost: 0, temp: 0, damage: 0, target: "self", kind: "func", style: "origin", desc: "解除束缚", extra: true },

  { name: "全息诱饵", cost: 0, temp: 1, damage: 0, target: "self", kind: "func", style: "scifi", desc: "看起来像出手，实际不打人。对方若吸收你，会按消耗为0吃到反伤。", pool: true },
  { name: "偏折力场", cost: 1, temp: 6, damage: 0, target: "self", kind: "defend", style: "scifi", desc: "临时护甲6。若被攻击且累计后没有实际受伤，所有打你的攻击者各失去1能量。", pool: true },
  { name: "咒蚀", cost: 1, temp: 3, damage: 0, target: "enemy", kind: "func", style: "magic", desc: "若目标本回合使用吸收或高级吸收，其技能失败。", pool: true },
  { name: "紧急跃迁", cost: 2, temp: 5, damage: 0, target: "self", kind: "func", style: "scifi", desc: "本回合若本应受伤出局，改为能量清零、护甲清零并活下来。每局一次。", pool: true },
  { name: "过载泄能", cost: 0, temp: 0, damage: 0, target: "self", kind: "func", style: "scifi", desc: "临时护甲=当前能量向下取半（至少1最多4），然后清空能量。能量为0不能放。", pool: true },
  { name: "战术扫描", cost: 0, temp: 0, damage: 0, target: "enemy", kind: "func", style: "military", desc: "本回合结束后，你能看到该目标本回合实际放出的技能名。", pool: true },
  { name: "武装协议", cost: 5, temp: 3, damage: 0, target: "self", kind: "func", style: "scifi", desc: "获得主炮就绪。", pool: true },
  { name: "魔导装填", cost: 3, temp: 2, damage: 0, target: "self", kind: "func", style: "magic", desc: "获得咒弓就绪。", pool: true },
  { name: "能量链路", cost: 1, temp: 2, damage: 0, target: "ally", kind: "func", style: "scifi", desc: "你-1能量、对方+1能量。个人战视为防御。", pool: true, teamOnly: true },
  { name: "圣光敷甲", cost: 1, temp: 2, damage: 0, target: "ally", kind: "func", style: "magic", desc: "队友护甲+1，上限3。个人战不能生效。", pool: true, teamOnly: true },
  { name: "净化术", cost: 1, temp: 3, damage: 0, target: "self", kind: "func", style: "magic", desc: "清除自己回合开始时已有的束缚、咒印、缓滞、禁足、绊雷。", pool: true },
  { name: "状态嫁接", cost: 1, temp: 3, damage: 0, target: "enemy", kind: "func", style: "magic", desc: "把你身上回合开始时已有的一个负面转给目标。没有负面则失败，视为防御。", pool: true },
  { name: "能量燃烧", cost: 1, temp: 3, damage: 0, target: "enemy", kind: "func", style: "scifi", desc: "若目标本回合放蓄能类，其获得的能量改为给你。", pool: true },
  { name: "缓滞力场", cost: 1, temp: 3, damage: 0, target: "enemy", kind: "func", style: "scifi", desc: "目标获得缓滞：下回合技能消耗+1。", pool: true },
  { name: "镜像伪装", cost: 0, temp: 1, damage: 0, target: "self", kind: "func", style: "magic", desc: "本回合你对外显示能量为0。", pool: true },
  { name: "相位披风", cost: 1, temp: 6, damage: 0, target: "self", kind: "defend", style: "scifi", desc: "临时护甲6，下回合不能使用伤害类技能。", pool: true },
  { name: "复仇印", cost: 0, temp: 1, damage: 0, target: "enemy", kind: "buff", style: "wuxia", desc: "记下这名敌人。下回合你若对他打出伤害类技能，伤害+1。", pool: true },
  { name: "绊雷", cost: 1, temp: 3, damage: 0, target: "self", kind: "func", style: "military", desc: "本轮若受到有效攻击，额外+1临时护甲后再扣累计伤害；若最终没受伤，反伤1点给座位号最小的攻击者。", pool: true },

  { name: "主炮齐射", cost: 0, temp: 0, damage: 6, target: "enemy", kind: "attack", style: "scifi", desc: "伤害6，移除主炮就绪。不触发吸收的零费反伤。", extra: true },
  { name: "咒弹发射", cost: 0, temp: 0, damage: 4, target: "enemy", kind: "attack", style: "magic", desc: "伤害4，移除咒弓就绪。不触发吸收的零费反伤。", extra: true },

  { name: "连射", cost: 2, temp: 2, damage: 2, target: "enemy", kind: "attack", style: "military", desc: "直线伤害2", pool: true },
  { name: "崩山拳", cost: 3, temp: 3, damage: 3, target: "enemy", kind: "attack", style: "wuxia", desc: "直线伤害3", pool: true },
  { name: "裂空斩", cost: 4, temp: 4, damage: 4, target: "enemy", kind: "attack", style: "wuxia", desc: "直线伤害4，仍穿不了防御。", pool: true },
  { name: "轨道打击", cost: 5, temp: 5, damage: 6, target: "enemy", kind: "attack", style: "scifi", desc: "伤害6，可穿防御。", pool: true },
  { name: "陨星术", cost: 6, temp: 6, damage: 6, target: "enemy", kind: "attack", style: "magic", desc: "伤害6，不再比轨道打击更高。", pool: true },
  { name: "锁定追击", cost: 2, temp: 2, damage: 2, target: "enemy", kind: "attack", style: "military", desc: "目标本回合放蓄能类，伤害+1", pool: true },
  { name: "处决协议", cost: 3, temp: 3, damage: 2, target: "enemy", kind: "attack", style: "scifi", desc: "目标亮招扣费前能量为0，伤害+1", pool: true },
  { name: "暗影箭", cost: 2, temp: 2, damage: 2, target: "enemy", kind: "attack", style: "wuxia", desc: "目标本回合技能目标不是你，伤害+1", pool: true },
  { name: "回马枪", cost: 2, temp: 2, damage: 1, target: "enemy", kind: "attack", style: "wuxia", desc: "你上回合放了防御、高级防御、吸收或高级吸收，伤害+1", pool: true },
  { name: "缴械力场", cost: 3, temp: 3, damage: 2, target: "enemy", kind: "attack", style: "scifi", desc: "目标有任意持武则伤害+1，并清除其全部持武", pool: true },
  { name: "破势斩", cost: 4, temp: 4, damage: 4, target: "enemy", kind: "attack", style: "wuxia", desc: "目标本回合放了防御或高级防御时，累计扣甲时无视其2点临时护甲", pool: true },
  { name: "穿甲弹", cost: 2, temp: 2, damage: 1, target: "enemy", kind: "attack", style: "military", desc: "累计扣甲时无视目标2点护甲，临时护甲仍先扣", pool: true },
  { name: "相位穿透", cost: 3, temp: 3, damage: 2, target: "enemy", kind: "attack", style: "scifi", desc: "累计扣甲时无视目标2点临时护甲", pool: true },
  { name: "双重咏唱", cost: 3, temp: 3, damage: 4, target: "enemy", kind: "attack", style: "magic", desc: "对同一目标造成两下各2点，计入累计，合计4", pool: true },
  { name: "分裂火球", cost: 3, temp: 3, damage: 1, target: "twoEnemies", kind: "attack", style: "magic", desc: "指定两名敌人，各造成1点", pool: true },
  { name: "环形冲击", cost: 4, temp: 4, damage: 1, target: "allEnemies", kind: "attack", style: "scifi", desc: "对所有敌人各1点", pool: true },
  { name: "电磁脉冲", cost: 2, temp: 2, damage: 1, target: "enemy", kind: "attack", style: "scifi", desc: "若目标本轮累计伤害没有造成实际受伤，仍扣目标1能量", pool: true },
  { name: "吸星", cost: 2, temp: 2, damage: 2, target: "enemy", kind: "attack", style: "wuxia", desc: "若目标本轮实际掉了临时护甲或护甲，你获得1能量", pool: true },
  { name: "延时咒印", cost: 2, temp: 2, damage: 0, target: "enemy", kind: "attack", style: "magic", desc: "本回合伤害阶段之后才挂上。下回合伤害阶段造成2点延迟伤害。", pool: true },
  { name: "咒印引爆", cost: 3, temp: 3, damage: 2, target: "enemy", kind: "attack", style: "magic", desc: "目标有咒印则立刻引爆，额外+1，并清除咒印", pool: true },
  { name: "趁缚斩", cost: 3, temp: 3, damage: 2, target: "enemy", kind: "attack", style: "wuxia", desc: "目标处于束缚，伤害+1", pool: true },
  { name: "破隐刺", cost: 2, temp: 2, damage: 1, target: "enemy", kind: "attack", style: "wuxia", desc: "目标本回合放了全息诱饵、镜像伪装或相位披风，伤害+1", pool: true },
  { name: "弹射弹", cost: 3, temp: 3, damage: 2, target: "enemy", kind: "attack", style: "military", desc: "主目标累计后没有实际受伤，弹到另一名随机敌人，伤害变为1", pool: true },
  { name: "背水一击", cost: 3, temp: 3, damage: 2, target: "enemy", kind: "attack", style: "wuxia", desc: "仅当你护甲为0且不是第1回合时，伤害+1", pool: true },
  { name: "打断射击", cost: 2, temp: 2, damage: 1, target: "enemy", kind: "attack", style: "military", desc: "目标本回合放了武装协议或魔导装填，其装填失败", pool: true },
  { name: "连锁电弧", cost: 4, temp: 4, damage: 2, target: "enemy", kind: "attack", style: "scifi", desc: "主目标受到2点，另一名随机敌人受到1点", pool: true },
  { name: "过载炮", cost: 4, temp: 4, damage: 3, target: "enemy", kind: "attack", style: "scifi", desc: "若你支付后能量正好为0，伤害+1", pool: true },
];

const BY_NAME = new Map(SKILLS.map((skill) => [skill.name, skill]));

export function skillByName(name: string): SkillDef | undefined {
  return BY_NAME.get(name);
}

export function poolSkills(): SkillDef[] {
  return SKILLS.filter((skill) => skill.pool);
}

export function isCharge(name: string): boolean {
  return skillByName(name)?.kind === "charge";
}

export function isDefendLike(name: string): boolean {
  return name === "防御" || name === "高级防御" || name === "吸收" || name === "高级吸收";
}

export function isDamageSkill(name: string): boolean {
  const skill = skillByName(name);
  if (!skill) return false;
  return skill.damage > 0 || name === "延时咒印";
}

export function chargeGain(name: string): number {
  if (name === "高级蓄能") return 3;
  if (name === "蓄能" || name === "备用蓄能") return 1;
  return 0;
}
