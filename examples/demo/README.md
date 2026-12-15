# Demo：概率论 · 条件概率与贝叶斯公式（示例）

这是一份完整走完流程的示例数据：

- `sources/lecture.md`：示例“原始资料”，`syllabus.json` 的 `sourceRefs` 指向它。
- `syllabus.json`：4 个主题、2 个 30 分钟 chunk。
- `chunks/01/`、`chunks/02/`：精讲 + 5 题随堂练习。
- `attempts/2026-12-14.jsonl`：9 条示例作答记录 + 2 条复习自评（故意留下几个薄弱点）。
- `rendered/`：渲染好的随堂练习 HTML。
- `final/final-paper.json`：按示例学情生成的总练习（7/10 题），`reason` 字段记录选题原因。
- `final/final-practice.html`：总练习的可交互页面。

## 示例学情如何影响总练习

主题掌握度（到 `2026-12-15T09:00:00+08:00` 为止，有效掌握度 = `0.75 × 练习 + 0.25 × (自评 − 1) / 4`）：

| 主题 | 练习掌握度 | 自评 | 有效掌握度 | 已练题数 |
|---|---|---|---|---|
| T1 条件概率 | 50% | 4/5 | 56% | 3/3 |
| T2 乘法公式与全概率公式 | 50% | 4/5 | 56% | 2/2 |
| T3 贝叶斯公式与序贯更新 | 33% | 3/5 | 38% | 3/3 |
| T4 基率忽视与条件概率误区 | 100% | 3/5 | 88% | 1/2 |

总练习先让每个主题进入 1 题，再进入第 2 题，随后补足到 7 题；排序按主题轮转。选中的题有 `q-01-05`、`q-01-04`、`q-02-05`、`q-02-04`、`q-01-02`、`q-01-03`、`q-02-01`。

## 从零复现（在仓库根目录，Node 18+）

```sh
node skills/study-review/scripts/render-quiz.mjs examples/demo/chunks/01/quiz.json --out examples/demo/rendered/01-quiz.html
node skills/study-review/scripts/render-quiz.mjs examples/demo/chunks/02/quiz.json --out examples/demo/rendered/02-quiz.html
node skills/study-review/scripts/build-final.mjs \
  --syllabus examples/demo/syllabus.json --attempts examples/demo/attempts \
  --minutes 30 --count 7 --now 2026-12-15T09:00:00+08:00 \
  --out examples/demo/final/final-paper.json
node skills/study-review/scripts/render-quiz.mjs examples/demo/final/final-paper.json \
  --out examples/demo/final/final-practice.html
```

打开 `rendered/01-quiz.html`，提交答案、在页面底部做 1–5 的复习自评，再点“导出作答记录”，即可得到包含作答和自评的 `attempts-01.jsonl`。
