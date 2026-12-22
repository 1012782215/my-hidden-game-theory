export type StatusId =
  | "束缚"
  | "主炮就绪"
  | "咒弓就绪"
  | "增幅"
  | "咒印"
  | "缓滞"
  | "伪装"
  | "复仇印"
  | "绊雷"
  | "禁足";

export type PlayerStatus = {
  id: StatusId;
  sourceSeat?: number;
  targetSeat?: number;
};

export type Fighter = {
  seat: number;
  name: string;
  team: number;
  isAi: boolean;
  aiMode: "script" | "jev" | "llm";
  energy: number;
  armor: number;
  alive: boolean;
  connected: boolean;
  loadout: string[];
  sealed: string[];
  statuses: PlayerStatus[];
  jumpUsed: boolean;
  lastSkill: string | null;
  lastTargets: number[];
  pendingSlow: boolean;
  pendingRoot: boolean;
  pendingCurse: boolean;
  revengeReady: boolean;
  scanSeat: number | null;
  scanReveal: string | null;
};

export type ActionPick = {
  skill: string;
  targets: number[];
  source: "player" | "timeout" | "illegal-human" | "llm-illegal" | "disconnect";
};

export type PublicFighter = {
  seat: number;
  name: string;
  team: number;
  isAi: boolean;
  energy: number;
  displayEnergy: number;
  armor: number;
  alive: boolean;
  connected: boolean;
  loadout: string[];
  sealed: string[];
  statuses: PlayerStatus[];
  lastSkill: string | null;
  scanReveal: string | null;
};

export type HitLog = {
  from: number;
  to: number;
  skill: string;
  raw: number;
  cancelled: boolean;
};

export type SeatResult = {
  seat: number;
  skill: string;
  targets: number[];
  cancelled: boolean;
  timeout: boolean;
  note: string;
  energy: number;
  armor: number;
  temp: number;
  damageTaken: number;
  died: boolean;
  jumped: boolean;
};

export type RoundLog = {
  round: number;
  seats: SeatResult[];
  winnerTeams: number[] | null;
  draw: boolean;
};

export type GamePhase = "lobby" | "loadout" | "pick" | "reveal" | "ended";
