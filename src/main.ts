import { FIXED_SKILLS, SKILLS, poolSkills, type SkillDef } from "../server/skills.ts";
import {
  getLang,
  setLang,
  skillDesc,
  skillName,
  statusName,
  t,
  type Lang,
} from "./i18n.ts";

type FighterView = {
  seat: number;
  name: string;
  team: number;
  energy: number;
  displayEnergy: number;
  armor: number;
  alive: boolean;
  loadout: string[];
  sealed: string[];
  statuses: Array<{ id: string }>;
  lastSkill: string | null;
};

type RoomState = {
  id: string;
  phase: string;
  teamCount: number;
  teamSize: number;
  deadline: number;
  hostId: string;
  clients: Array<{ id: string; name: string; seat: number | null; ready: boolean }>;
  yourLoadout: string[];
  fighters: FighterView[];
  log: { seats: Array<{ seat: number; skill: string; cancelled: boolean; timeout: boolean; note: string; damageTaken: number; died: boolean; temp: number }> } | null;
  winnerTeams: number[] | null;
  draw: boolean;
  round: number;
  legal: Record<string, number[][]>;
};

const LOADOUT_KEY = "yishun-loadout";
const NAME_KEY = "yishun-name";
const DEFAULT_LOADOUT = ["吸收", "高级防御", "高级蓄能", "备用蓄能", "连射", "净化术"];

const app = document.querySelector<HTMLDivElement>("#app")!;
let lang: Lang = getLang();
let ws: WebSocket | null = null;
let myId = "";
let you: number | null = null;
let lan = "";
let port = 5188;
let state: RoomState | null = null;
let selected: string[] = loadSaved();
let pendingSkill = "";
let screen: "lobby" | "settings" = "lobby";
let filter: "all" | "attack" | "func" | "charge" | "defend" = "all";
let configForm = {
  baseUrl: "https://api.typesafe.ai",
  apiKey: "",
  model: "jev-latest",
};
let timerHandle = 0;
let playerName = localStorage.getItem(NAME_KEY) || "Player";

function loadSaved(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(LOADOUT_KEY) || "[]") as string[];
    return raw.filter((name) => poolSkills().some((skill) => skill.name === name)).slice(0, 6);
  } catch {
    return [...DEFAULT_LOADOUT];
  }
}

function saveLoadout(): void {
  localStorage.setItem(LOADOUT_KEY, JSON.stringify(selected));
  if (state?.phase === "lobby") send({ type: "loadout", skills: selected });
}

function connect(): void {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  ws = new WebSocket(`${proto}://${location.host}`);
  ws.onmessage = (event) => {
    const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
    if (msg.type === "hello") {
      myId = String(msg.id);
      lan = String(msg.lan);
      port = Number(msg.port);
      render();
    }
    if (msg.type === "state") {
      state = msg.state as RoomState;
      you = (msg.you as number | null) ?? null;
      lan = String(msg.lan ?? lan);
      if (state.phase === "lobby" && state.yourLoadout?.length) selected = [...state.yourLoadout];
      render();
    }
    if (msg.type === "error") alert(String(msg.code));
  };
  ws.onclose = () => setTimeout(connect, 800);
}

function send(payload: unknown): void {
  ws?.send(JSON.stringify(payload));
}

function skillCard(skill: SkillDef, picked: boolean): string {
  return `<button class="skill ${skill.kind} ${picked ? "picked" : ""}" data-skill="${skill.name}">
    <strong>${skillName(lang, skill.name)}</strong>
    <div class="meta">
      <span class="chip">${t(lang, "cost")} ${skill.cost}</span>
      <span class="chip">${t(lang, "temp")} ${skill.temp}</span>
      <span class="chip">${t(lang, "damage")} ${skill.damage}</span>
    </div>
    <small>${skillDesc(lang, skill.name, skill.desc)}${skill.teamOnly ? ` · ${t(lang, "teamOnly")}` : ""}</small>
  </button>`;
}

function loadoutEditor(): string {
  const pool = poolSkills().filter((skill) => filter === "all" || skill.kind === filter || (filter === "func" && skill.kind === "buff"));
  return `<div class="panel">
    <h2>${t(lang, "preset")} · ${selected.length}/6</h2>
    <p class="hint">${t(lang, "presetHint")}</p>
    <p class="muted">${t(lang, "fixed")}: ${FIXED_SKILLS.map((name) => skillName(lang, name)).join(" / ")}</p>
    <div class="slots">${Array.from({ length: 6 }, (_, index) => {
      const name = selected[index];
      return `<div class="slot ${name ? "filled" : ""}">${name ? skillName(lang, name) : t(lang, "emptySlot")}</div>`;
    }).join("")}</div>
    <div class="filters">
      ${(["all", "attack", "func", "defend", "charge"] as const).map((key) => `<button class="${filter === key ? "active" : ""}" data-filter="${key}">${t(lang, key)}</button>`).join("")}
    </div>
    <div class="grid">${pool.map((skill) => skillCard(skill, selected.includes(skill.name))).join("")}</div>
  </div>`;
}

function render(): void {
  window.clearTimeout(timerHandle);
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  document.title = t(lang, "title");
  const left = state ? Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000)) : 0;
  app.innerHTML = `
    <div class="top">
      <div class="brand">
        <h1>${t(lang, "title")}</h1>
        <small class="muted">${t(lang, "subtitle")}</small>
      </div>
      <div class="row">
        <label>${t(lang, "language")}
          <select id="lang"><option value="en" ${lang === "en" ? "selected" : ""}>English</option><option value="zh" ${lang === "zh" ? "selected" : ""}>中文</option></select>
        </label>
        <button id="settingsBtn">${t(lang, "settings")}</button>
      </div>
    </div>
    ${screen === "settings" ? settingsView() : state ? roomView(left) : lobbyView()}
  `;
  bind();
}

function lobbyView(): string {
  return `<div class="layout">
    <div class="panel stack">
      <h2>${t(lang, "create")}</h2>
      <label>${t(lang, "name")} <input id="name" value="${playerName}" /></label>
      <label>${t(lang, "teams")} <input id="teams" type="number" min="1" max="10" value="1" /></label>
      <label>${t(lang, "teamSize")} <input id="size" type="number" min="1" max="10" value="2" /></label>
      <p class="hint">${t(lang, "ffaHint")}</p>
      <label>${t(lang, "aiMode")}
        <select id="aiMode"><option value="script">${t(lang, "scriptAi")}</option><option value="jev">${t(lang, "llmAi")}</option></select>
      </label>
      <button class="primary" id="create" ${selected.length === 6 ? "" : "disabled"}>${t(lang, "create")}</button>
      <label>${t(lang, "roomId")} <input id="roomId" /></label>
      <button id="join" ${selected.length === 6 ? "" : "disabled"}>${t(lang, "join")}</button>
      <div class="lan">${t(lang, "lan")}: ${lan}:${port}</div>
    </div>
    ${loadoutEditor()}
  </div>`;
}

function settingsView(): string {
  return `<div class="panel stack">
    <p class="hint">${t(lang, "hintLlm")}</p>
    <label>${t(lang, "baseUrl")} <input id="baseUrl" value="${configForm.baseUrl}" /></label>
    <label>${t(lang, "apiKey")} <input id="apiKey" value="${configForm.apiKey}" /></label>
    <label>${t(lang, "model")} <input id="model" value="${configForm.model}" /></label>
    <div class="row">
      <button class="primary" id="saveCfg">${t(lang, "save")}</button>
      <button id="backLobby">${t(lang, "back")}</button>
    </div>
  </div>`;
}

function roomView(left: number): string {
  if (!state) return "";
  if (state.phase === "lobby") {
    return `<div class="layout">
      <div class="panel stack">
        <h2>${t(lang, "roomId")} ${state.id}</h2>
        <div class="lan">${t(lang, "lan")}: ${lan}:${port}</div>
        <div class="seats">${state.clients.map((client) => `<div class="seat ${client.ready ? "ready" : ""}">
          <strong>${client.name}</strong>
          <div class="muted">${t(lang, "seat")} ${(client.seat ?? 0) + 1}</div>
          <div class="muted">${client.ready ? t(lang, "ready") : t(lang, "hiddenLoadout")}</div>
        </div>`).join("")}</div>
        ${state.hostId === myId ? `<button class="primary" id="start">${t(lang, "start")}</button>` : `<p class="muted">${t(lang, "waiting")}</p>`}
      </div>
      ${loadoutEditor()}
    </div>`;
  }
  const fighters = state.fighters;
  const log = state.log;
  return `<div class="panel">
    <div class="timer ${state.phase === "pick" && left <= 2 ? "hot" : ""}">${state.phase === "pick" ? left : t(lang, "title")}</div>
    ${state.phase === "ended" ? `<p>${state.draw ? t(lang, "draw") : `${t(lang, "winner")}: ${(state.winnerTeams ?? []).map((n) => n + 1).join(",")}`}</p>` : ""}
    <div class="seats">${fighters.map((fighter) => {
      const seatLog = log?.seats.find((item) => item.seat === fighter.seat);
      const canTarget = Boolean(pendingSkill && (state?.legal[pendingSkill] ?? []).some((item) => item.includes(fighter.seat)));
      return `<div class="fighter ${fighter.alive ? "" : "dead"} ${fighter.seat === you ? "you" : ""} ${canTarget ? "targetable" : ""} ${state?.phase === "reveal" ? "reveal" : ""}" data-seat="${fighter.seat}">
        <strong>${fighter.name}</strong> ${fighter.seat === you ? `(${t(lang, "you")})` : ""}
        <div class="nums"><span class="gold">${t(lang, "energy")} ${fighter.displayEnergy}</span> · <span class="silver">${t(lang, "armor")} ${fighter.armor}</span></div>
        <div class="tag">${fighter.statuses.map((item) => statusName(lang, item.id)).join(" ")}</div>
        <div class="muted">${fighter.loadout.map((name) => skillName(lang, name)).join(" · ")}</div>
        ${seatLog?.skill ? `<div>${skillName(lang, seatLog.skill)} ${seatLog.cancelled ? "×" : ""} ${seatLog.timeout ? t(lang, "timeout") : ""}</div>` : ""}
        ${seatLog ? `<div class="red">${t(lang, "damage")} ${seatLog.damageTaken}</div>` : ""}
      </div>`;
    }).join("")}</div>
    ${state.phase === "ended" ? "" : you != null && fighters[you]?.alive && state.phase === "pick" ? battleBar() : `<p class="muted">${fighters[you ?? -1]?.alive ? t(lang, "waiting") : t(lang, "spectate")}</p>`}
  </div>`;
}

function battleBar(): string {
  if (!state || you == null) return "";
  const names = Object.keys(state.legal);
  return `<div class="battle-bar"><div class="grid">${names.map((name) => {
    const skill = SKILLS.find((item) => item.name === name)!;
    return skillCard(skill, pendingSkill === name);
  }).join("")}</div>
  <p class="hint">${pendingSkill ? `${t(lang, "target")}: ${skillName(lang, pendingSkill)}` : ""}</p></div>`;
}

function bind(): void {
  document.querySelector("#lang")?.addEventListener("change", (event) => {
    lang = (event.target as HTMLSelectElement).value === "en" ? "en" : "zh";
    setLang(lang);
    render();
  });
  document.querySelector("#settingsBtn")?.addEventListener("click", async () => {
    screen = "settings";
    const data = await fetch("/api/config").then((res) => res.json()) as {
      config: { jev: { baseUrl: string; apiKey: string; model: string } };
    };
    configForm = {
      baseUrl: data.config.jev?.baseUrl || "https://api.typesafe.ai",
      apiKey: data.config.jev?.apiKey || "",
      model: data.config.jev?.model || "jev-latest",
    };
    render();
  });
  document.querySelector("#name")?.addEventListener("change", (event) => {
    playerName = (event.target as HTMLInputElement).value || "Player";
    localStorage.setItem(NAME_KEY, playerName);
  });
  document.querySelector("#create")?.addEventListener("click", () => {
    playerName = (document.querySelector("#name") as HTMLInputElement).value || "Player";
    localStorage.setItem(NAME_KEY, playerName);
    send({
      type: "create",
      name: playerName,
      teamCount: Number((document.querySelector("#teams") as HTMLInputElement).value),
      teamSize: Number((document.querySelector("#size") as HTMLInputElement).value),
      aiMode: (document.querySelector("#aiMode") as HTMLSelectElement).value,
      skills: selected,
    });
  });
  document.querySelector("#join")?.addEventListener("click", () => {
    playerName = (document.querySelector("#name") as HTMLInputElement).value || "Player";
    send({
      type: "join",
      name: playerName,
      roomId: (document.querySelector("#roomId") as HTMLInputElement).value,
      skills: selected,
    });
  });
  document.querySelector("#start")?.addEventListener("click", () => send({ type: "start" }));
  document.querySelector("#saveCfg")?.addEventListener("click", async () => {
    await fetch("/api/config", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        config: {
          jev: { baseUrl: val("baseUrl"), apiKey: val("apiKey"), model: val("model") },
        },
      }),
    });
  });
  document.querySelector("#backLobby")?.addEventListener("click", () => {
    screen = "lobby";
    render();
  });
  app.querySelectorAll<HTMLButtonElement>("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      filter = (button.dataset.filter as typeof filter) || "all";
      render();
    });
  });
  app.querySelectorAll<HTMLButtonElement>("[data-skill]").forEach((button) => {
    button.addEventListener("click", () => {
      const name = button.dataset.skill!;
      const editing = !state || state.phase === "lobby";
      if (editing && screen !== "settings") {
        selected = selected.includes(name) ? selected.filter((item) => item !== name) : selected.length < 6 ? [...selected, name] : selected;
        saveLoadout();
        render();
        return;
      }
      if (state?.phase !== "pick" || you == null) return;
      const options = state.legal[name] ?? [];
      if (options.length === 1 && options[0].length === 1 && options[0][0] === you) {
        send({ type: "pick", skill: name, targets: options[0] });
        pendingSkill = "";
        return;
      }
      pendingSkill = name;
      render();
    });
  });
  app.querySelectorAll<HTMLDivElement>("[data-seat]").forEach((node) => {
    node.addEventListener("click", () => {
      if (!pendingSkill || !state || you == null) return;
      const seat = Number(node.dataset.seat);
      const options = state.legal[pendingSkill] ?? [];
      const hit = options.find((item) => item.includes(seat));
      if (!hit) return;
      send({ type: "pick", skill: pendingSkill, targets: hit });
      pendingSkill = "";
    });
  });
  if (state?.phase === "pick") {
    const tick = () => {
      if (state?.phase !== "pick") return;
      const next = Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000));
      const timer = document.querySelector(".timer");
      if (timer) {
        timer.textContent = String(next);
        timer.classList.toggle("hot", next <= 2);
      }
      timerHandle = window.setTimeout(tick, 250);
    };
    timerHandle = window.setTimeout(tick, 250);
  }
}

function val(id: string): string {
  return (document.querySelector(`#${id}`) as HTMLInputElement).value;
}

if (selected.length === 0) selected = [...DEFAULT_LOADOUT];
connect();
render();
