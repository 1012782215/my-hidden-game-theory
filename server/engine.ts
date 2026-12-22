import {
  chargeGain,
  isCharge,
  isDamageSkill,
  isDefendLike,
  skillByName,
  type SkillDef,
} from "./skills.ts";
import {
  addStatus,
  carriedSkills,
  clearNegatives,
  displayEnergy,
  extraSkills,
  getStatus,
  hasStatus,
  NEGATIVE,
  removeStatus,
} from "./status.ts";
import type { ActionPick, Fighter, HitLog, RoundLog, SeatResult, StatusId } from "./types.ts";

export type Rng = () => number;

export type MatchState = {
  round: number;
  teamMode: boolean;
  fighters: Fighter[];
  lastLog: RoundLog | null;
  history: string[];
  winnerTeams: number[] | null;
  draw: boolean;
};

type LivePick = ActionPick & { seat: number; def: SkillDef; paid: number; energyBefore: number };

const ARMOR_CAP = 3;
const BONUS_CAP = 2;

export function createFighter( partial: Partial<Fighter> & { seat: number; name: string }): Fighter {
  return {
    team: partial.team ?? partial.seat,
    isAi: partial.isAi ?? false,
    aiMode: partial.aiMode ?? "script",
    energy: 1,
    armor: 0,
    alive: true,
    connected: true,
    loadout: partial.loadout ?? [],
    sealed: [],
    statuses: [],
    jumpUsed: false,
    lastSkill: null,
    lastTargets: [],
    pendingSlow: false,
    pendingRoot: false,
    pendingCurse: false,
    revengeReady: false,
    scanSeat: null,
    scanReveal: null,
    ...partial,
  };
}

export function createMatch(fighters: Fighter[], teamMode: boolean): MatchState {
  return { round: 1, teamMode, fighters, lastLog: null, history: [], winnerTeams: null, draw: false };
}

export function living(state: MatchState): Fighter[] {
  return state.fighters.filter((item) => item.alive);
}

export function enemiesOf(state: MatchState, seat: number): Fighter[] {
  const me = state.fighters[seat];
  return living(state).filter((item) => item.seat !== seat && (!state.teamMode || item.team !== me.team));
}

export function alliesOf(state: MatchState, seat: number): Fighter[] {
  const me = state.fighters[seat];
  return living(state).filter((item) => item.seat !== seat && state.teamMode && item.team === me.team);
}

export function legalSkills(state: MatchState, seat: number): string[] {
  const fighter = state.fighters[seat];
  if (!fighter?.alive) return [];
  return carriedSkills(fighter).filter((name) => canUse(state, fighter, name));
}

export function legalTargets(state: MatchState, seat: number, skillName: string): number[][] {
  const def = skillByName(skillName);
  if (!def) return [];
  const enemies = enemiesOf(state, seat).map((item) => item.seat);
  const allies = alliesOf(state, seat).map((item) => item.seat);
  if (def.target === "self") return [[seat]];
  if (def.target === "enemy") return enemies.map((item) => [item]);
  if (def.target === "ally") return allies.map((item) => [item]);
  if (def.target === "allEnemies") return enemies.length ? [enemies] : [];
  if (def.target === "twoEnemies") {
    const pairs: number[][] = [];
    for (let i = 0; i < enemies.length; i += 1) {
      for (let j = i + 1; j < enemies.length; j += 1) pairs.push([enemies[i], enemies[j]]);
    }
    if (enemies.length === 1) return [[enemies[0]]];
    return pairs;
  }
  return [];
}

export function canUse(state: MatchState, fighter: Fighter, name: string): boolean {
  const def = skillByName(name);
  if (!def) return false;
  if (fighter.sealed.includes(name)) return false;
  if (hasStatus(fighter, "束缚") && !(isCharge(name) || def.kind === "defend" || name === "脱困")) return false;
  if (hasStatus(fighter, "禁足") && isDamageSkill(name)) return false;
  if (name === "紧急跃迁" && fighter.jumpUsed) return false;
  if (name === "过载泄能" && fighter.energy <= 0) return false;
  if (name === "护盾" && fighter.armor >= ARMOR_CAP) return false;
  const cost = effectiveCost(fighter, def, false);
  if (fighter.energy < cost) return false;
  if (def.teamOnly && !state.teamMode) return name === "能量链路" || name === "圣光敷甲";
  return legalTargets(state, fighter.seat, name).length > 0 || def.target === "self";
}

export function effectiveCost(fighter: Fighter, def: SkillDef, timeoutGuard: boolean): number {
  if (timeoutGuard && (def.name === "蓄能" || def.name === "防御")) return def.cost;
  const slow = hasStatus(fighter, "缓滞") ? 1 : 0;
  return def.cost + slow;
}

export function timeoutPick(state: MatchState, seat: number, rng: Rng): ActionPick {
  const fighter = state.fighters[seat];
  const trySkill = (name: string): ActionPick | null => {
    if (!legalSkills(state, seat).includes(name) && !(name === "蓄能" || name === "防御")) {
      if (!carriedSkills(fighter).includes(name) || fighter.sealed.includes(name)) return null;
    }
    const def = skillByName(name);
    if (!def) return null;
    if (fighter.sealed.includes(name)) return null;
    if (hasStatus(fighter, "束缚") && !(isCharge(name) || def.kind === "defend" || name === "脱困")) return null;
    if (hasStatus(fighter, "禁足") && isDamageSkill(name)) return null;
    const cost = effectiveCost(fighter, def, name === "蓄能" || name === "防御");
    if (fighter.energy < cost) return null;
    const targets = pickTimeoutTargets(state, seat, def, rng);
    if (!targets) return null;
    return { skill: name, targets, source: "timeout" };
  };
  return trySkill("蓄能") ?? trySkill("防御") ?? randomLegal(state, seat, rng) ?? { skill: "", targets: [], source: "timeout" };
}

function randomLegal(state: MatchState, seat: number, rng: Rng): ActionPick | null {
  const skills = legalSkills(state, seat);
  if (!skills.length) return null;
  const skill = skills[Math.floor(rng() * skills.length)];
  const options = legalTargets(state, seat, skill);
  const targets = options[Math.floor(rng() * options.length)] ?? [seat];
  return { skill, targets, source: "timeout" };
}

function pickTimeoutTargets(state: MatchState, seat: number, def: SkillDef, rng: Rng): number[] | null {
  const options = legalTargets(state, seat, def.name);
  if (def.target === "self") return [seat];
  if (!options.length) return null;
  return options[Math.floor(rng() * options.length)];
}

export function normalizePick(
  state: MatchState,
  seat: number,
  pick: ActionPick | null,
  rng: Rng,
): ActionPick {
  const fighter = state.fighters[seat];
  if (!fighter.connected) return { ...timeoutPick(state, seat, rng), source: "disconnect" };
  if (!pick) return timeoutPick(state, seat, rng);
  if (pick.source === "llm-illegal") return { ...timeoutPick(state, seat, rng), source: "llm-illegal" };
  const ok = isLegalPick(state, seat, pick);
  if (ok) return pick;
  if (pick.source === "player") return { skill: "防御", targets: [seat], source: "illegal-human" };
  return timeoutPick(state, seat, rng);
}

export function isLegalPick(state: MatchState, seat: number, pick: ActionPick): boolean {
  if (!legalSkills(state, seat).includes(pick.skill)) return false;
  const options = legalTargets(state, seat, pick.skill);
  const key = [...pick.targets].sort((a, b) => a - b).join(",");
  return options.some((item) => [...item].sort((a, b) => a - b).join(",") === key);
}

function tempOf(fighter: Fighter, def: SkillDef): number {
  if (def.name === "过载泄能") return Math.max(1, Math.min(4, Math.floor(fighter.energy / 2)));
  return def.temp;
}

function bonusDamage(state: MatchState, actor: Fighter, pick: LivePick, target: Fighter, startBound: boolean): number {
  let bonus = 0;
  if (hasStatus(actor, "增幅") && isDamageSkill(pick.skill)) bonus += 1;
  if (actor.revengeReady && getStatus(actor, "复仇印")?.targetSeat === target.seat && isDamageSkill(pick.skill)) bonus += 1;
  if (pick.skill === "锁定追击" && isCharge(targetPickSkill(state, target.seat))) bonus += 1;
  if (pick.skill === "处决协议" && displayEnergy(target) === 0) bonus += 1;
  if (pick.skill === "暗影箭" && !targetPickedSeat(state, target.seat, actor.seat)) bonus += 1;
  if (pick.skill === "回马枪" && actor.lastSkill && isDefendLike(actor.lastSkill)) bonus += 1;
  if (pick.skill === "缴械力场" && (hasStatus(target, "主炮就绪") || hasStatus(target, "咒弓就绪"))) bonus += 1;
  if (pick.skill === "趁缚斩" && startBound) bonus += 1;
  if (pick.skill === "破隐刺" && ["全息诱饵", "镜像伪装", "相位披风"].includes(targetPickSkill(state, target.seat))) bonus += 1;
  if (pick.skill === "背水一击" && actor.armor === 0 && state.round > 1) bonus += 1;
  if (pick.skill === "过载炮" && actor.energy === 0) bonus += 1;
  return Math.min(BONUS_CAP, bonus);
}

let currentPicks: LivePick[] = [];

function targetPickSkill(_state: MatchState, seat: number): string {
  return currentPicks.find((item) => item.seat === seat)?.skill ?? "";
}

function targetPickedSeat(_state: MatchState, seat: number, target: number): boolean {
  return currentPicks.find((item) => item.seat === seat)?.targets.includes(target) ?? false;
}

export function resolveRound(state: MatchState, rawPicks: Array<ActionPick | null>, rng: Rng = Math.random): RoundLog {
  for (const fighter of state.fighters) {
    if (!fighter.alive) continue;
    if (fighter.pendingSlow) addStatus(fighter, { id: "缓滞" });
    if (fighter.pendingRoot) addStatus(fighter, { id: "禁足" });
    fighter.pendingSlow = false;
    fighter.pendingRoot = false;
    fighter.scanReveal = null;
    removeStatus(fighter, "伪装");
  }

  const startBound = state.fighters.map((item) => hasStatus(item, "束缚"));
  const startNeg = state.fighters.map((item) => NEGATIVE.filter((id) => hasStatus(item, id)));
  const startCurse = state.fighters.map((item) => hasStatus(item, "咒印"));

  const picks: LivePick[] = state.fighters.map((fighter, seat) => {
    if (!fighter.alive) {
      return { seat, skill: "", targets: [], source: "timeout", def: skillByName("防御")!, paid: 0, energyBefore: fighter.energy };
    }
    const normalized = normalizePick(state, seat, rawPicks[seat] ?? null, rng);
    let skillName = normalized.skill;
    let targets = normalized.targets;
    if (!skillName) {
      fighter.alive = false;
      return { seat, skill: "", targets: [], source: "timeout", def: skillByName("防御")!, paid: 0, energyBefore: fighter.energy };
    }
    if ((skillName === "能量链路" || skillName === "圣光敷甲") && !state.teamMode) {
      skillName = "防御";
      targets = [seat];
    }
    const def = skillByName(skillName)!;
    return {
      seat,
      skill: skillName,
      targets,
      source: normalized.source,
      def,
      paid: 0,
      energyBefore: fighter.energy,
    };
  });
  currentPicks = picks;

  const temp = state.fighters.map(() => 0);
  for (const pick of picks) {
    const fighter = state.fighters[pick.seat];
    if (!fighter.alive || !pick.skill) continue;
    const timeoutGuard = pick.source === "timeout" || pick.source === "disconnect" || pick.source === "llm-illegal";
    const cost = effectiveCost(fighter, pick.def, timeoutGuard && (pick.skill === "蓄能" || pick.skill === "防御"));
    pick.paid = Math.min(fighter.energy, cost);
    fighter.energy -= pick.paid;
    temp[pick.seat] = tempOf({ ...fighter, energy: pick.energyBefore }, pick.def);
    if (pick.skill === "过载泄能") fighter.energy = 0;
  }

  const cancelled = new Set<number>();
  const notes = state.fighters.map(() => "");
  const pendingCharge = state.fighters.map(() => 0);
  const absorbStolenCharge = new Set<number>();

  const curseFail = picks.filter((pick) => pick.skill === "咒蚀");
  for (const pick of curseFail) {
    const target = state.fighters[pick.targets[0]];
    const their = picks[target.seat];
    if (their && (their.skill === "吸收" || their.skill === "高级吸收")) {
      cancelled.add(target.seat);
      notes[target.seat] = "咒蚀打断吸收";
    }
  }

  const absorbs = picks
    .filter((pick) => (pick.skill === "吸收" || pick.skill === "高级吸收") && !cancelled.has(pick.seat))
    .sort((a, b) => a.seat - b.seat);
  const absorbedBy = new Map<number, number>();
  for (const pick of absorbs) {
    const targetSeat = pick.targets[0];
    if (absorbedBy.has(targetSeat)) continue;
    absorbedBy.set(targetSeat, pick.seat);
    const targetPick = picks[targetSeat];
    if (!targetPick) continue;
    const threshold = pick.skill === "高级吸收" ? 5 : 3;
    if (isCharge(targetPick.skill)) {
      absorbStolenCharge.add(targetSeat);
      pendingCharge[pick.seat] += chargeGain(targetPick.skill);
      notes[pick.seat] = "吸收蓄能";
    }
    if (targetPick.def.damage > 0 && targetPick.paid < threshold) {
      cancelled.add(targetSeat);
      state.fighters[pick.seat].energy += targetPick.paid;
      notes[targetSeat] = "被吸收取消";
    }
    const zeroCost = targetPick.paid === 0 && targetPick.skill !== "主炮齐射" && targetPick.skill !== "咒弹发射";
    if (zeroCost) {
      // reflect later into damage pool
      notes[pick.seat] = notes[pick.seat] || "零费反伤";
    }
  }

  for (const pick of picks) {
    if (pick.skill !== "能量燃烧" || cancelled.has(pick.seat)) continue;
    const targetSeat = pick.targets[0];
    const targetPick = picks[targetSeat];
    if (targetPick && isCharge(targetPick.skill) && !absorbStolenCharge.has(targetSeat)) {
      pendingCharge[pick.seat] += chargeGain(targetPick.skill);
      absorbStolenCharge.add(targetSeat);
      notes[pick.seat] = "燃烧夺能";
    }
  }

  const interrupt = new Set<number>();
  for (const pick of picks) {
    if (pick.skill !== "打断射击" || cancelled.has(pick.seat)) continue;
    const targetPick = picks[pick.targets[0]];
    if (targetPick && (targetPick.skill === "武装协议" || targetPick.skill === "魔导装填")) interrupt.add(targetPick.seat);
  }

  const hitsOnBinder = new Set<number>();
  const hits: HitLog[] = [];
  const dmg = state.fighters.map(() => 0);
  const ignoreTemp = state.fighters.map(() => 0);
  const ignoreArmor = state.fighters.map(() => 0);
  const attackers = state.fighters.map(() => [] as number[]);

  const applyHit = (from: number, to: number, skill: string, raw: number) => {
    if (raw <= 0) return;
    hits.push({ from, to, skill, raw, cancelled: false });
    dmg[to] += raw;
    attackers[to].push(from);
    hitsOnBinder.add(to);
  };

  for (const pick of picks) {
    if (pick.skill !== "捆绑" || cancelled.has(pick.seat)) continue;
    const targetSeat = pick.targets[0];
    const their = picks[targetSeat];
    if (their && !their.targets.includes(pick.seat)) addStatus(state.fighters[targetSeat], { id: "束缚", sourceSeat: pick.seat });
  }

  for (const pick of picks) {
    const actor = state.fighters[pick.seat];
    if (!actor.alive || !pick.skill || cancelled.has(pick.seat)) continue;
    if (pick.skill === "封印") {
      const target = state.fighters[pick.targets[0]];
      const would = 1;
      const blocked = Math.min(temp[target.seat], would);
      const remain = would - blocked;
      if (remain > target.armor && remain > 0) {
        const sealedSkill = picks[target.seat]?.skill;
        if (sealedSkill && !target.sealed.includes(sealedSkill)) target.sealed.push(sealedSkill);
        notes[pick.seat] = "封印成功";
      }
    }
    if (isCharge(pick.skill) && !absorbStolenCharge.has(pick.seat)) pendingCharge[pick.seat] += chargeGain(pick.skill);
    if (pick.skill === "护盾") actor.armor = Math.min(ARMOR_CAP, actor.armor + 1);
    if (pick.skill === "圣光敷甲" && state.teamMode) {
      const ally = state.fighters[pick.targets[0]];
      if (ally) ally.armor = Math.min(ARMOR_CAP, ally.armor + 1);
    }
    if (pick.skill === "能量链路" && state.teamMode) {
      const ally = state.fighters[pick.targets[0]];
      if (ally && actor.energy >= 1) {
        actor.energy -= 1;
        ally.energy += 1;
      }
    }
    if (pick.skill === "净化术") {
      for (const id of startNeg[pick.seat]) removeStatus(actor, id);
    }
    if (pick.skill === "状态嫁接") {
      const bag = startNeg[pick.seat];
      if (!bag.length) {
        temp[pick.seat] = 5;
        notes[pick.seat] = "嫁接失败视为防御";
      } else {
        const order: StatusId[] = ["束缚", "咒印", "缓滞", "禁足", "绊雷"];
        const moved = order.find((id) => bag.includes(id));
        if (moved) {
          removeStatus(actor, moved);
          addStatus(state.fighters[pick.targets[0]], { id: moved, sourceSeat: pick.seat });
        }
      }
    }
    if (pick.skill === "缓滞力场") state.fighters[pick.targets[0]].pendingSlow = true;
    if (pick.skill === "镜像伪装") addStatus(actor, { id: "伪装" });
    if (pick.skill === "相位披风") actor.pendingRoot = true;
    if (pick.skill === "复仇印") {
      addStatus(actor, { id: "复仇印", targetSeat: pick.targets[0] });
      actor.revengeReady = false;
    }
    if (pick.skill === "绊雷") addStatus(actor, { id: "绊雷" });
    if (pick.skill === "增幅") addStatus(actor, { id: "增幅" });
    if (pick.skill === "脱困") removeStatus(actor, "束缚");
    if (pick.skill === "武装协议" && !interrupt.has(pick.seat)) addStatus(actor, { id: "主炮就绪" });
    if (pick.skill === "魔导装填" && !interrupt.has(pick.seat)) addStatus(actor, { id: "咒弓就绪" });
    if (pick.skill === "战术扫描") actor.scanSeat = pick.targets[0];
    if (pick.skill === "紧急跃迁") actor.jumpUsed = true;
  }

  for (const pick of absorbs) {
    if (cancelled.has(pick.seat)) continue;
    const targetPick = picks[pick.targets[0]];
    if (!targetPick) continue;
    const zeroCost = targetPick.paid === 0 && targetPick.skill !== "主炮齐射" && targetPick.skill !== "咒弹发射";
    if (zeroCost) applyHit(pick.seat, pick.targets[0], pick.skill, pick.paid || pick.def.cost);
  }

  for (const pick of picks) {
    const actor = state.fighters[pick.seat];
    if (!actor.alive || !pick.skill || cancelled.has(pick.seat)) continue;
    if (!isDamageSkill(pick.skill) || pick.skill === "延时咒印" || pick.skill === "封印") continue;
    const targetSeat = pick.targets[0];
    const target = state.fighters[targetSeat];
    if (!target) continue;
    let raw = pick.def.damage + bonusDamage(state, actor, pick, target, startBound[targetSeat]);
    if (pick.skill === "咒印引爆" && startCurse[targetSeat]) {
      raw += 2 + 1;
      removeStatus(target, "咒印");
      startCurse[targetSeat] = false;
    }
    if (pick.skill === "双重咏唱") raw = 4 + bonusDamage(state, actor, pick, target, startBound[targetSeat]);
    if (pick.skill === "破势斩" && ["防御", "高级防御"].includes(picks[targetSeat]?.skill ?? "")) ignoreTemp[targetSeat] += 2;
    if (pick.skill === "相位穿透") ignoreTemp[targetSeat] += 2;
    if (pick.skill === "穿甲弹") ignoreArmor[targetSeat] += 2;
    if (pick.def.target === "allEnemies") {
      for (const enemy of enemiesOf(state, pick.seat)) applyHit(pick.seat, enemy.seat, pick.skill, pick.def.damage + bonusDamage(state, actor, pick, enemy, startBound[enemy.seat]));
    } else if (pick.def.target === "twoEnemies") {
      for (const seat of pick.targets) applyHit(pick.seat, seat, pick.skill, 1);
    } else if (pick.skill === "连锁电弧") {
      applyHit(pick.seat, targetSeat, pick.skill, 2 + bonusDamage(state, actor, pick, target, startBound[targetSeat]));
      const others = enemiesOf(state, pick.seat).filter((item) => item.seat !== targetSeat);
      if (others.length) applyHit(pick.seat, others[Math.floor(rng() * others.length)].seat, pick.skill, 1);
    } else {
      applyHit(pick.seat, targetSeat, pick.skill, raw);
    }
    if (pick.skill === "缴械力场") {
      removeStatus(target, "主炮就绪");
      removeStatus(target, "咒弓就绪");
    }
    if (pick.skill === "主炮齐射") removeStatus(actor, "主炮就绪");
    if (pick.skill === "咒弹发射") removeStatus(actor, "咒弓就绪");
    if (hasStatus(actor, "增幅")) removeStatus(actor, "增幅");
    if (actor.revengeReady) {
      removeStatus(actor, "复仇印");
      actor.revengeReady = false;
    }
  }

  for (const pick of picks) {
    if (pick.skill !== "捆绑" || cancelled.has(pick.seat)) continue;
    if (hitsOnBinder.has(pick.seat) && attackers[pick.seat].includes(pick.targets[0])) {
      removeStatus(state.fighters[pick.targets[0]], "束缚");
    }
  }

  for (let seat = 0; seat < state.fighters.length; seat += 1) {
    if (startCurse[seat] && state.fighters[seat].alive) dmg[seat] += 2;
  }

  for (let seat = 0; seat < state.fighters.length; seat += 1) {
    if (hasStatus(state.fighters[seat], "绊雷") && attackers[seat].length) temp[seat] += 1;
  }

  const previewDead = state.fighters.map((fighter, seat) => {
    if (!fighter.alive) return false;
    return wouldHurt(temp[seat], fighter.armor, dmg[seat], ignoreTemp[seat], ignoreArmor[seat]);
  });

  for (const pick of picks) {
    if (pick.skill !== "弹射弹" || cancelled.has(pick.seat)) continue;
    const main = pick.targets[0];
    if (!previewDead[main] && !wouldHurt(temp[main], state.fighters[main].armor, dmg[main], ignoreTemp[main], ignoreArmor[main])) {
      const others = enemiesOf(state, pick.seat).filter((item) => item.seat !== main);
      if (others.length) applyHit(pick.seat, others[Math.floor(rng() * others.length)].seat, "弹射弹", 1);
    }
  }

  const lostArmor = state.fighters.map(() => false);
  const hurt = state.fighters.map(() => false);
  for (let seat = 0; seat < state.fighters.length; seat += 1) {
    const fighter = state.fighters[seat];
    if (!fighter.alive) continue;
    const result = applyArmor(temp[seat], fighter.armor, dmg[seat], ignoreTemp[seat], ignoreArmor[seat]);
    temp[seat] = result.temp;
    if (result.armor < fighter.armor || result.tempLost) lostArmor[seat] = true;
    fighter.armor = result.armor;
    hurt[seat] = result.hp > 0;
  }

  for (let seat = 0; seat < state.fighters.length; seat += 1) {
    const fighter = state.fighters[seat];
    if (!fighter.alive) continue;
    if (hasStatus(fighter, "绊雷")) {
      if (!hurt[seat] && attackers[seat].length) {
        const victim = Math.min(...attackers[seat]);
        dmg[victim] += 1;
        const result = applyArmor(temp[victim], state.fighters[victim].armor, 1, 0, 0);
        state.fighters[victim].armor = result.armor;
        temp[victim] = result.temp;
        if (result.hp > 0) hurt[victim] = true;
      }
      removeStatus(fighter, "绊雷");
    }
    const pick = picks[seat];
    if (pick.skill === "偏折力场" && attackers[seat].length && !hurt[seat]) {
      for (const from of new Set(attackers[seat])) state.fighters[from].energy = Math.max(0, state.fighters[from].energy - 1);
    }
    if (pick.skill === "电磁脉冲" && !hurt[pick.targets[0]]) {
      state.fighters[pick.targets[0]].energy = Math.max(0, state.fighters[pick.targets[0]].energy - 1);
    }
    if (pick.skill === "吸星" && lostArmor[pick.targets[0]]) fighter.energy += 1;
  }

  for (const pick of picks) {
    if (pick.skill === "延时咒印" && !cancelled.has(pick.seat)) {
      state.fighters[pick.targets[0]].pendingCurse = true;
    }
  }

  for (let seat = 0; seat < state.fighters.length; seat += 1) {
    state.fighters[seat].energy += pendingCharge[seat];
    if (state.fighters[seat].pendingCurse) {
      addStatus(state.fighters[seat], { id: "咒印" });
      state.fighters[seat].pendingCurse = false;
    }
    if (hasStatus(state.fighters[seat], "复仇印")) state.fighters[seat].revengeReady = true;
    if (state.fighters[seat].scanSeat != null) {
      const seen = picks[state.fighters[seat].scanSeat!];
      state.fighters[seat].scanReveal = seen?.skill ?? null;
      state.fighters[seat].scanSeat = null;
    }
  }

  const jumped = state.fighters.map(() => false);
  for (let seat = 0; seat < state.fighters.length; seat += 1) {
    const fighter = state.fighters[seat];
    if (!fighter.alive) continue;
    if (hurt[seat] && picks[seat].skill === "紧急跃迁") {
      fighter.energy = 0;
      fighter.armor = 0;
      hurt[seat] = false;
      jumped[seat] = true;
    }
  }

  const seats: SeatResult[] = state.fighters.map((fighter, seat) => {
    const died = fighter.alive && hurt[seat];
    if (died) fighter.alive = false;
    fighter.lastSkill = picks[seat].skill || fighter.lastSkill;
    fighter.lastTargets = picks[seat].targets;
    removeStatus(fighter, "缓滞");
    return {
      seat,
      skill: picks[seat].skill,
      targets: picks[seat].targets,
      cancelled: cancelled.has(seat),
      timeout: picks[seat].source === "timeout" || picks[seat].source === "disconnect" || picks[seat].source === "llm-illegal",
      note: notes[seat] || (picks[seat].source === "disconnect" ? "掉线按超时" : picks[seat].source === "llm-illegal" ? "模型犯规，按超时" : ""),
      energy: fighter.energy,
      armor: fighter.armor,
      temp: temp[seat],
      damageTaken: dmg[seat],
      died,
      jumped: jumped[seat],
    };
  });

  const teams = new Set(living(state).map((item) => item.team));
  let winnerTeams: number[] | null = null;
  let draw = false;
  if (teams.size === 0) {
    draw = true;
    winnerTeams = [];
  } else if (teams.size === 1) {
    winnerTeams = [...teams];
  }

  const log: RoundLog = { round: state.round, seats, winnerTeams, draw };
  state.lastLog = log;
  state.history.push(seats.filter((item) => item.skill).map((item) => `${item.seat}:${item.skill}`).join(" "));
  state.winnerTeams = winnerTeams;
  state.draw = draw;
  if (!winnerTeams) state.round += 1;
  return log;
}

function wouldHurt(temp: number, armor: number, damage: number, ignTemp: number, ignArmor: number): boolean {
  return applyArmor(temp, armor, damage, ignTemp, ignArmor).hp > 0;
}

function applyArmor(temp: number, armor: number, damage: number, ignTemp: number, ignArmor: number) {
  let left = damage;
  const usableTemp = Math.max(0, temp - Math.min(temp, ignTemp));
  const eatTemp = Math.min(usableTemp, left);
  left -= eatTemp;
  const tempLeft = temp - eatTemp;
  const usableArmor = Math.max(0, armor - Math.min(armor, ignArmor));
  const eatArmor = Math.min(usableArmor, left);
  left -= eatArmor;
  return { temp: Math.max(0, tempLeft), armor: armor - eatArmor, hp: left, tempLost: eatTemp > 0 };
}

export function publicFighters(state: MatchState, viewerSeat: number | null) {
  return state.fighters.map((fighter) => ({
    seat: fighter.seat,
    name: fighter.name,
    team: fighter.team,
    isAi: fighter.isAi,
    energy: fighter.energy,
    displayEnergy: displayEnergy(fighter),
    armor: fighter.armor,
    alive: fighter.alive,
    connected: fighter.connected,
    loadout: fighter.loadout,
    sealed: fighter.sealed,
    statuses: fighter.statuses,
    lastSkill: fighter.lastSkill,
    scanReveal: viewerSeat === fighter.seat ? fighter.scanReveal : null,
  }));
}
