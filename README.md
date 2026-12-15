# Study Review · 用 AI 按“半小时”复习

把一堆学习资料变成可重复执行的复习闭环：

> 资料 → 知识地图 → 30 分钟精讲 → 随堂练习 → 作答记录 → 总练习

目标不是“让 AI 总结一下”，而是让每一步都有**文件产物**，下一次复习能接着上一次的数据继续。

![随堂练习预览](docs/preview-quiz.png)

## 为什么不是普通 AI 问答

- **按学习目标拆分**：先建知识地图，再按依赖关系切成 30 分钟块，而不是按页数切。
- **练完即反馈**：每题有解析、来源、错误选项的误区说明。
- **学情可积累**：作答记录是 JSONL，包含对错、置信度、用时；每块还有 1–5 的复习自评。总练习按“练习掌握度 + 自评”合成后的有效掌握度、重要度和间隔复习加权选题。
- **内容、数据、呈现分离**：题目是 JSON（唯一数据源），HTML 是生成的展示层；可离线做、打印、分享。
- **不绑定平台**：核心是一个 skill 加两个 Node 脚本；在 DSH 里是 skill，在别的 agent 里也可作为指令和脚本使用。
- **本地优先**：无账号、无服务器、无网络请求；作答与自评存在浏览器 localStorage，手动导出 JSONL。

## 工作流

1. **知识地图** `syllabus.json`：主题、前置依赖、重要度 1–3、来源引用；检查所有资料章节都有归属。
2. **30 分钟精讲** `chunks/NNN/lecture.md`：学习目标、讲解、例子、易错点、自测指引、出处；超过预算就继续拆。
3. **随堂练习** `chunks/NNN/quiz.json`：每块 4–6 题，单选/多选/判断/简答混合，带解析、来源和误区说明。
4. **渲染**：`render-quiz.mjs` 生成自包含 `quiz.html`，浏览器打开就能做题。
5. **记录**：页面保存进度；做完后在本块精讲下做 1–5 自评，导出 `attempts-<paperId>.jsonl`，放回 `attempts/` 目录。
6. **总练习**：`build-final.mjs` 按“最新得分、精讲自评、重要度、距上次天数”加权选题，生成 `final-practice.html`。
7. **循环**：总练习的记录继续追加，薄弱主题优先，间隔重复。

## 现在就能试

用浏览器打开本地文件（无需服务器）：

- [`examples/demo/rendered/01-quiz.html`](examples/demo/rendered/01-quiz.html) — 5 题随堂练习
- [`examples/demo/rendered/02-quiz.html`](examples/demo/rendered/02-quiz.html) — 5 题随堂练习
- [`examples/demo/final/final-practice.html`](examples/demo/final/final-practice.html) — 7 题总练习

Demo 科目是“概率论 · 条件概率与贝叶斯公式（示例）”，包含 2 个 30 分钟块、10 道题、9 条示例作答记录和 2 条复习自评。示例学情（[`examples/demo/attempts/2026-12-14.jsonl`](examples/demo/attempts/2026-12-14.jsonl)）决定了总练习选哪些题：

| 主题 | 已练 | 练习掌握度 | 自评 | 有效掌握度 | 总练习处理 |
|---|---|---|---|---|---|
| T1 条件概率 | 3/3 | 50% | 4/5 | 56% | 选入薄弱题 |
| T2 乘法公式与全概率公式 | 2/2 | 50% | 4/5 | 56% | 选入薄弱题 |
| T3 贝叶斯公式与序贯更新 | 3/3 | 33% | 3/5 | 38% | 优先选入 |
| T4 基率忽视与条件概率误区 | 1/2 | 100% | 3/5 | 88% | 选入未练过的新题 |

有效掌握度 = `0.75 × 练习掌握度 + 0.25 × (自评 − 1) / 4`；没有作答或没有自评时按现有信号计算，见算法文档。

每道入选题的原因记录在 [`examples/demo/final/final-paper.json`](examples/demo/final/final-paper.json) 的 `reason` 字段。

重新生成示例（需要 Node 18+）：

```sh
node skills/study-review/scripts/render-quiz.mjs examples/demo/chunks/01/quiz.json --out examples/demo/rendered/01-quiz.html
node skills/study-review/scripts/render-quiz.mjs examples/demo/chunks/02/quiz.json --out examples/demo/rendered/02-quiz.html
node skills/study-review/scripts/build-final.mjs --syllabus examples/demo/syllabus.json --attempts examples/demo/attempts --minutes 30 --count 7 --now 2026-12-15T09:00:00+08:00 --out examples/demo/final/final-paper.json
node skills/study-review/scripts/render-quiz.mjs examples/demo/final/final-paper.json --out examples/demo/final/final-practice.html
```

或用 `npm run demo:quiz:01`、`npm run demo:quiz:02`、`npm run demo:final`、`npm run demo:render`。

## 用在自己的资料上

### 在 DeepSeek Harness 中安装为 skill

```sh
# 用户级：所有项目都能用
mkdir -p ~/.dsh/skills
cp -R skills/study-review ~/.dsh/skills/
```

也可以放项目级 `<学习项目>/.dsh/skills/`；如果项目是 git 仓库，要放在仓库根目录（DSH 以最近的 `.git` 祖先为项目根）。然后在**新会话**里说：

> 用 study-review 技能帮我复习这些资料：……

`skills/study-review` 是自包含目录：`SKILL.md`、`references/`、`scripts/`、`assets/`。

### 在其他 agent 中使用

把 `skills/study-review/SKILL.md` 作为技能/指令加载，并保证 `references/` 与 `scripts/` 可访问；或者直接把 `references/workflow.md` 的要求交给 agent，按同样的文件结构产出。

## 仓库结构

```text
study-review/
├── README.md
├── LICENSE                        # MIT
├── package.json
├── .gitignore                     # 默认忽略 review/（本地学习数据）
├── docs/preview-quiz.png
├── skills/study-review/
│   ├── SKILL.md                   # 工作流主指令
│   ├── references/
│   │   ├── workflow.md            # 字段、脚本、总练习算法
│   │   └── question-design.md     # 出题规则
│   ├── assets/*.schema.json       # 数据结构
│   └── scripts/
│       ├── render-quiz.mjs        # JSON → 自包含 HTML
│       └── build-final.mjs        # 作答记录 + 题库 → 总练习
└── examples/demo/                 # 完整示例（讲义、题库、作答、渲染结果）
```

`review/` 是你自己的学习数据目录，默认被 `.gitignore` 排除；`examples/demo/` 是可以公开分享的示例。

## 关键设计

- **题目 id 稳定**：`q-01-01` 这类 id 是作答记录和统计的关联键，改题保留 id。
- **来源可回查**：讲义和题目的 `source` 指向原资料定位；知识地图每个主题都有 `sourceRefs`。
- **答案不进题面**：答案在渲染时隐藏，提交后才展示；简答题先自评再对照参考答案。
- **以最新一次作答为准**：同一题多次作答时，总练习用最新一次计算掌握度。
- **复习效果也参与**：每块精讲后有 1–5 自评；自评只占有效掌握度的 25%，避免只凭感觉判断。
- **总练习保留原因**：`reason` 记录每题为什么入选，便于检查是否真的“按学情”选题。

更细的字段和算法见 [`skills/study-review/references/workflow.md`](skills/study-review/references/workflow.md)。

## v1 的限制

- 总练习从已有题库选原题，不自动生成新变式；需要新题时按薄弱主题用 AI 改写后渲染。
- 简答题靠自评，没有自动判分。
- 公式用纯文本/Unicode；后续可内嵌 KaTeX，仍保持自包含。
- 作答与自评需要手动导出并放回 `attempts/`；没有跨设备同步。
- 复习自评是主观信号，不校正过度自信；后续可结合置信度做校准。
- 目前是文件工作流，不是 Web GUI 内的原生练习面板。

## Roadmap

- [ ] DSH 原生练习面板（在 Web GUI 里做题、查看掌握度，不再手动导出 JSONL）
- [ ] 内嵌 KaTeX 的公式渲染
- [ ] 错题本与“重新生成变式”流程
- [ ] 多科目/多考试管理
- [ ] 英文界面与 locale

## 开源

MIT。欢迎 issue / PR：数据格式、总练习算法、题型、渲染体验都可以讨论。若你用它做了自己的复习项目，欢迎分享使用经验；涉及课程原始资料时，请先确认版权与课程规定。

## 发布到 GitHub 前

- 这个仓库默认把 `review/` 加入 `.gitignore`。`review/` 里通常有课程/老师提供的 PDF、课件、讲义，你基于这些资料生成的精讲、题目和答案，以及 `attempts/` 里的个人作答与自评记录。
- 这些内容可能受版权、课程规定或隐私保护，**不要随工作流一起公开**。MIT 许可只覆盖本仓库的代码和文档，不覆盖第三方课程资料。
- 公开仓库建议只提交：`README.md`、`LICENSE`、`package.json`、`docs/`、`examples/demo/`、`skills/`。
- 分享某门课的复习资料前，先确认课程/老师是否允许传播；同时去掉个人姓名、学号、账号、未公开的考试信息等。
- 上传前用 `git status` 检查：不应出现 `review/` 下的 PDF、课件、`attempts/`、`final/` 等本地文件。
