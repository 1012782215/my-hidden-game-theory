import { jevReady } from "./config.ts";
import { enemiesOf, isLegalPick, legalSkills, legalTargets, type MatchState } from "./engine.ts";
import { askJev } from "./llm.ts";
import { isCharge, isDamageSkill, poolSkills, skillByName } from "./skills.ts";
import { hasStatus } from "./status.ts";
import type { ActionPick, Fighter } from "./types.ts";

export function scriptLoadout(seat: number, teamMode: boolean): string[] {
  const personal = ["吸收", "高级防御", "连射", "咒蚀", "净化术", "备用蓄能"];
  const team = ["吸收", "高级防御", "能量链路", "圣光敷甲", "连射", "净化术"];
  const base = [...(teamMode ? team : personal)];
  const pool = poolSkills().map((item) => item.name);
  let i = seat;
  while (base.length < 6) {
    const name = pool[i % pool.length];
    if (!base.includes(name) && (teamMode || !poolSkills().find((item) => item.name === name)?.teamOnly)) base.push(name);
    i += 1;
  }
  if (seat % 2 === 1) base[5] = teamMode ? "打断射击" : "高级蓄能";
  return base.slice(0, 6);
}

export function scriptPick(state: MatchState, seat: number, rng: () => number = Math.random): ActionPick {
  const fighter = state.fighters[seat];
  const enemies = enemiesOf(state, seat);
  const legal = legalSkills(state, seat);
  if (!legal.length) return { skill: "防御", targets: [seat], source: "timeout" };
  if (hasStatus(fighter, "束缚")) {
    const allowed = legal.filter((name) => name === "脱困" || name === "防御" || name === "高级防御" || isCharge(name));
    const skill = sample(allowed.map((name) => [name, name === "脱困" ? 8 : isCharge(name) ? 2 : 3]), rng);
    return actionFor(state, seat, skill, enemies);
  }
  const weights = legal.map((name) => [name, scoreSkill(state, fighter, enemies, name)] as [string, number]);
  return actionFor(state, seat, sample(weights, rng), enemies);
}

function scoreSkill(state: MatchState, fighter: Fighter, enemies: Fighter[], name: string): number {
  const def = skillByName(name);
  if (!def) return 0.05;
  const threatened = fighter.armor === 0 && enemies.some((item) => item.energy >= 1 || armed(item));
  const lethal = fighter.armor === 0 && enemies.some((item) => armed(item));
  const broke = enemies.some((item) => item.energy === 0 && !armed(item));
  const charged = enemies.some((item) => item.lastSkill != null && isCharge(item.lastSkill));
  const repeated = fighter.lastSkill === name;
  let score = 1;
  if (isCharge(name)) {
    score += fighter.energy < 3 ? 4 : 1;
    if (threatened) score *= 0.45;
    if (lethal) score *= 0.15;
  } else if (def.kind === "defend" || name === "防御" || name === "高级防御") {
    score += threatened ? 3 : 1.2;
    if (broke) score *= 0.4;
  } else if (name === "吸收" || name === "高级吸收") {
    score += charged ? 6 : 2.5;
    if (enemies.some((item) => item.energy <= 2)) score += 2;
    if (lethal) score += 4;
  } else if (isDamageSkill(name)) {
    score += 3.4;
    if (broke || charged) score += 2.5;
    if (name === "普通攻击") score += 1.2;
  } else if (name === "护盾") {
    score += fighter.armor < 2 ? 2 : 0.4;
    if (threatened) score *= 0.5;
  } else {
    score += 1.4;
  }
  if (repeated && (name === "防御" || name === "高级防御" || isCharge(name))) score *= 0.22;
  const style = fighter.seat % 3;
  if (style === 0 && isDamageSkill(name)) score *= 1.45;
  if (style === 1 && isCharge(name)) score *= 1.45;
  if (style === 2 && (name === "吸收" || name === "高级吸收" || name === "全息诱饵")) score *= 1.5;
  if (style === 2 && def.kind === "defend") score *= 0.7;
  return Math.max(0.05, score);
}

function armed(fighter: Fighter): boolean {
  return hasStatus(fighter, "主炮就绪") || hasStatus(fighter, "咒弓就绪");
}

function sample(entries: Array<[string, number]>, rng: () => number): string {
  const list = entries.filter((item) => item[1] > 0).sort((a, b) => b[1] - a[1]);
  const total = list.reduce((sum, item) => sum + item[1], 0);
  let roll = rng() * total;
  for (const [name, weight] of list) {
    roll -= weight;
    if (roll <= 0) return name;
  }
  return list[0]?.[0] ?? "防御";
}

function actionFor(state: MatchState, seat: number, skill: string, enemies: Fighter[]): ActionPick {
  const options = legalTargets(state, seat, skill);
  const prey = [...enemies].sort((a, b) => a.armor - b.armor || a.energy - b.energy || a.seat - b.seat)[0];
  const targets = (prey && options.find((item) => item.includes(prey.seat))) || options[0] || [seat];
  const action: ActionPick = { skill, targets, source: "player" };
  return isLegalPick(state, seat, action) ? action : { skill: "防御", targets: [seat], source: "player" };
}

export async function jevPick(state: MatchState, seat: number): Promise<ActionPick> {
  if (!jevReady()) return scriptPick(state, seat);
  const skills = legalSkills(state, seat);
  const fighter = state.fighters[seat];
  const enemies = enemiesOf(state, seat);
  const criteria = Object.fromEntries(skills.map((name) => {
    const def = skillByName(name);
    return [name, `${def?.kind ?? "skill"}, cost ${def?.cost ?? 0}, damage ${def?.damage ?? 0}. ${def?.desc ?? name}`];
  }));
  const answers = await askJev({
    round: state.round,
    you: { energy: fighter.energy, armor: fighter.armor, lastSkill: fighter.lastSkill, statuses: fighter.statuses.map((item) => item.id) },
    enemies: enemies.map((item) => ({ seat: item.seat, energy: item.energy, armor: item.armor, lastSkill: item.lastSkill, loadout: item.loadout })),
    note: "Hidden simultaneous pick. Choose one legal skill. Mix charge, attack, absorb, and guard.",
  }, {
    skill: { type: "choice", instructions: "Pick one legal skill for this round. Do nothing else.", criteria },
  });
  const choice = answers?.skill;
  const skill = choice && typeof choice === "object" && "choice" in choice ? String(choice.choice) : "";
  if (!skill) return scriptPick(state, seat);
  const target = enemies.sort((a, b) => a.armor - b.armor || a.energy - b.energy)[0]?.seat ?? seat;
  return coerceModelPick(state, seat, skill, target);
}

function coerceModelPick(state: MatchState, seat: number, skill: string, targetRaw: unknown): ActionPick {
  let targets: number[] = [];
  if (targetRaw === "自己" || targetRaw === "self" || targetRaw === seat) targets = [seat];
  else if (typeof targetRaw === "number") targets = [targetRaw];
  else if (typeof targetRaw === "string" && /^\d+$/.test(targetRaw)) targets = [Number(targetRaw)];
  else targets = legalTargets(state, seat, skill)[0] ?? [seat];
  const action: ActionPick = { skill, targets, source: "player" };
  if (!isLegalPick(state, seat, action)) return { skill, targets, source: "llm-illegal" };
  return action;
}

export async function chooseAiPick(state: MatchState, seat: number): Promise<ActionPick> {
  const fighter = state.fighters[seat];
  if (fighter.aiMode !== "jev" && fighter.aiMode !== "llm") return scriptPick(state, seat);
  if (!jevReady()) return scriptPick(state, seat);
  return jevPick(state, seat);
}
