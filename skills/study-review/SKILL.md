---
name: study-review
description: 把学习资料变成可执行的复习闭环：知识地图 → 30 分钟精讲 → 可交互练习 → 作答记录 → 自适应总练习。当用户想系统复习、把资料拆成半小时精讲、生成练习题/总练习时使用。触发词："复习工作流"、"帮我整理复习资料"、"拆成半小时"、"出练习题"、"总练习"、"study review"。
---

# Study Review 工作流

把用户的学习资料变成一条闭环：**知识地图 → 30 分钟精讲 → 随堂练习 → 作答记录 → 总练习 → 再练习**。适用于任何科目，内容语言跟随用户，默认中文。

## 开始前

1. 找到并**完整读完**用户提供的所有资料（PDF、笔记、图片、网页或目录）。不要只看文件名、摘要或抽样；资料确实读不完时，明确告诉用户读了哪些、没读哪些。
2. 默认数据目录 `review/<subject>/`（结构见下）；用户已指定目录或已有 `syllabus.json` 时，复用并延续原有 id。
3. 需要时问清两件事：单块时长（默认 30 分钟）、考试/截止日期。用户没给就按默认继续，不要卡住。
4. 动手写文件前，先读本 skill 的 `references/workflow.md`（字段、脚本和算法）与 `references/question-design.md`（出题规则）。脚本和 schema 都在本 skill 目录下：`scripts/`、`assets/`。

标准目录：

```text
review/<subject>/
  syllabus.json
  sources/                 # 可选：原资料副本或提取文本
  chunks/01/lecture.md
  chunks/01/quiz.json
  chunks/01/quiz.html      # 由脚本生成
  attempts/YYYY-MM-DD.jsonl
  final/final-paper.json
  final/final-practice.html
```

## 流程（逐阶段落盘）

1. **知识地图**：通读资料后写 `syllabus.json`。列主题、前置依赖、重要度 1–3、来源引用（如 `S1 §2` 这种可回查的定位）；检查每个来源章节都有归属。按依赖关系把主题编成 chunk，**不是按页数切**。内容多时先把地图给用户确认。
2. **30 分钟精讲**：每个 chunk 写 `chunks/NNN/lecture.md`，包含：学习目标（可检验）、前置提醒、核心讲解、例子、易错点、3–5 道自测指引、出处。预计超过 35 分钟就拆；每块要自包含，不要求学生先读别的文件。
3. **随堂练习**：每个 chunk 写 `chunks/NNN/quiz.json`，按 `references/question-design.md` 出题；覆盖本块所有学习目标，题型混合、难度 1–3、每块 4–6 题。每题必须有稳定 id（`q-<chunk>-<序号>`）、解析、来源、错误选项的误区说明。答案与题面分离，不泄题。
4. **渲染**：在项目目录运行（Node 18+，把 `<SKILL_DIR>` 换成本 skill 安装目录）：

   ```sh
   node <SKILL_DIR>/scripts/render-quiz.mjs review/<subject>/chunks/01/quiz.json
   ```

   同目录会生成 `quiz.html`。把路径给用户，让他用浏览器打开、作答、在页面底部做 1–5 的复习效果自评，再点“导出作答记录”。也可以用 `--out` 指定输出位置。渲染脚本会校验 JSON，报错就改到通过。
5. **收集记录**：用户给回 `attempts-*.jsonl` 后，存到 `review/<subject>/attempts/YYYY-MM-DD.jsonl`；每行可能是题目作答（`questionId`）或复习自评（`kind: "review-self-rating"`），都原样保留；检查题目 id 在题库中存在。**不要伪造、改写或猜测作答与自评。**
6. **总练习**：运行

   ```sh
   node <SKILL_DIR>/scripts/build-final.mjs --syllabus review/<subject>/syllabus.json --attempts review/<subject>/attempts --minutes 30
   node <SKILL_DIR>/scripts/render-quiz.mjs review/<subject>/final/final-paper.json --out review/<subject>/final/final-practice.html
   ```

   脚本会综合练习得分与精讲自评（0.75×练习 + 0.25×自评换算值）、重要度和距上次复习时长加权选题，优先薄弱主题并尽量让每个主题都覆盖到；把总练习、掌握度摘要和下一步建议一起给用户。`--count N` 可固定题量，`--seed` 可换选题。
7. **循环**：总练习导出的记录同样追加进 `attempts/`。考试前按“薄弱主题 → 新题 → 混合卷”安排间隔复习，并每隔几天重新跑总练习。需要“新变式”时，按薄弱主题改写题干/情境（保留 topic 与来源），不要原样重复。

## 硬规则

- **来源优先**：知识点和题目都要标注可回查来源。禁止编造页码、引文或数据；资料里没有的内容标为“补充”并说明来自外部知识。
- **回答要诚实**：不替用户作答或编造自评；统计只基于真实提交。
- **id 稳定**：主题 `T1…`、chunk `01…`、题目 `q-01-01` 一旦建立就不改；改内容保留 id，删题要记录下来。
- **时间校准**：30 分钟是学习体感，不是字数。根据用户实际耗时调整 `chunkMinutes`。每块必须有明确、可检验的学习目标。
- **先校验再交付**：`render-quiz.mjs` 成功、`build-final.mjs` 成功、用户能打开 HTML，才算完成。
- **不越界**：只写用户许可的项目目录；不改用户的原资料。

## 交付

- 每个阶段说明产出的文件路径与下一步；先给知识地图/chunk 总览，再给内容。
- 最终回复包含：如何打开 HTML、如何把导出的 JSONL 交回、当前掌握度摘要（若有作答或自评记录）。
- 本工作流不依赖特定平台；在 DSH 中安装为 skill 后，直接说“用 study-review 技能帮我复习……”即可触发。
