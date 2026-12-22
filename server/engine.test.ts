import assert from "node:assert/strict";
import { test } from "node:test";
import { createFighter, createMatch, resolveRound, timeoutPick } from "./engine.ts";
import { addStatus, hasStatus } from "./status.ts";

function duel(aLoad: string[] = [], bLoad: string[] = []) {
  const a = createFighter({ seat: 0, name: "A", loadout: aLoad, team: 0 });
  const b = createFighter({ seat: 1, name: "B", loadout: bLoad, team: 1 });
  return createMatch([a, b], false);
}

test("start energy 1 can use normal attack", () => {
  const state = duel();
  assert.equal(state.fighters[0].energy, 1);
  const log = resolveRound(state, [
    { skill: "普通攻击", targets: [1], source: "player" },
    { skill: "蓄能", targets: [1], source: "player" },
  ]);
  assert.equal(log.seats[1].died, true);
});

test("accumulate 2+2 vs temp 3 armor 2 leaves armor 1", () => {
  const a = createFighter({ seat: 0, name: "A", loadout: ["吸收"] });
  const b = createFighter({ seat: 1, name: "B", loadout: ["连射"] });
  const c = createFighter({ seat: 2, name: "C", loadout: ["连射"] });
  const d = createFighter({ seat: 3, name: "D" });
  a.armor = 2;
  a.energy = 3;
  b.energy = 4;
  c.energy = 4;
  const state = createMatch([a, b, c, d], false);
  const log = resolveRound(state, [
    { skill: "吸收", targets: [3], source: "player" },
    { skill: "连射", targets: [0], source: "player" },
    { skill: "连射", targets: [0], source: "player" },
    { skill: "防御", targets: [3], source: "player" },
  ]);
  assert.equal(log.seats[0].died, false);
  assert.equal(state.fighters[0].armor, 1);
});

test("absorb cancels cheap attack", () => {
  const state = duel(["吸收"], []);
  const log = resolveRound(state, [
    { skill: "吸收", targets: [1], source: "player" },
    { skill: "普通攻击", targets: [0], source: "player" },
  ]);
  assert.equal(log.seats[1].cancelled, true);
  assert.equal(log.seats[0].died, false);
});

test("team cannot be targeted by engine legality via resolve friendly fire pick treated illegal", () => {
  const a = createFighter({ seat: 0, name: "A", team: 0 });
  const b = createFighter({ seat: 1, name: "B", team: 0 });
  const c = createFighter({ seat: 2, name: "C", team: 1 });
  const d = createFighter({ seat: 3, name: "D", team: 1 });
  const state = createMatch([a, b, c, d], true);
  const log = resolveRound(state, [
    { skill: "普通攻击", targets: [1], source: "player" },
    { skill: "防御", targets: [1], source: "player" },
    { skill: "防御", targets: [2], source: "player" },
    { skill: "防御", targets: [3], source: "player" },
  ]);
  assert.equal(log.seats[0].skill, "防御");
  assert.equal(state.fighters[1].alive, true);
});

test("double KO is draw", () => {
  const state = duel();
  const log = resolveRound(state, [
    { skill: "普通攻击", targets: [1], source: "player" },
    { skill: "蓄能", targets: [1], source: "player" },
  ]);
  assert.equal(log.seats[1].died, true);
  const both = duel();
  addStatus(both.fighters[0], { id: "主炮就绪" });
  addStatus(both.fighters[1], { id: "主炮就绪" });
  const log2 = resolveRound(both, [
    { skill: "主炮齐射", targets: [1], source: "player" },
    { skill: "主炮齐射", targets: [0], source: "player" },
  ]);
  assert.equal(log2.draw, true);
});

test("timeout chain prefers charge", () => {
  const state = duel();
  const pick = timeoutPick(state, 0, () => 0);
  assert.equal(pick.skill, "蓄能");
});

test("timeout uses defend if charge sealed", () => {
  const state = duel();
  state.fighters[0].sealed.push("蓄能");
  const pick = timeoutPick(state, 0, () => 0);
  assert.equal(pick.skill, "防御");
});

test("cannon does not trigger zero-cost absorb reflect, but can be cancelled", () => {
  const state = duel(["吸收"], ["武装协议"]);
  addStatus(state.fighters[1], { id: "主炮就绪" });
  state.fighters[0].energy = 1;
  const log = resolveRound(state, [
    { skill: "吸收", targets: [1], source: "player" },
    { skill: "主炮齐射", targets: [0], source: "player" },
  ]);
  assert.equal(log.seats[1].cancelled, true);
  assert.equal(state.fighters[0].alive, true);
});

test("bound and dual weapons coexist", () => {
  const state = duel();
  addStatus(state.fighters[0], { id: "束缚" });
  addStatus(state.fighters[0], { id: "主炮就绪" });
  addStatus(state.fighters[0], { id: "咒弓就绪" });
  assert.equal(hasStatus(state.fighters[0], "束缚"), true);
  assert.equal(hasStatus(state.fighters[0], "主炮就绪"), true);
  assert.equal(hasStatus(state.fighters[0], "咒弓就绪"), true);
});

test("purify only clears negatives", () => {
  const state = duel(["净化术"], []);
  addStatus(state.fighters[0], { id: "咒印" });
  addStatus(state.fighters[0], { id: "主炮就绪" });
  state.fighters[0].energy = 1;
  resolveRound(state, [
    { skill: "净化术", targets: [0], source: "player" },
    { skill: "防御", targets: [1], source: "player" },
  ]);
  assert.equal(hasStatus(state.fighters[0], "咒印"), false);
  assert.equal(hasStatus(state.fighters[0], "主炮就绪"), true);
});

test("armor cap 3", () => {
  const state = duel();
  state.fighters[0].armor = 3;
  resolveRound(state, [
    { skill: "防御", targets: [0], source: "player" },
    { skill: "防御", targets: [1], source: "player" },
  ]);
  state.fighters[0].armor = 3;
  resolveRound(state, [
    { skill: "护盾", targets: [0], source: "player" },
    { skill: "防御", targets: [1], source: "player" },
  ]);
  assert.equal(state.fighters[0].armor, 3);
});

test("defend blocks absorb zero-cost reflect", () => {
  const state = duel(["吸收"], []);
  const log = resolveRound(state, [
    { skill: "吸收", targets: [1], source: "player" },
    { skill: "防御", targets: [1], source: "player" },
  ]);
  assert.equal(log.seats[1].died, false);
});

test("two absorbs do not double steal", () => {
  const a = createFighter({ seat: 0, name: "A", loadout: ["吸收"] });
  const b = createFighter({ seat: 1, name: "B", loadout: ["吸收"] });
  const c = createFighter({ seat: 2, name: "C" });
  const state = createMatch([a, b, c], false);
  resolveRound(state, [
    { skill: "吸收", targets: [2], source: "player" },
    { skill: "吸收", targets: [2], source: "player" },
    { skill: "普通攻击", targets: [0], source: "player" },
  ]);
  assert.equal(state.fighters[0].energy, 1);
  assert.equal(state.fighters[1].energy, 0);
});

test("curse eats this round defend", () => {
  const state = duel();
  addStatus(state.fighters[1], { id: "咒印" });
  const log = resolveRound(state, [
    { skill: "防御", targets: [0], source: "player" },
    { skill: "防御", targets: [1], source: "player" },
  ]);
  assert.equal(log.seats[1].died, false);
});

test("interrupt prevents cannon load", () => {
  const state = duel(["打断射击"], ["武装协议"]);
  state.fighters[0].energy = 2;
  state.fighters[1].energy = 5;
  resolveRound(state, [
    { skill: "打断射击", targets: [1], source: "player" },
    { skill: "武装协议", targets: [1], source: "player" },
  ]);
  assert.equal(hasStatus(state.fighters[1], "主炮就绪"), false);
});

test("human illegal becomes defend", () => {
  const state = duel();
  const log = resolveRound(state, [
    { skill: "轨道打击", targets: [1], source: "player" },
    { skill: "防御", targets: [1], source: "player" },
  ]);
  assert.equal(log.seats[0].skill, "防御");
});

test("llm illegal uses timeout", () => {
  const state = duel();
  addStatus(state.fighters[0], { id: "束缚" });
  const log = resolveRound(state, [
    { skill: "普通攻击", targets: [1], source: "llm-illegal" },
    { skill: "防御", targets: [1], source: "player" },
  ]);
  assert.equal(log.seats[0].timeout, true);
  assert.notEqual(log.seats[0].skill, "普通攻击");
});
