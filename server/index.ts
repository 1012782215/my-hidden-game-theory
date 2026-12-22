import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import { readConfig, writeConfig } from "./config.ts";
import {
  allHumansReady,
  beginPick,
  createRoom,
  fillAiPicks,
  finishLoadout,
  getRoom,
  joinRoom,
  listRooms,
  resolveIfReady,
  snapshot,
  startMatch,
  submitLoadout,
  submitPick,
  type Room,
} from "./room.ts";

const PORT = 5188;

type Client = { id: string; ws: WebSocket; roomId: string | null; name: string };

const clients = new Map<string, Client>();

function lanAddress(): string {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list ?? []) {
      if (item.family === "IPv4" && !item.internal) return item.address;
    }
  }
  return "127.0.0.1";
}

function send(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(payload));
}

function broadcast(room: Room): void {
  for (const client of clients.values()) {
    if (client.roomId !== room.id) continue;
    const seat = room.clients.find((item) => item.id === client.id)?.seat ?? null;
    send(client.ws, { type: "state", state: snapshot(room, seat), you: seat, lan: lanAddress(), port: PORT });
  }
}

async function tickRoom(room: Room): Promise<void> {
  if (room.phase === "loadout" && (Date.now() >= room.deadline || allHumansReady(room, "loadout"))) {
    finishLoadout(room);
    await fillAiPicks(room);
    broadcast(room);
    return;
  }
  if (room.phase === "pick") {
    if (Date.now() >= room.deadline || allHumansReady(room, "pick")) {
      await fillAiPicks(room);
      resolveIfReady(room, true);
      broadcast(room);
      if ((room.phase as string) === "reveal") {
        setTimeout(() => {
          if (room.phase === "reveal") {
            beginPick(room);
            void fillAiPicks(room).then(() => broadcast(room));
          }
        }, 2000);
      }
    }
  }
}

async function main(): Promise<void> {
  const vite = await createViteServer({
    server: { middlewareMode: true, host: "0.0.0.0" },
    appType: "spa",
  });
  const server = http.createServer((req, res) => {
    if (req.url === "/api/lan") {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ lan: lanAddress(), port: PORT, rooms: listRooms() }));
      return;
    }
    if (req.url === "/api/config" && req.method === "GET") {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ config: readConfig() }));
      return;
    }
    if (req.url === "/api/config" && req.method === "POST") {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        const parsed = JSON.parse(body) as { config?: ReturnType<typeof readConfig> };
        if (parsed.config) writeConfig(parsed.config);
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ ok: true }));
      });
      return;
    }
    vite.middlewares(req, res);
  });

  const wss = new WebSocketServer({ server });
  wss.on("connection", (ws) => {
    const id = Math.random().toString(36).slice(2);
    const client: Client = { id, ws, roomId: null, name: "Player" };
    clients.set(id, client);
    send(ws, { type: "hello", id, lan: lanAddress(), port: PORT });
    ws.on("message", (raw) => {
      void onMessage(client, String(raw));
    });
    ws.on("close", () => {
      const room = client.roomId ? getRoom(client.roomId) : undefined;
      if (room?.match) {
        const seat = room.clients.find((item) => item.id === client.id)?.seat;
        if (seat != null && room.match.fighters[seat]) room.match.fighters[seat].connected = false;
      }
      clients.delete(id);
    });
  });

  setInterval(() => {
    for (const room of listRooms()) {
      const live = getRoom(room.id);
      if (live) void tickRoom(live);
    }
  }, 250);

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`我的暗选博弈 http://127.0.0.1:${PORT}  LAN http://${lanAddress()}:${PORT}`);
  });
}

async function onMessage(client: Client, raw: string): Promise<void> {
  const msg = JSON.parse(raw) as Record<string, unknown>;
  if (msg.type === "create") {
    client.name = String(msg.name || "Player");
    const room = createRoom(client.id, client.name, Number(msg.teamCount || 1), Number(msg.teamSize || 2), msg.aiMode === "jev" || msg.aiMode === "llm" ? "jev" : "script");
    client.roomId = room.id;
    submitLoadout(room, 0, (msg.skills as string[]) ?? []);
    broadcast(room);
    return;
  }
  if (msg.type === "join") {
    const room = getRoom(String(msg.roomId || "").toUpperCase());
    if (!room) {
      send(client.ws, { type: "error", code: "no-room" });
      return;
    }
    client.name = String(msg.name || "Player");
    const err = joinRoom(room, client.id, client.name);
    if (err) {
      send(client.ws, { type: "error", code: err });
      return;
    }
    client.roomId = room.id;
    const seat = room.clients.find((item) => item.id === client.id)?.seat;
    if (seat != null) submitLoadout(room, seat, (msg.skills as string[]) ?? []);
    broadcast(room);
    return;
  }
  const room = client.roomId ? getRoom(client.roomId) : undefined;
  if (!room) return;
  const seat = room.clients.find((item) => item.id === client.id)?.seat;
  if (msg.type === "start" && client.id === room.hostId) {
    startMatch(room);
    void fillAiPicks(room).then(() => broadcast(room));
    return;
  }
  if (msg.type === "loadout" && seat != null) {
    submitLoadout(room, seat, (msg.skills as string[]) ?? []);
    broadcast(room);
    return;
  }
  if (msg.type === "pick" && seat != null) {
    submitPick(room, seat, { skill: String(msg.skill), targets: (msg.targets as number[]) ?? [seat], source: "player" });
    broadcast(room);
    return;
  }
}

if (!fs.existsSync(path.join(process.cwd(), "config.json")) && fs.existsSync(path.join(process.cwd(), "config.example.json"))) {
  fs.copyFileSync(path.join(process.cwd(), "config.example.json"), path.join(process.cwd(), "config.json"));
}

void main();
