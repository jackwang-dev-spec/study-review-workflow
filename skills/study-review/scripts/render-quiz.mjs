#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { readJson, validatePaper, ReviewError } from "./lib.mjs";

function usage() {
  return [
    "用法: node render-quiz.mjs <quiz.json | final-paper.json> [--out output.html]",
    "",
    "把练习 JSON 渲染成自包含 HTML（离线可用、自动保存、可导出 JSONL 作答记录）。",
    "不指定 --out 时，输出到输入文件旁边的同名 .html。",
  ].join("\n");
}

function parseArgs(argv) {
  let input = null;
  let out = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") return { help: true };
    if (arg === "--out") {
      out = argv[++i];
      if (!out) throw new ReviewError("--out 需要一个路径");
    } else if (arg.startsWith("--")) {
      throw new ReviewError(`未知参数: ${arg}`);
    } else if (!input) {
      input = arg;
    } else {
      throw new ReviewError(`多余的参数: ${arg}`);
    }
  }
  if (!input) throw new ReviewError("缺少输入文件");
  return { input, out };
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildHtml(paper) {
  const title = paper.title || paper.paperId;
  const data = JSON.stringify(paper)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
:root {
  color-scheme: light dark;
  --bg: #f4f6fa;
  --panel: #ffffff;
  --text: #1b2430;
  --muted: #647084;
  --line: #dde3ec;
  --accent: #2563eb;
  --accent-ink: #ffffff;
  --accent-soft: #eaf1ff;
  --good: #0f7b45;
  --good-soft: #e6f6ed;
  --bad: #b9382c;
  --bad-soft: #fdeceb;
  --radius: 14px;
  --shadow: 0 1px 2px rgba(20, 30, 50, 0.04);
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0e1218;
    --panel: #161c25;
    --text: #e6ecf5;
    --muted: #94a1b5;
    --line: #2a3341;
    --accent: #78acff;
    --accent-ink: #08111f;
    --accent-soft: #1c2a41;
    --good: #5fd08f;
    --good-soft: #15291f;
    --bad: #ff8f85;
    --bad-soft: #2f1c1b;
    --shadow: none;
  }
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif; font-size: 16px; line-height: 1.7; }
.wrap { max-width: 900px; margin: 0 auto; padding: 32px 20px 72px; }
.hero { margin-bottom: 22px; padding: 24px 26px; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow); }
.eyebrow { margin: 0 0 8px; color: var(--accent); font-size: 13px; font-weight: 700; letter-spacing: 0.03em; }
h1 { margin: 0; font-size: clamp(23px, 4vw, 31px); line-height: 1.35; letter-spacing: -0.01em; }
.subtitle { margin: 10px 0 18px; color: var(--muted); font-size: 15px; }
.progress { height: 7px; border-radius: 999px; background: var(--line); overflow: hidden; }
.progress-fill { width: 0; height: 100%; border-radius: inherit; background: var(--accent); transition: width 0.25s ease; }
.progress-text { margin: 9px 0 0; color: var(--muted); font-size: 13px; }
.card { margin-bottom: 16px; padding: 22px 24px; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow); }
.card.done { border-color: var(--good); }
.qhead { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; color: var(--muted); font-size: 13px; }
.qnum { font-weight: 800; color: var(--accent); font-variant-numeric: tabular-nums; }
.badge { padding: 2px 9px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.diff { margin-left: auto; letter-spacing: 0.08em; }
.stem { margin-bottom: 14px; font-size: 17px; font-weight: 500; white-space: pre-wrap; }
.qnote { margin: -6px 0 12px; color: var(--muted); font-size: 13px; }
.option { display: flex; align-items: flex-start; gap: 10px; width: 100%; margin: 0 0 9px; padding: 11px 14px; border: 1px solid var(--line); border-radius: 11px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; transition: border-color 0.15s ease, background 0.15s ease; }
.option:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }
.option:focus-visible, .btn:focus-visible, .pill:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.option.selected { border-color: var(--accent); background: var(--accent-soft); }
.option.correct { border-color: var(--good); background: var(--good-soft); }
.option.wrong { border-color: var(--bad); background: var(--bad-soft); }
.option:disabled { cursor: default; }
.otext { white-space: pre-wrap; }
.key { flex: none; min-width: 1.4em; color: var(--muted); font-weight: 700; }
.answer-input { width: 100%; min-height: 92px; margin-bottom: 12px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 11px; background: var(--bg); color: inherit; font: inherit; line-height: 1.6; resize: vertical; }
.answer-input:disabled { opacity: 0.85; }
.confidence { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin: 4px 0 14px; }
.clabel { color: var(--muted); font-size: 13px; }
.pill { padding: 4px 12px; border: 1px solid var(--line); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 13px; cursor: pointer; }
.pill.on { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.pill:disabled { cursor: default; }
.btn { padding: 9px 17px; border: 1px solid var(--line); border-radius: 10px; background: var(--panel); color: inherit; font: inherit; font-weight: 500; cursor: pointer; }
.btn:hover:not(:disabled) { border-color: var(--accent); }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.btn.primary { border-color: var(--accent); background: var(--accent); color: var(--accent-ink); }
.btn.quiet { color: var(--muted); }
.feedback { margin-top: 16px; padding-top: 15px; border-top: 1px dashed var(--line); }
.verdict { font-weight: 800; }
.verdict.good { color: var(--good); }
.verdict.mid { color: var(--accent); }
.verdict.bad { color: var(--bad); }
.answer, .explain, .misconception { margin-top: 8px; white-space: pre-wrap; }
.misconception { color: var(--bad); font-size: 14px; }
.explain { font-size: 15px; }
.source { margin-top: 9px; color: var(--muted); font-size: 13px; }
.reference { margin: 14px 0 0; padding: 14px 16px; border-radius: 11px; background: var(--accent-soft); }
.reference-title { margin-bottom: 6px; color: var(--accent); font-size: 13px; font-weight: 700; }
.reference-body { white-space: pre-wrap; }
.rubric { margin: 10px 0 0; padding-left: 1.3em; font-size: 14px; }
.selfeval { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 16px; }
.summary { margin: 22px 0 16px; padding: 22px 24px; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow); }
.summary h2 { margin: 0 0 10px; font-size: 19px; }
.summary-line { margin: 0 0 12px; font-weight: 600; }
.topic-list { display: grid; gap: 6px; margin-bottom: 12px; }
.topic-row { display: flex; justify-content: space-between; gap: 16px; padding: 7px 12px; border-radius: 9px; background: var(--bg); font-size: 14px; }
.topic-score { font-variant-numeric: tabular-nums; font-weight: 700; color: var(--accent); }
.summary-hint { margin: 0; color: var(--muted); font-size: 13px; }
.rating { margin: 22px 0 16px; padding: 22px 24px; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow); }
.rating h2 { margin: 0 0 6px; font-size: 19px; }
.rating-q { margin: 0 0 12px; color: var(--muted); font-size: 14px; }
.rating-scale { display: flex; flex-wrap: wrap; gap: 9px; }
.rate-btn { width: 44px; height: 44px; border: 1px solid var(--line); border-radius: 50%; background: transparent; color: inherit; font: inherit; font-weight: 700; cursor: pointer; }
.rate-btn:hover { border-color: var(--accent); }
.rate-btn.on { border-color: var(--accent); background: var(--accent); color: var(--accent-ink); }
.rate-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.rating-hint { margin: 10px 0 12px; color: var(--muted); font-size: 13px; }
.rating-note { width: 100%; padding: 10px 13px; border: 1px solid var(--line); border-radius: 10px; background: var(--bg); color: inherit; font: inherit; }
.toolbar { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 22px; }
.hint { margin: 14px 0 0; color: var(--muted); font-size: 12.5px; }
@media (max-width: 560px) {
  .wrap { padding: 18px 12px 48px; }
  .hero, .card, .summary { padding: 18px 16px; }
  .stem { font-size: 16px; }
}
@media print {
  body { background: #fff; }
  .toolbar, .progress, .progress-text, .confidence, .pill { display: none !important; }
  .wrap { max-width: none; padding: 0; }
  .card, .hero, .summary { box-shadow: none; break-inside: avoid; }
}
</style>
</head>
<body>
<div class="wrap">
  <header class="hero">
    <p class="eyebrow" id="eyebrow"></p>
    <h1 id="title"></h1>
    <p class="subtitle" id="subtitle"></p>
    <div class="progress" aria-hidden="true"><div class="progress-fill" id="progress-fill"></div></div>
    <p class="progress-text" id="progress-text"></p>
  </header>
  <main id="questions"></main>
  <section class="summary" id="summary" hidden>
    <h2>本轮结果</h2>
    <div id="summary-body"></div>
  </section>
  <section class="rating" id="rating-panel" hidden>
    <h2>复习效果自评</h2>
    <p class="rating-q">这份精讲你理解到什么程度？</p>
    <div class="rating-scale" id="rating-scale" role="radiogroup" aria-label="理解程度自评（1 到 5）"></div>
    <p class="rating-hint" id="rating-hint">1 = 完全没懂，5 = 很熟</p>
    <input type="text" class="rating-note" id="rating-note" placeholder="还不确定的点（可选）" aria-label="还不确定的点">
  </section>
  <div class="toolbar">
    <button type="button" class="btn primary" id="export-btn">导出作答记录</button>
    <button type="button" class="btn" id="print-btn">打印</button>
    <button type="button" class="btn quiet" id="reset-btn">清空重做</button>
  </div>
  <p class="hint">作答与复习自评会保存在本机浏览器（localStorage）。导出按钮会下载 attempts-&lt;paperId&gt;.jsonl，把它放进项目 attempts/ 目录，AI 就能据此生成总练习。</p>
</div>
<script id="paper-data" type="application/json">${data}</script>
<script>
(function () {
  "use strict";

  var paper = JSON.parse(document.getElementById("paper-data").textContent);
  var questions = paper.questions || [];
  var paperId = paper.paperId || "paper";
  var storageKey = "dsh-study-review:" + paperId + ":v1";
  var TYPE_LABEL = { single: "单选", multiple: "多选", truefalse: "判断", short: "简答" };
  var CONF_ORDER = ["low", "medium", "high"];
  var CONF_LABEL = { low: "没把握", medium: "还行", high: "有把握" };
  var RATING_LABEL = { 1: "完全没懂", 2: "比较模糊", 3: "大致理解", 4: "比较熟", 5: "很熟" };
  var ratingEnabled = paper.mode !== "final";
  var LETTERS = "ABCDEFGH";
  var state = loadState();

  function loadState() {
    try {
      var raw = window.localStorage.getItem(storageKey);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.items) {
          if (!parsed.rating) parsed.rating = { score: null, note: "", submittedAt: null };
          return parsed;
        }
      }
    } catch (error) {}
    return { items: {}, rating: { score: null, note: "", submittedAt: null } };
  }

  function saveState() {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    } catch (error) {}
  }

  function itemState(id) {
    var item = state.items[id];
    if (!item) {
      item = {
        selected: [],
        text: "",
        confidence: "medium",
        revealed: false,
        attempt: null,
        shownAt: Date.now(),
        touchedAt: null
      };
      state.items[id] = item;
    } else {
      if (!Array.isArray(item.selected)) item.selected = [];
      if (typeof item.text !== "string") item.text = "";
      if (item.confidence !== "low" && item.confidence !== "medium" && item.confidence !== "high") {
        item.confidence = "medium";
      }
      if (typeof item.revealed !== "boolean") item.revealed = false;
      if (item.attempt === undefined) item.attempt = null;
      if (!item.shownAt) item.shownAt = Date.now();
      if (item.touchedAt === undefined) item.touchedAt = null;
    }
    return item;
  }

  function touch(item) {
    item.touchedAt = Date.now();
  }

  function answerIndices(question) {
    if (question.type === "single") return [question.answer];
    if (question.type === "multiple") {
      return question.answer.slice().sort(function (a, b) { return a - b; });
    }
    if (question.type === "truefalse") return [question.answer ? 0 : 1];
    return [];
  }

  function optionsOf(question) {
    if (question.type === "truefalse") return ["正确", "错误"];
    return question.options || [];
  }

  function sameSelection(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function scoreObjective(question, selected) {
    var chosen = selected.slice().sort(function (a, b) { return a - b; });
    return sameSelection(chosen, answerIndices(question)) ? 1 : 0;
  }

  function durationOf(item) {
    var start = item.touchedAt || item.shownAt || Date.now();
    return Math.max(1, Math.round((Date.now() - start) / 1000));
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function buildReference(question) {
    var box = make("div", "reference");
    box.appendChild(make("div", "reference-title", "参考答案"));
    box.appendChild(make("div", "reference-body", question.answer));
    if (Array.isArray(question.rubric) && question.rubric.length) {
      var list = make("ul", "rubric");
      question.rubric.forEach(function (point) {
        list.appendChild(make("li", null, point));
      });
      box.appendChild(list);
    }
    return box;
  }

  function buildFeedback(question, item) {
    var attempt = item.attempt;
    var box = make("div", "feedback");
    var verdictClass = attempt.score >= 1 ? "good" : (attempt.score > 0 ? "mid" : "bad");
    var status;
    if (question.type === "short") status = "自评：" + Math.round(attempt.score * 100) + "%";
    else status = attempt.score >= 1 ? "回答正确" : "回答错误";
    box.appendChild(make("div", "verdict " + verdictClass, status));

    if (question.type !== "short") {
      var correct = answerIndices(question);
      var options = optionsOf(question);
      var parts = [];
      correct.forEach(function (index) {
        parts.push(LETTERS[index] + ". " + options[index]);
      });
      box.appendChild(make("div", "answer", "正确答案：" + parts.join("；")));
      (attempt.selected || []).forEach(function (index) {
        if (correct.indexOf(index) === -1 && question.misconceptions && question.misconceptions[String(index)]) {
          box.appendChild(
            make("div", "misconception", "选项 " + LETTERS[index] + "：" + question.misconceptions[String(index)])
          );
        }
      });
    }
    if (question.explanation) box.appendChild(make("div", "explain", "解析：" + question.explanation));
    if (question.source) box.appendChild(make("div", "source", "出处：" + question.source));
    return box;
  }

  function finalizeObjective(question) {
    var item = itemState(question.id);
    if (item.attempt) return;
    item.attempt = {
      schemaVersion: 1,
      paperId: paperId,
      questionId: question.id,
      topic: question.topic,
      type: question.type,
      score: scoreObjective(question, item.selected || []),
      confidence: item.confidence,
      durationSec: durationOf(item),
      submittedAt: new Date().toISOString(),
      selected: (item.selected || []).slice()
    };
    saveState();
    renderAll();
  }

  function finalizeShort(question, score) {
    var item = itemState(question.id);
    if (item.attempt) return;
    item.attempt = {
      schemaVersion: 1,
      paperId: paperId,
      questionId: question.id,
      topic: question.topic,
      type: question.type,
      score: score,
      confidence: item.confidence,
      durationSec: durationOf(item),
      submittedAt: new Date().toISOString(),
      answerText: item.text || ""
    };
    saveState();
    renderAll();
  }

  function createCard(question, index) {
    var item = itemState(question.id);
    var submitted = !!item.attempt;
    var card = make("article", submitted ? "card done" : "card");
    card.setAttribute("data-question-id", question.id);

    var head = make("div", "qhead");
    head.appendChild(make("span", "qnum", String(index + 1).padStart(2, "0")));
    head.appendChild(make("span", "badge", TYPE_LABEL[question.type] || question.type));
    var difficulty = question.difficulty || 1;
    head.appendChild(
      make("span", "diff", "难度 " + "●".repeat(difficulty) + "○".repeat(Math.max(0, 3 - difficulty)))
    );
    card.appendChild(head);
    card.appendChild(make("div", "stem", question.stem));
    if (question.type === "multiple") {
      card.appendChild(make("div", "qnote", "选出所有正确项，少选或多选均不得分。"));
    }

    if (question.type === "short") {
      var input = make("textarea", "answer-input");
      input.placeholder = "写下你的答案（要点即可）";
      input.value = item.text || "";
      input.disabled = submitted || item.revealed;
      input.addEventListener("input", function () {
        var current = itemState(question.id);
        current.text = input.value;
        touch(current);
        saveState();
        var revealButton = card.querySelector(".reveal-btn");
        if (revealButton) revealButton.disabled = !input.value.trim();
      });
      card.appendChild(input);
    } else {
      var options = optionsOf(question);
      var correct = answerIndices(question);
      for (var i = 0; i < options.length; i++) {
        (function (optionIndex) {
          var button = make("button", "option");
          button.type = "button";
          button.appendChild(make("span", "key", LETTERS[optionIndex] || String(optionIndex + 1)));
          button.appendChild(make("span", "otext", options[optionIndex]));
          var chosen = (item.selected || []).indexOf(optionIndex) !== -1;
          if (chosen) button.classList.add("selected");
          if (submitted) {
            button.disabled = true;
            if (correct.indexOf(optionIndex) !== -1) button.classList.add("correct");
            else if (chosen) button.classList.add("wrong");
          }
          button.setAttribute("aria-pressed", chosen ? "true" : "false");
          button.addEventListener("click", function () {
            var current = itemState(question.id);
            if (current.attempt) return;
            if (question.type === "multiple") {
              var next = current.selected.slice();
              var position = next.indexOf(optionIndex);
              if (position === -1) next.push(optionIndex);
              else next.splice(position, 1);
              current.selected = next;
            } else {
              current.selected = [optionIndex];
            }
            touch(current);
            saveState();
            renderAll();
          });
          card.appendChild(button);
        })(i);
      }
    }

    if (!submitted && !(question.type === "short" && item.revealed)) {
      var confidence = make("div", "confidence");
      confidence.appendChild(make("span", "clabel", "把握"));
      CONF_ORDER.forEach(function (level) {
        var pill = make("button", "pill" + (item.confidence === level ? " on" : ""), CONF_LABEL[level]);
        pill.type = "button";
        pill.addEventListener("click", function () {
          var current = itemState(question.id);
          if (current.attempt) return;
          current.confidence = level;
          touch(current);
          saveState();
          renderAll();
        });
        confidence.appendChild(pill);
      });
      card.appendChild(confidence);
    }

    if (question.type === "short") {
      if (submitted) {
        card.appendChild(buildReference(question));
        card.appendChild(buildFeedback(question, item));
      } else if (item.revealed) {
        card.appendChild(buildReference(question));
        var self = make("div", "selfeval");
        self.appendChild(make("span", "clabel", "自评："));
        var ratings = [["1", "完全答出"], ["0.5", "答出一部分"], ["0", "没答出"]];
        ratings.forEach(function (pair) {
          var button = make("button", "btn", pair[1]);
          button.type = "button";
          button.addEventListener("click", function () {
            finalizeShort(question, parseFloat(pair[0]));
          });
          self.appendChild(button);
        });
        card.appendChild(self);
      } else {
        var reveal = make("button", "btn primary reveal-btn", "查看参考答案");
        reveal.type = "button";
        reveal.disabled = !String(item.text || "").trim();
        reveal.addEventListener("click", function () {
          var current = itemState(question.id);
          current.revealed = true;
          touch(current);
          saveState();
          renderAll();
        });
        card.appendChild(reveal);
      }
    } else if (submitted) {
      card.appendChild(buildFeedback(question, item));
    } else {
      var submit = make("button", "btn primary", "提交答案");
      submit.type = "button";
      submit.disabled = !(item.selected && item.selected.length);
      submit.addEventListener("click", function () {
        finalizeObjective(question);
      });
      card.appendChild(submit);
    }
    return card;
  }

  function updateHeader() {
    var total = questions.length;
    var answered = 0;
    var sum = 0;
    questions.forEach(function (question) {
      var attempt = itemState(question.id).attempt;
      if (attempt) {
        answered += 1;
        sum += attempt.score;
      }
    });
    var fill = document.getElementById("progress-fill");
    fill.style.width = (total ? (answered / total) * 100 : 0) + "%";
    var meta = [];
    if (paper.estimatedMinutes) meta.push("约 " + paper.estimatedMinutes + " 分钟");
    if (paper.targetMinutes && paper.targetMinutes !== paper.estimatedMinutes) {
      meta.push("目标 " + paper.targetMinutes + " 分钟");
    }
    meta.push("共 " + total + " 题");
    document.getElementById("eyebrow").textContent =
      (paper.mode === "final" ? "总练习" : "随堂练习") + " · " + meta.join(" · ");
    var text = "已完成 " + answered + " / " + total;
    if (answered) text += " · 平均得分 " + Math.round((sum / answered) * 100) + "%";
    text += " · 作答自动保存在本机浏览器";
    document.getElementById("progress-text").textContent = text;
  }

  function renderSummary() {
    var section = document.getElementById("summary");
    var body = document.getElementById("summary-body");
    var total = questions.length;
    var answered = 0;
    questions.forEach(function (question) {
      if (itemState(question.id).attempt) answered += 1;
    });
    if (!total || answered !== total) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    body.textContent = "";
    var sum = 0;
    var topics = {};
    questions.forEach(function (question) {
      var attempt = itemState(question.id).attempt;
      sum += attempt.score;
      if (!topics[question.topic]) topics[question.topic] = { count: 0, score: 0 };
      topics[question.topic].count += 1;
      topics[question.topic].score += attempt.score;
    });
    body.appendChild(make("p", "summary-line", "总分 " + Math.round((sum / total) * 100) + "% · 共 " + total + " 题"));
    var list = make("div", "topic-list");
    Object.keys(topics).forEach(function (topicId) {
      var row = make("div", "topic-row");
      var title = (paper.topicTitles && paper.topicTitles[topicId]) || topicId;
      row.appendChild(make("span", null, title));
      row.appendChild(
        make("span", "topic-score", Math.round((topics[topicId].score / topics[topicId].count) * 100) + "%")
      );
      list.appendChild(row);
    });
    body.appendChild(list);
    body.appendChild(make("p", "summary-hint", "导出作答记录，下次交给 AI，就能按这次的薄弱点生成新的总练习。"));
  }

  function renderAll() {
    var host = document.getElementById("questions");
    host.textContent = "";
    questions.forEach(function (question, index) {
      host.appendChild(createCard(question, index));
    });
    updateHeader();
    renderSummary();
  }

  function renderRating() {
    if (!ratingEnabled) return;
    var panel = document.getElementById("rating-panel");
    if (!panel) return;
    panel.hidden = false;
    var scale = document.getElementById("rating-scale");
    scale.textContent = "";
    for (var score = 1; score <= 5; score++) {
      (function (value) {
        var button = make("button", "rate-btn" + (state.rating.score === value ? " on" : ""), String(value));
        button.type = "button";
        button.setAttribute("role", "radio");
        button.setAttribute("aria-checked", state.rating.score === value ? "true" : "false");
        button.setAttribute("aria-label", value + " 分：" + RATING_LABEL[value]);
        button.addEventListener("click", function () {
          state.rating.score = value;
          state.rating.submittedAt = new Date().toISOString();
          saveState();
          renderRating();
        });
        scale.appendChild(button);
      })(score);
    }
    var hint = document.getElementById("rating-hint");
    if (state.rating.score) {
      hint.textContent = "当前自评：" + state.rating.score + " / 5 · " + RATING_LABEL[state.rating.score];
    } else {
      hint.textContent = "1 = 完全没懂，5 = 很熟";
    }
  }

  function exportAttempts() {
    var lines = [];
    questions.forEach(function (question) {
      var attempt = itemState(question.id).attempt;
      if (attempt) lines.push(JSON.stringify(attempt));
    });
    if (ratingEnabled && state.rating && state.rating.score) {
      lines.push(
        JSON.stringify({
          schemaVersion: 1,
          kind: "review-self-rating",
          paperId: paperId,
          rating: state.rating.score,
          note: state.rating.note || "",
          submittedAt: state.rating.submittedAt || new Date().toISOString()
        })
      );
    }
    if (!lines.length) {
      window.alert("还没有可导出的作答或自评记录。");
      return;
    }
    var blob = new Blob([lines.join("\\n") + "\\n"], { type: "application/x-ndjson;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "attempts-" + paperId + ".jsonl";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1500);
  }

  document.getElementById("title").textContent = paper.title || paperId;
  var subtitle = document.getElementById("subtitle");
  if (paper.subtitle) subtitle.textContent = paper.subtitle;
  else subtitle.hidden = true;

  if (ratingEnabled) {
    renderRating();
    var ratingNote = document.getElementById("rating-note");
    ratingNote.value = state.rating.note || "";
    ratingNote.addEventListener("input", function () {
      state.rating.note = ratingNote.value;
      saveState();
    });
  } else {
    var ratingPanel = document.getElementById("rating-panel");
    if (ratingPanel) ratingPanel.hidden = true;
  }

  document.getElementById("export-btn").addEventListener("click", exportAttempts);
  document.getElementById("print-btn").addEventListener("click", function () {
    window.print();
  });
  document.getElementById("reset-btn").addEventListener("click", function () {
    if (!window.confirm("清空本页所有作答记录？该操作只影响当前浏览器。")) return;
    try {
      window.localStorage.removeItem(storageKey);
    } catch (error) {}
    window.location.reload();
  });

  renderAll();
})();
</script>
</body>
</html>
`;
}

function main() {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
      console.log(usage());
      return;
    }
    const inputPath = path.resolve(args.input);
    const paper = validatePaper(readJson(inputPath), inputPath);
    const outputPath = args.out
      ? path.resolve(args.out)
      : path.join(path.dirname(inputPath), path.basename(inputPath).replace(/\\.json$/i, "") + ".html");
    const html = buildHtml(paper);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, html, "utf8");
    console.log(`已渲染: ${outputPath}`);
    console.log(`题目数: ${paper.questions.length}`);
  } catch (error) {
    if (error instanceof ReviewError) {
      console.error(`错误: ${error.message}`);
      process.exitCode = 1;
    } else {
      throw error;
    }
  }
}

main();
