# My Hidden Game Theory

[中文说明](README_zh.md)

A timed, simultaneous-action duel in the browser. The server resolves every round. Play against a scripted opponent, optional Jev, or friends on the LAN. Up to 10 players.

## Run

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5188`. On a LAN, open the address shown in the lobby.

## How a match works

Pick 6 skills in the lobby before you enter a room. You can still change them while the room is waiting. Other players cannot see that list until the match starts. Each round is a hidden 5-second pick. Damage is totaled, then temp armor and armor are removed once. Results appear together.

The four fixed skills are Charge, Guard, Strike, and Shield. The engine keeps the original Chinese skill ids.

## AI without Jev

Scripted opponents mix their moves. They do not lock onto Guard just because they have no armor. The mix follows the same idea as fighting-game CPUs and rock-paper-scissors bots: score the legal skills, then sample by weight, and punish repeating the same defensive skill.

Leave the Jev key empty. The scripted AI is the default.

## Optional Jev

Copy `config.example.json` to `config.json`, or use Jev settings in the lobby.

Jev is a TypeSafe System One decision model, `POST /v1/systemone`. It does not write text. It only chooses one legal skill for the round. The server then picks a legal target. If Jev is not configured, or the call fails, the scripted mix is used. If Jev answers with an illegal skill, that pick is treated as a timeout.

Official TypeSafe keys use `https://api.typesafe.ai`. Keys from jevmodel.net use `https://jevmodel.net`. The two keys are not interchangeable. Default model is `jev-latest`.

## Test

```bash
npm test
npm run typecheck
```
