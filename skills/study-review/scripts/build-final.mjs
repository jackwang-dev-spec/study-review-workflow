#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  readJson,
  validateSyllabus,
  validatePaper,
  readAttemptsDir,
  ReviewError,
} from "./lib.mjs";

const USAGE = [
  "用法: node build-final.mjs --syllabus <syllabus.json> [选项]",
  "",
  "选项:",
  "  --attempts <dir>   作答记录目录（默认 <syllabus 所在目录>/attempts）",
  "  --minutes <n>      目标练习时长，默认 30",
  "  --count <n>        题目数（默认约 minutes ÷ 3，且不超过题库总量）",
  "  --seed <n>         选题扰动种子，默认 1；换一个数可得到不同的同优先级选题",
  "  --now <ISO时间>    以指定时间计算“距上次复习多久”，便于复现",
  "  --out <file>       输出文件（默认 <syllabus 所在目录>/final/final-paper.json）",
  "",
  "算法：按主题掌握度（历史最新得分均值）、重要度、距上次作答天数加权；",
  "先尽量让每个主题进入 1–2 题，再按权重补齐，并按主题轮转排序。",
].join("\n");

function parseArgs(argv) {
  const args = { minutes: 30, seed: 1 };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined) throw new ReviewError(`${arg} 需要一个值`);
      return next;
    };
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--syllabus") args.syllabus = value();
    else if (arg === "--attempts") args.attempts = value();
    else if (arg === "--out") args.out = value();
    else if (arg === "--minutes") args.minutes = Number(value());
    else if (arg === "--count") args.count = Number(value());
    else if (arg === "--seed") args.seed = Number(value());
    else if (arg === "--now") args.now = value();
    else throw new ReviewError(`未知参数: ${arg}`);
  }
  if (!args.syllabus && !args.help) throw new ReviewError("缺少 --syllabus");
  if (!Number.isFinite(args.minutes) || args.minutes <= 0) {
    throw new ReviewError("--minutes 必须是正数");
  }
  if (args.count !== undefined && (!Number.isInteger(args.count) || args.count <= 0)) {
    throw new ReviewError("--count 必须是正整数");
  }
  if (!Number.isFinite(args.seed)) throw new ReviewError("--seed 必须是数字");
  return args;
}

function localDateStamp(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function hash(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function main() {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
      console.log(USAGE);
      return;
    }

    const syllabusPath = path.resolve(args.syllabus);
    const baseDir = path.dirname(syllabusPath);
    const syllabus = validateSyllabus(readJson(syllabusPath), syllabusPath);
    const now = args.now ? new Date(args.now) : new Date();
    if (Number.isNaN(now.getTime())) throw new ReviewError(`--now 不是合法时间: ${args.now}`);
    const targetMinutes = args.minutes;
    const seed = args.seed;

    const attemptsDir = path.resolve(args.attempts || path.join(baseDir, "attempts"));
    const attemptResult = readAttemptsDir(attemptsDir);
    if (attemptResult.errors.length) {
      throw new ReviewError("作答记录有误:\n" + attemptResult.errors.join("\n"));
    }
    const warnings = [];
    if (!fs.existsSync(attemptsDir)) {
      warnings.push(`未找到作答记录目录 ${attemptsDir}，将按“无历史记录”生成`);
    } else if (attemptResult.files.length === 0) {
      warnings.push(`作答记录目录 ${attemptsDir} 中没有 .jsonl 文件`);
    }

    const topicById = new Map(syllabus.topics.map((topic) => [topic.id, topic]));
    const topicIndex = new Map(syllabus.topics.map((topic, index) => [topic.id, index]));
    const questions = [];
    const questionIds = new Set();
    const paperTopicsById = new Map();
    for (const chunk of syllabus.chunks) {
      const quizPath = path.resolve(baseDir, chunk.quiz);
      const paper = validatePaper(readJson(quizPath), quizPath);
      if (paperTopicsById.has(paper.paperId)) {
        throw new ReviewError(`paperId 重复: ${paper.paperId}（每个 chunk 的 quiz 需要唯一 paperId）`);
      }
      paperTopicsById.set(paper.paperId, chunk.topics.slice());
      for (const question of paper.questions) {
        if (!topicById.has(question.topic)) {
          warnings.push(`题目 ${question.id} 的 topic ${question.topic} 不在 syllabus.topics 中，已跳过`);
          continue;
        }
        if (questionIds.has(question.id)) throw new ReviewError(`题目 id 重复: ${question.id}`);
        questionIds.add(question.id);
        questions.push(question);
      }
    }
    if (questions.length === 0) throw new ReviewError("syllabus 引用的题库中没有可用题目");

    const attemptsByQuestion = new Map();
    const unknownAttemptIds = new Set();
    for (const attempt of attemptResult.attempts) {
      if (!questionIds.has(attempt.questionId)) {
        unknownAttemptIds.add(attempt.questionId);
        continue;
      }
      if (!attemptsByQuestion.has(attempt.questionId)) attemptsByQuestion.set(attempt.questionId, []);
      attemptsByQuestion.get(attempt.questionId).push(attempt);
    }
    if (unknownAttemptIds.size) {
      warnings.push(`作答记录引用了未知题目，已忽略: ${Array.from(unknownAttemptIds).join(", ")}`);
    }
    for (const list of attemptsByQuestion.values()) {
      list.sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt));
    }

    const latestRatingByPaper = new Map();
    const unknownRatingPaperIds = new Set();
    for (const rating of attemptResult.ratings) {
      if (!paperTopicsById.has(rating.paperId)) {
        unknownRatingPaperIds.add(rating.paperId);
        continue;
      }
      const current = latestRatingByPaper.get(rating.paperId);
      if (!current || Date.parse(rating.submittedAt) >= Date.parse(current.submittedAt)) {
        latestRatingByPaper.set(rating.paperId, rating);
      }
    }
    if (unknownRatingPaperIds.size) {
      warnings.push(
        `复习自评引用了未知的 paperId，已忽略: ${Array.from(unknownRatingPaperIds).join(", ")}`,
      );
    }
    const topicRatingValues = new Map(syllabus.topics.map((topic) => [topic.id, []]));
    for (const [paperId, rating] of latestRatingByPaper) {
      for (const topicId of paperTopicsById.get(paperId) || []) {
        if (topicRatingValues.has(topicId)) topicRatingValues.get(topicId).push(rating.rating);
      }
    }

    const latestOf = (questionId) => {
      const list = attemptsByQuestion.get(questionId);
      return list && list.length ? list[list.length - 1] : null;
    };

    const topicStats = new Map();
    for (const topic of syllabus.topics) {
      const topicQuestions = questions.filter((question) => question.topic === topic.id);
      const done = topicQuestions.map((question) => latestOf(question.id)).filter(Boolean);
      const practiceMastery = done.length
        ? done.reduce((sum, attempt) => sum + attempt.score, 0) / done.length
        : null;
      const ratings = topicRatingValues.get(topic.id) || [];
      const selfRating = ratings.length
        ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length
        : null;
      const ratingMastery = selfRating === null ? null : (selfRating - 1) / 4;
      let mastery = null;
      if (practiceMastery !== null && ratingMastery !== null) {
        mastery = 0.75 * practiceMastery + 0.25 * ratingMastery;
      } else if (practiceMastery !== null) {
        mastery = practiceMastery;
      } else if (ratingMastery !== null) {
        mastery = ratingMastery;
      }
      topicStats.set(topic.id, {
        mastery,
        practiceMastery,
        selfRating,
        attempted: done.length,
        total: topicQuestions.length,
      });
    }

    const candidates = questions.map((question) => {
      const topic = topicById.get(question.topic);
      const stats = topicStats.get(question.topic);
      const latest = latestOf(question.id);
      const days = latest
        ? Math.max(0, (now.getTime() - Date.parse(latest.submittedAt)) / 86400000)
        : null;
      const importance = topic.importance || 2;
      const weakness = stats.mastery === null ? 0.7 : 1 - stats.mastery;
      const recency = latest ? Math.min(1, days / 14) : 1;
      let priority = 0.45 * weakness + 0.25 * (importance / 3) + 0.3 * recency;
      if (!latest) priority += 0.15;
      if (latest && latest.score === 1 && days < 2) priority -= 0.2;
      priority += 0.05 * hash(question.id + ":" + seed);
      return {
        question,
        latest,
        days,
        priority,
        mastery: stats.mastery,
        practiceMastery: stats.practiceMastery,
        selfRating: stats.selfRating,
      };
    });

    const compareCandidates = (a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      const topicDiff =
        (topicIndex.get(a.question.topic) || 0) - (topicIndex.get(b.question.topic) || 0);
      if (topicDiff !== 0) return topicDiff;
      return a.question.id.localeCompare(b.question.id);
    };

    const targetCount = Math.min(
      questions.length,
      args.count !== undefined ? args.count : Math.max(1, Math.round(targetMinutes / 3)),
    );
    const selected = [];
    const selectedIds = new Set();
    const take = (candidate) => {
      if (!candidate || selected.length >= targetCount || selectedIds.has(candidate.question.id)) return;
      selectedIds.add(candidate.question.id);
      selected.push(candidate);
    };

    const candidatesByTopic = new Map(
      syllabus.topics.map((topic) => [
        topic.id,
        candidates.filter((candidate) => candidate.question.topic === topic.id).sort(compareCandidates),
      ]),
    );
    const topicsByImportance = syllabus.topics.slice().sort((a, b) => {
      const diff = (b.importance || 2) - (a.importance || 2);
      return diff !== 0 ? diff : (topicIndex.get(a.id) || 0) - (topicIndex.get(b.id) || 0);
    });

    // 先让每个主题都拿到题（高重要度主题优先），再做第二轮覆盖。
    for (let round = 0; round < 2; round++) {
      for (const topic of topicsByImportance) {
        take((candidatesByTopic.get(topic.id) || [])[round]);
      }
    }
    for (const candidate of candidates.slice().sort(compareCandidates)) take(candidate);

    const grouped = new Map();
    for (const candidate of selected) {
      if (!grouped.has(candidate.question.topic)) grouped.set(candidate.question.topic, []);
      grouped.get(candidate.question.topic).push(candidate);
    }
    for (const list of grouped.values()) list.sort(compareCandidates);
    const ordered = [];
    let added = true;
    while (added) {
      added = false;
      for (const topic of syllabus.topics) {
        const list = grouped.get(topic.id);
        if (list && list.length) {
          ordered.push(list.shift());
          added = true;
        }
      }
    }

    const reasonOf = (candidate) => {
      const parts = [];
      if (candidate.mastery === null) {
        parts.push("主题尚无作答或自评");
      } else {
        const details = [];
        if (candidate.practiceMastery !== null) {
          details.push("练习 " + Math.round(candidate.practiceMastery * 100) + "%");
        }
        if (candidate.selfRating !== null) {
          details.push("自评 " + candidate.selfRating.toFixed(1) + "/5");
        }
        parts.push(
          "主题掌握度 " +
            Math.round(candidate.mastery * 100) +
            "%" +
            (details.length ? "（" + details.join("，") + "）" : ""),
        );
      }
      if (!candidate.latest) parts.push("新题");
      else {
        if (candidate.latest.score < 1) parts.push("上次未拿满分");
        if (candidate.days >= 7) parts.push("距上次约 " + Math.round(candidate.days) + " 天");
      }
      return parts.join("；");
    };

    const dateStamp = localDateStamp(now);
    const paper = {
      schemaVersion: 1,
      paperId: "final-" + dateStamp,
      title: (syllabus.title || "复习") + " · 总练习",
      subtitle: "根据历史作答、精讲自评、主题重要度和间隔复习加权生成；优先覆盖薄弱主题。",
      mode: "final",
      generatedAt: now.toISOString(),
      targetMinutes,
      estimatedMinutes: targetMinutes,
      topicTitles: Object.fromEntries(syllabus.topics.map((topic) => [topic.id, topic.title])),
      topics: syllabus.topics.map((topic) => {
        const stats = topicStats.get(topic.id);
        return {
          id: topic.id,
          title: topic.title,
          importance: topic.importance,
          mastery: stats.mastery,
          practiceMastery: stats.practiceMastery,
          selfRating: stats.selfRating,
          attempted: stats.attempted,
          total: stats.total,
        };
      }),
      questions: ordered.map((candidate) => ({
        ...candidate.question,
        reason: reasonOf(candidate),
      })),
    };
    validatePaper(paper, "final paper");

    const outPath = args.out
      ? path.resolve(args.out)
      : path.join(baseDir, "final", "final-paper.json");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(paper, null, 2) + "\n", "utf8");

    console.log(`总练习已生成: ${outPath}`);
    console.log(`题目数: ${ordered.length} / ${questions.length}，目标 ${targetMinutes} 分钟`);
    console.log("主题掌握度:");
    for (const topic of syllabus.topics) {
      const stats = topicStats.get(topic.id);
      const mastery =
        stats.mastery === null ? "未练/未自评" : Math.round(stats.mastery * 100) + "%";
      const practice =
        stats.practiceMastery === null ? "无练习" : Math.round(stats.practiceMastery * 100) + "%";
      const selfRating =
        stats.selfRating === null ? "无自评" : stats.selfRating.toFixed(1) + "/5";
      console.log(
        `  ${topic.id} ${topic.title}: ${mastery}（练习 ${practice}，自评 ${selfRating}，${stats.attempted}/${stats.total} 题已练）`,
      );
    }
    for (const warning of warnings) console.error(`提示: ${warning}`);
    console.log(`渲染: node render-quiz.mjs "${outPath}"`);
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
