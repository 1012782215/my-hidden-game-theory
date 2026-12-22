# 我的暗选博弈

[English](README.md)

浏览器里玩的限时同时出招对战。规则由服务端结算。可以打写死人机、可选 Jev，或局域网朋友。最多 10 人。

## 运行

```bash
npm install
npm run dev
```

打开 `http://127.0.0.1:5188`。局域网用大厅上显示的地址。

## 一局怎么打

进房前在大厅预制 6 个技能。房间等待时还能改，别人看不见。开局后携带技能才公开。每回合暗中出招 5 秒。伤害先加总，再一次性扣临时护甲和护甲，然后一起亮结果。

固定技能是蓄能、防御、普通攻击、护盾。引擎内部仍用中文技能名。

## 不接 Jev 也能玩

写死人机按权重混合出招，不会因为自己没护甲就一直防御。做法和格斗游戏电脑、猜拳机器人一样：给每个合法技能打分，再按权重抽一个，并且惩罚连续防御。

Jev 密钥留空即可，默认就是这套人机。

## 可选 Jev

复制 `config.example.json` 为 `config.json`，或在大厅的 Jev 设置里填。

Jev 是 TypeSafe 的 System One 决策模型，接口是 `POST /v1/systemone`。它不写文字，本回合只在合法技能里选一个。目标由服务端按合法目标补上。没配 Jev，或调用失败，就退回写死混合策略。Jev 回了非法技能，按超时处理。

TypeSafe 官方密钥用 `https://api.typesafe.ai`。jevmodel.net 的密钥用 `https://jevmodel.net`。两边的密钥不能混用。默认模型是 `jev-latest`。

## 测试

```bash
npm test
npm run typecheck
```
