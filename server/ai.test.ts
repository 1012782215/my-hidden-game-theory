import assert from "node:assert/strict";
import { test } from "node:test";
import { scriptPick } from "./ai.ts";
import { createFighter, createMatch, resolveRound } from "./engine.ts";
import { addStatus } from "./status.ts";

test("armor 0 vs armed enemy does not only turtle", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 8; i += 1) {
    const a = createFighter({ seat: 0, name: "A", loadout: ["吸收", "高级防御"] });
    const b = createFighter({ seat: 1, name: "B" });
    a.armor = 0;
    b.energy = 2;
    const state = createMatch([a, b], false);
    seen.add(scriptPick(state, 0, () => i / 8).skill);
  }
  assert.ok(seen.size >= 2);
  assert.equal([...seen].every((name) => name === "防御" || name === "高级防御"), false);
});

test("bound only uses escape or defend-like", () => {
  const a = createFighter({ seat: 0, name: "A", loadout: ["吸收"] });
  const b = createFighter({ seat: 1, name: "B" });
  addStatus(a, { id: "束缚" });
  const state = createMatch([a, b], false);
  const pick = scriptPick(state, 0, () => 0);
  assert.ok(["脱困", "防御", "高级防御", "蓄能", "备用蓄能", "高级蓄能"].includes(pick.skill));
});

test("team script does not hit ally", () => {
  const a = createFighter({ seat: 0, name: "A", team: 0, loadout: ["吸收"] });
  const b = createFighter({ seat: 1, name: "B", team: 0 });
  const c = createFighter({ seat: 2, name: "C", team: 1 });
  const d = createFighter({ seat: 3, name: "D", team: 1 });
  const state = createMatch([a, b, c, d], true);
  const pick = scriptPick(state, 0, () => 0);
  assert.equal(pick.targets.includes(1), false);
});

test("llm illegal bound attack goes timeout not script defend rewrite", () => {
  const a = createFighter({ seat: 0, name: "A" });
  const b = createFighter({ seat: 1, name: "B" });
  addStatus(a, { id: "束缚" });
  const state = createMatch([a, b], false);
  const log = resolveRound(state, [
    { skill: "普通攻击", targets: [1], source: "llm-illegal" },
    { skill: "防御", targets: [1], source: "player" },
  ]);
  assert.equal(log.seats[0].timeout, true);
  assert.notEqual(log.seats[0].skill, "普通攻击");
});
