import { chooseAiPick, scriptLoadout } from "./ai.ts";
import {
  createFighter,
  createMatch,
  legalSkills,
  legalTargets,
  publicFighters,
  resolveRound,
  type MatchState,
} from "./engine.ts";
import { poolSkills } from "./skills.ts";
import type { ActionPick, GamePhase } from "./types.ts";

export type ClientSeat = {
  id: string;
  name: string;
  seat: number | null;
};

export type Room = {
  id: string;
  hostId: string;
  phase: GamePhase;
  teamCount: number;
  teamSize: number;
  aiMode: "script" | "jev";
  clients: ClientSeat[];
  match: MatchState | null;
  loadouts: Record<number, string[]>;
  picks: Record<number, ActionPick | null>;
  deadline: number;
  spectators: string[];
};

const rooms = new Map<string, Room>();

export function listRooms() {
  return [...rooms.values()].map((room) => ({
    id: room.id,
    phase: room.phase,
    players: room.clients.length,
    teamCount: room.teamCount,
    teamSize: room.teamSize,
  }));
}

export function getRoom(id: string): Room | undefined {
  return rooms.get(id);
}

export function createRoom(hostId: string, name: string, teamCount: number, teamSize: number, aiMode: "script" | "jev"): Room {
  const id = Math.random().toString(36).slice(2, 6).toUpperCase();
  const room: Room = {
    id,
    hostId,
    phase: "lobby",
    teamCount: clamp(teamCount, 1, 10),
    teamSize: clamp(teamSize, 1, 10),
    aiMode,
    clients: [{ id: hostId, name, seat: 0 }],
    match: null,
    loadouts: {},
    picks: {},
    deadline: 0,
    spectators: [],
  };
  if (room.teamCount * room.teamSize > 10) {
    room.teamCount = 2;
    room.teamSize = 1;
  }
  rooms.set(id, room);
  return room;
}

export function joinRoom(room: Room, clientId: string, name: string): string | null {
  if (room.phase !== "lobby") return "already-started";
  const cap = room.teamCount > 1 ? room.teamCount * room.teamSize : room.teamSize;
  if (room.clients.length >= cap) return "full";
  room.clients.push({ id: clientId, name, seat: room.clients.length });
  return null;
}

export function fillAi(room: Room): void {
  const need = room.teamCount > 1 ? room.teamCount * room.teamSize : room.teamSize;
  while (room.clients.length < need) {
    const seat = room.clients.length;
    room.clients.push({ id: `ai-${seat}`, name: `AI${seat + 1}`, seat });
  }
}

export function startLoadout(room: Room): void {
  fillAi(room);
  const teamMode = room.teamCount > 1;
  const fighters = room.clients.map((client, seat) =>
    createFighter({
      seat,
      name: client.name,
      team: teamMode ? Math.floor(seat / room.teamSize) : seat,
      isAi: client.id.startsWith("ai-"),
      aiMode: room.aiMode,
    }),
  );
  room.match = createMatch(fighters, teamMode);
  room.phase = "loadout";
  room.deadline = Date.now() + 20000;
  room.loadouts = {};
  for (const fighter of fighters) {
    if (fighter.isAi) room.loadouts[fighter.seat] = scriptLoadout(fighter.seat, teamMode);
  }
}

export function submitLoadout(room: Room, seat: number, loadout: string[]): string | null {
  if (room.phase !== "lobby" && room.phase !== "loadout") return "locked";
  const pool = new Set(poolSkills().map((item) => item.name));
  const unique = [...new Set(loadout)].filter((name) => pool.has(name)).slice(0, 6);
  const teamMode = room.teamCount > 1;
  if (!teamMode && unique.some((name) => poolSkills().find((item) => item.name === name)?.teamOnly)) {
    return "team-only";
  }
  room.loadouts[seat] = unique;
  return null;
}

export function startMatch(room: Room): void {
  fillAi(room);
  const teamMode = room.teamCount > 1;
  const fighters = room.clients.map((client, seat) =>
    createFighter({
      seat,
      name: client.name,
      team: teamMode ? Math.floor(seat / room.teamSize) : seat,
      isAi: client.id.startsWith("ai-"),
      aiMode: room.aiMode,
    }),
  );
  room.match = createMatch(fighters, teamMode);
  for (const fighter of fighters) {
    if (fighter.isAi) room.loadouts[fighter.seat] = scriptLoadout(fighter.seat, teamMode);
  }
  finishLoadout(room);
}

export function finishLoadout(room: Room): void {
  if (!room.match) return;
  const pool = poolSkills().map((item) => item.name);
  for (const fighter of room.match.fighters) {
    let loadout = room.loadouts[fighter.seat] ?? [];
    for (const name of pool) {
      if (loadout.length >= 6) break;
      if (!loadout.includes(name) && (room.match.teamMode || !poolSkills().find((item) => item.name === name)?.teamOnly)) {
        loadout.push(name);
      }
    }
    fighter.loadout = loadout.slice(0, 6);
  }
  beginPick(room);
}

export function beginPick(room: Room): void {
  room.phase = "pick";
  room.deadline = Date.now() + 5000;
  room.picks = {};
  if (!room.match) return;
  for (const fighter of room.match.fighters) {
    if (fighter.alive && fighter.isAi) room.picks[fighter.seat] = null;
  }
}

export function submitPick(room: Room, seat: number, pick: ActionPick): void {
  room.picks[seat] = pick;
}

export async function fillAiPicks(room: Room): Promise<void> {
  if (!room.match) return;
  await Promise.all(
    room.match.fighters.map(async (fighter) => {
      if (!fighter.alive || !fighter.isAi) return;
      room.picks[fighter.seat] = await chooseAiPick(room.match!, fighter.seat);
    }),
  );
}

export function allHumansReady(room: Room, kind: "loadout" | "pick"): boolean {
  if (!room.match) return false;
  return room.match.fighters.every((fighter) => {
    if (!fighter.alive || fighter.isAi) return true;
    if (kind === "loadout") return (room.loadouts[fighter.seat] ?? []).length === 6;
    return Boolean(room.picks[fighter.seat]);
  });
}

export function resolveIfReady(room: Room, force: boolean): boolean {
  if (!room.match || room.phase !== "pick") return false;
  if (!force && !room.match.fighters.every((fighter) => !fighter.alive || room.picks[fighter.seat])) return false;
  const raw = room.match.fighters.map((fighter) => room.picks[fighter.seat] ?? null);
  const log = resolveRound(room.match, raw);
  room.phase = log.winnerTeams ? "ended" : "reveal";
  return true;
}

export function snapshot(room: Room, viewerSeat: number | null) {
  return {
    id: room.id,
    phase: room.phase,
    teamCount: room.teamCount,
    teamSize: room.teamSize,
    deadline: room.deadline,
    hostId: room.hostId,
    clients: room.clients.map((client) => ({
      id: client.id,
      name: client.name,
      seat: client.seat,
      ready: client.seat != null && (room.loadouts[client.seat] ?? []).length === 6,
    })),
    yourLoadout: viewerSeat != null ? room.loadouts[viewerSeat] ?? [] : [],
    fighters: room.match ? publicFighters(room.match, viewerSeat) : [],
    log: room.match?.lastLog ?? null,
    winnerTeams: room.match?.winnerTeams ?? null,
    draw: room.match?.draw ?? false,
    round: room.match?.round ?? 0,
    legal: room.match && viewerSeat != null && room.phase === "pick"
      ? Object.fromEntries(legalSkills(room.match, viewerSeat).map((name) => [name, legalTargets(room.match!, viewerSeat, name)]))
      : {},
    pool: poolSkills(),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value || min));
}
