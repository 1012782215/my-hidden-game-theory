import type { Fighter, PlayerStatus, StatusId } from "./types.ts";

export const NEGATIVE: StatusId[] = ["束缚", "咒印", "缓滞", "禁足", "绊雷"];

export function hasStatus(fighter: Fighter, id: StatusId): boolean {
  return fighter.statuses.some((item) => item.id === id);
}

export function getStatus(fighter: Fighter, id: StatusId): PlayerStatus | undefined {
  return fighter.statuses.find((item) => item.id === id);
}

export function addStatus(fighter: Fighter, status: PlayerStatus): void {
  const existing = fighter.statuses.find((item) => item.id === status.id);
  if (existing) {
    existing.sourceSeat = status.sourceSeat;
    existing.targetSeat = status.targetSeat;
    return;
  }
  fighter.statuses.push({ ...status });
}

export function removeStatus(fighter: Fighter, id: StatusId): void {
  fighter.statuses = fighter.statuses.filter((item) => item.id !== id);
}

export function clearNegatives(fighter: Fighter, only?: StatusId[]): void {
  const ban = new Set(only ?? NEGATIVE);
  fighter.statuses = fighter.statuses.filter((item) => !ban.has(item.id));
}

export function extraSkills(fighter: Fighter): string[] {
  const names: string[] = [];
  if (hasStatus(fighter, "束缚")) names.push("脱困");
  if (hasStatus(fighter, "主炮就绪")) names.push("主炮齐射");
  if (hasStatus(fighter, "咒弓就绪")) names.push("咒弹发射");
  return names;
}

export function carriedSkills(fighter: Fighter): string[] {
  return ["蓄能", "防御", "普通攻击", "护盾", ...fighter.loadout, ...extraSkills(fighter)];
}

export function displayEnergy(fighter: Fighter): number {
  return hasStatus(fighter, "伪装") ? 0 : fighter.energy;
}
