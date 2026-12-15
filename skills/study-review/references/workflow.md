# 工作流细节：文件、数据格式与脚本

主流程在 `SKILL.md`。这里是字段、脚本和算法的完整说明。动手写文件前读一遍。

## 1. 目录与 id 约定

```text
review/<subject>/
  syllabus.json
  sources/                     # 原资料或提取出的文本，保留原文件名便于引用
  chunks/01/lecture.md         # 01、02… 按依赖顺序编号
  chunks/01/quiz.json
  chunks/01/quiz.html          # render-quiz.mjs 生成
  attempts/2026-12-15.jsonl    # 用户导出的作答记录，一天一个文件即可
  final/final-paper.json       # build-final.mjs 生成
  final/final-practice.html
```

- 主题 id：`T1`、`T2`…；chunk id：`01`、`02`…；题目 id：`q-<chunk>-<两位序号>`，改写的新题用 `qf-…`。
- id 是作答记录和掌握度统计的唯一关联键。改题目文字、选项、解析时保留 id；不要复用已删除题的 id。
- 路径字段（`quiz`、`lecture`、`sources[].path`）都相对于 `syllabus.json` 所在目录。

## 2. `syllabus.json`

示例：

```json
{
  "schemaVersion": 1,
  "title": "概率论 · 条件概率与贝叶斯公式",
  "chunkMinutes": 30,
  "sources": [
    { "id": "S1", "title": "条件概率与贝叶斯讲义", "path": "sources/lecture.md" }
  ],
  "topics": [
    {
      "id": "T1",
      "title": "条件概率",
      "importance": 3,
      "prerequisites": [],
      "sourceRefs": ["S1 §1"]
    }
  ],
  "chunks": [
    {
      "id": "01",
      "title": "条件概率、乘法公式与全概率公式",
      "topics": ["T1", "T2"],
      "estimatedMinutes": 30,
      "lecture": "chunks/01/lecture.md",
      "quiz": "chunks/01/quiz.json"
    }
  ]
}
```

- `importance` 1–3：考试权重或用户优先级。总练习选题会用到。
- `prerequisites` 必须引用已存在的主题 id；按依赖顺序生成 chunk。
- `sourceRefs` 至少一条。建议格式 `S1 §2.1` / `文件名 p.12`，能回查即可。
- 完整 JSON Schema 在 `assets/syllabus.schema.json`。

## 3. 精讲 `lecture.md` 模板

```markdown
# 01 · 条件概率、乘法公式与全概率公式

> 预计学习时间：30 分钟（精读约 20 分钟 + 自测约 8 分钟 + 回顾 2 分钟）
> 来源：S1 §1–§2
> 本块目标：O1 …；O2 …

## 开始前
一句话说明前置知识（如需要，给一句提示而不是让学生跳文件）。

## 核心讲解
用短段落、例子和对照讲清楚每个目标；关键定义单独成行。

## 例子
至少一个完整推导/演示，展示步骤而不只是结论。

## 易错点
2–4 条，写成“错误想法 → 为什么错 → 正确理解”。

## 自测
先做 chunk 的 quiz（3–5 题）。完成后自评 1–5 分，并写下仍不确定的点。

## 出处
S1 §1、§2
```

控制体量：以“学生实际会用多少分钟”估算。默认 30 分钟块 ≈ 20 分钟精读 + 8 分钟练习 + 2 分钟回顾，题量 4–6。若预计 > 35 分钟，按一个可检验目标再拆，而不是硬塞。

## 4. `quiz.json`

```json
{
  "schemaVersion": 1,
  "paperId": "01",
  "title": "随堂练习 01 · 条件概率与全概率公式",
  "subtitle": "共 5 题，约 8 分钟。提交后立即看到解析。",
  "mode": "quiz",
  "estimatedMinutes": 8,
  "topicTitles": { "T1": "条件概率", "T2": "乘法公式与全概率公式" },
  "questions": [
    {
      "id": "q-01-01",
      "topic": "T1",
      "type": "single",
      "difficulty": 2,
      "stem": "题干……",
      "options": ["选项 A", "选项 B", "选项 C", "选项 D"],
      "answer": 1,
      "explanation": "解析……",
      "misconceptions": { "0": "选 A 常见的错误原因是……" },
      "source": "S1 §1"
    }
  ]
}
```

题目字段：

| 字段 | 说明 |
|---|---|
| `type` | `single` 单选、`multiple` 多选、`truefalse` 判断、`short` 简答 |
| `difficulty` | 1–3 |
| `options` | 单选/多选必填，至少 2 个 |
| `answer` | 单选：选项下标；多选：下标数组；判断：布尔值；简答：参考答案字符串 |
| `rubric` | 简答题必填，自评要点数组（2–4 条） |
| `explanation` | 必填，说明为什么对、为什么错 |
| `misconceptions` | 可选，`{"选项下标": "误区说明"}`，多选题会按用户选中的错误项展示 |
| `source` | 必填，来源定位 |
| `reason` | 总练习文件里自动添加；随堂练习一般没有 |

- 完整 Schema：`assets/quiz.schema.json`。脚本只校验必需字段和答案范围，语义质量靠出题规则。
- 判断题在页面上显示为“正确/错误”，记录下标 `0/1`。
- 简答题由学生点“查看参考答案”后自评：完全答出 1 分、部分 0.5 分、没答出 0 分。解析和出处随后展示。
- 题目顺序建议由易到难，或按学习目标顺序。

## 5. 作答与自评记录 `attempts/*.jsonl`

每一行是一条 JSON，有两种类型。

题目作答：

```json
{"schemaVersion":1,"paperId":"01","questionId":"q-01-01","topic":"T1","type":"single","score":1,"confidence":"high","durationSec":38,"submittedAt":"2026-12-15T10:05:00.000Z","selected":[0]}
```

- 必填：`schemaVersion`、`questionId`、`score`（0–1）、`submittedAt`（ISO 时间）。其余字段可选。
- `confidence`：`low` / `medium` / `high`，页面上对应“没把握 / 还行 / 有把握”。目前仅记录，不参与选题权重。
- 简答题用 `answerText`，客观题用 `selected` 数组。

复习自评（随堂练习页面底部的 1–5 自评）：

```json
{"schemaVersion":1,"kind":"review-self-rating","paperId":"01","rating":4,"note":"全概率公式还要再练","submittedAt":"2026-12-13T20:16:00+08:00"}
```

- 必填：`schemaVersion`、`kind`（固定 `review-self-rating`）、`paperId`、`rating`（1–5 的整数）、`submittedAt`；`note` 可选。
- `paperId` 对应 chunk 的 `quiz.json` 里的 `paperId`；一条自评作用于该 chunk 所属的全部主题。
- 同一 `paperId` 有多条自评时，取 `submittedAt` 最新的一条。

通用规则：

- 页面每次提交、点选自评都会即时保存到浏览器 localStorage；点“导出作答记录”下载 `attempts-<paperId>.jsonl`，文件里可能只有作答、只有自评，或两者都有。
- 把这个文件放到 `attempts/YYYY-MM-DD.jsonl`。
- 脚本会校验每行；有坏行会直接报错并指出文件名和行号。**不要手工改写对错、分数或自评。**
- 字段 schema：`assets/attempts.schema.json`、`assets/rating.schema.json`。

## 6. 脚本

需要 Node 18+，只用标准库，无 npm 依赖。脚本位于本 skill 的 `scripts/`。

### 渲染练习页

```sh
node scripts/render-quiz.mjs <quiz.json | final-paper.json> [--out output.html]
```

- 不指定 `--out` 时，输出到输入文件旁的同名 `.html`。
- 生成的是**单个自包含 HTML**：无外部字体/脚本/网络请求；`prefers-color-scheme` 适配深色模式；适配窄屏；可打印。
- 作答进度保存在 `localStorage`（按 `paperId` 区分），刷新不丢；可清空重做。
- 随堂练习（`mode: "quiz"` 或未写 mode）页面底部有 1–5 复习自评；总练习（`mode: "final"`）不显示自评。
- 支持导出作答与自评 JSONL。
- 渲染前会做结构校验；失败时退出码非 0。

### 生成总练习

```sh
node scripts/build-final.mjs --syllabus review/<subject>/syllabus.json \
  [--attempts review/<subject>/attempts] [--minutes 30] [--count N] \
  [--seed 1] [--now 2026-12-15T09:00:00+08:00] [--out final-paper.json]
```

- 默认读取 `<syllabus 目录>/attempts`；目录不存在或没有 `.jsonl` 也能运行，只是没有历史记录可参考。
- 默认输出 `<syllabus 目录>/final/final-paper.json`。
- `--now` 用于固定“距上次几天”的计算，便于复现或测试。

## 7. 总练习算法（v1）

1. 对每道题取**最新一次**作答作为当前表现；没有作答的题按“新题”处理。
2. 主题的**练习掌握度** = 该主题下已练习题的最新得分均值；没有已练题则为未知。
3. 主题的**复习自评**：把作用于该主题的 chunk 自评（每条 1–5）取平均；再换算成 0–1 的“自评掌握度” = `(平均自评 − 1) / 4`。
4. 主题的**有效掌握度**按以下规则合成：
   - 练习掌握度与自评都有：`0.75 × 练习掌握度 + 0.25 × 自评掌握度`；
   - 只有练习：取练习掌握度；
   - 只有自评：取自评掌握度；
   - 两者都没有：未知。
5. 题目优先级 =
   `0.45 × (1 − 掌握度)` + `0.25 × (重要度 / 3)` + `0.30 × min(距上次天数 / 14, 1)`，
   再加“未练过 +0.15”“最近两天满分 −0.20”的调整，最后加一个由 `--seed` 决定的微小扰动（用于换题）。
6. 选题：先按重要度顺序，让每个主题拿到第 1 题，再拿第 2 题，直到达到目标题量；之后按优先级补齐。
7. 排序：按主题轮转（T1、T2、T3…再 T1…），避免同主题题目扎堆；每个主题内部按优先级从高到低。
8. 输出 `final-paper.json`，每道题多一个 `reason` 字段说明入选原因（主题掌握度、练习/自评明细、上次未满分、距上次多久等）。`topics` 摘要同时包含 `mastery`、`practiceMastery`、`selfRating`。渲染时 `reason` 不显示给学生。

**注意**：v1 的总练习从已有题库选原题，不自动改写题干。若需要新变式，先按薄弱主题改写题目（新 id 用 `qf-`），存成同格式的 JSON 后直接 `render-quiz.mjs` 渲染，或合并进总练习文件再渲染。改写时保留 topic 与来源，不要改旧题 id。

## 8. 校准时间预算

- 默认每块 30 分钟：精读约 20 分钟、练习 8–10 分钟、回顾 2 分钟。题量按每题 2–3 分钟估计。
- 先做 1–2 个 chunk 试验；如果用户实际用时超过 40 分钟或不到 15 分钟，调整拆分粒度/题量，再批量生成后续块。
- 精讲长度不是目标；可检验的学习目标、例子和即时自测才是。不要为了凑 30 分钟灌水。

## 9. 输出与交付检查

- 交付前运行渲染脚本，确认无 JSON 校验错误、HTML 已生成。
- 检查同一 `questionId` 在题库中唯一、每个 chunk 的所有目标都有题覆盖。
- 只要用了作答记录，检查 `build-final.mjs` 没有报错，且 `attempts/` 中的坏行已修复。
- 回复用户时给出：打开哪个 HTML、如何交回 JSONL、当前哪些主题薄弱、下一次建议练什么。

## 10. v1 的限制与后续方向

- 总练习只选已有题，不自动生成新变式；需要用 AI 改写后再渲染。
- 作答通过 JSONL 文件传递，不自动同步；在 DSH 的 Web 面板里可以直接做练习和记录，属于 v2 范围。
- 公式暂按纯文本/Unicode 排版；后续可在渲染器里内嵌 KaTeX（仍保持自包含）。
- 简答题采用自评，没有 AI 判分；解析与 rubric 帮助用户诚实自评。
- 复习自评是主观信号，没有做信心校准；当前固定按 25% 权重与练习掌握度合成。

## 11. 常见问题

- **没有 Node 怎么办**：请用户安装 Node 18+；在此之前不要假装已生成 HTML。可以先把 JSON 内容交付，说明渲染需要 Node。
- **用户直接给了导出的 JSONL**：存到 `attempts/` 后运行总练习脚本，不要手工统计替代。
- **总练习里出现旧题**：这是 v1 设计。要换题可调 `--seed`、调整 `--count`、或改写新变式。
- **主题没练过**：掌握度显示“未练/未自评”，优先级较高，因此总练习会先覆盖它。
