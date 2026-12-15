import fs from "node:fs";
import path from "node:path";

export class ReviewError extends Error {}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function readJson(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch (error) {
    throw new ReviewError(`无法读取 ${file}: ${error.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new ReviewError(`${file} 不是合法 JSON: ${error.message}`);
  }
}

export function validatePaper(paper, label = "paper") {
  const errors = [];
  const fail = (message) => errors.push(`${label}: ${message}`);
  if (!isObject(paper)) {
    throw new ReviewError(`${label}: 顶层必须是 JSON 对象`);
  }
  if (paper.schemaVersion !== 1) fail("schemaVersion 必须为 1");
  if (typeof paper.paperId !== "string" || !paper.paperId.trim()) fail("缺少非空的 paperId");
  if (!Array.isArray(paper.questions) || paper.questions.length === 0) {
    fail("questions 必须是非空数组");
  }
  const ids = new Set();
  for (const [index, question] of (Array.isArray(paper.questions) ? paper.questions : []).entries()) {
    const where = `questions[${index}]` + (isObject(question) && typeof question.id === "string" ? ` (${question.id})` : "");
    if (!isObject(question)) {
      fail(`${where}: 必须是对象`);
      continue;
    }
    if (typeof question.id !== "string" || !question.id.trim()) fail(`${where}: 缺少非空 id`);
    else if (ids.has(question.id)) fail(`${where}: id 重复`);
    else ids.add(question.id);
    if (typeof question.topic !== "string" || !question.topic.trim()) fail(`${where}: 缺少 topic`);
    if (!["single", "multiple", "truefalse", "short"].includes(question.type)) {
      fail(`${where}: type 必须是 single/multiple/truefalse/short`);
    }
    if (!Number.isInteger(question.difficulty) || question.difficulty < 1 || question.difficulty > 3) {
      fail(`${where}: difficulty 必须是 1–3 的整数`);
    }
    if (typeof question.stem !== "string" || !question.stem.trim()) fail(`${where}: 缺少 stem`);
    if (typeof question.explanation !== "string" || !question.explanation.trim()) {
      fail(`${where}: 缺少 explanation`);
    }
    if (typeof question.source !== "string" || !question.source.trim()) {
      fail(`${where}: 缺少 source（来源引用）`);
    }
    if (question.type === "single" || question.type === "multiple") {
      if (!Array.isArray(question.options) || question.options.length < 2) {
        fail(`${where}: 选择题需要至少 2 个 options`);
      } else if (question.options.some((option) => typeof option !== "string" || !option.trim())) {
        fail(`${where}: options 必须是非空字符串`);
      }
    }
    if (question.type === "single") {
      if (
        !Number.isInteger(question.answer) ||
        question.answer < 0 ||
        (Array.isArray(question.options) && question.answer >= question.options.length)
      ) {
        fail(`${where}: single.answer 必须是有效选项下标`);
      }
    } else if (question.type === "multiple") {
      const valid =
        Array.isArray(question.answer) &&
        question.answer.length > 0 &&
        question.answer.every(
          (choice) =>
            Number.isInteger(choice) &&
            choice >= 0 &&
            (!Array.isArray(question.options) || choice < question.options.length),
        ) &&
        new Set(question.answer).size === question.answer.length;
      if (!valid) fail(`${where}: multiple.answer 必须是有效且不重复的选项下标数组`);
    } else if (question.type === "truefalse") {
      if (typeof question.answer !== "boolean") fail(`${where}: truefalse.answer 必须是布尔值`);
    } else if (question.type === "short") {
      if (typeof question.answer !== "string" || !question.answer.trim()) {
        fail(`${where}: short.answer 必须是非空参考答案字符串`);
      }
      if (
        !Array.isArray(question.rubric) ||
        question.rubric.length === 0 ||
        question.rubric.some((point) => typeof point !== "string" || !point.trim())
      ) {
        fail(`${where}: short 题需要非空的 rubric 要点数组`);
      }
    }
    if (question.misconceptions !== undefined) {
      if (
        !isObject(question.misconceptions) ||
        Object.values(question.misconceptions).some((value) => typeof value !== "string")
      ) {
        fail(`${where}: misconceptions 必须是 {选项下标: 说明} 对象`);
      }
    }
  }
  if (errors.length) throw new ReviewError(errors.join("\n"));
  return paper;
}

export function validateSyllabus(syllabus, label = "syllabus") {
  const errors = [];
  const fail = (message) => errors.push(`${label}: ${message}`);
  if (!isObject(syllabus)) {
    throw new ReviewError(`${label}: 顶层必须是 JSON 对象`);
  }
  if (syllabus.schemaVersion !== 1) fail("schemaVersion 必须为 1");
  if (typeof syllabus.title !== "string" || !syllabus.title.trim()) fail("缺少 title");
  if (!Array.isArray(syllabus.sources) || syllabus.sources.length === 0) {
    fail("sources 必须是非空数组");
  } else {
    for (const [index, source] of syllabus.sources.entries()) {
      if (!isObject(source) || typeof source.id !== "string" || !source.id.trim() || typeof source.title !== "string") {
        fail(`sources[${index}] 需要非空 id 和 title`);
      }
    }
  }

  const topicIds = new Set();
  if (!Array.isArray(syllabus.topics) || syllabus.topics.length === 0) {
    fail("topics 必须是非空数组");
  } else {
    for (const [index, topic] of syllabus.topics.entries()) {
      const where = `topics[${index}]` + (isObject(topic) && typeof topic.id === "string" ? ` (${topic.id})` : "");
      if (!isObject(topic)) {
        fail(`${where}: 必须是对象`);
        continue;
      }
      if (typeof topic.id !== "string" || !topic.id.trim()) fail(`${where}: 缺少 id`);
      else if (topicIds.has(topic.id)) fail(`${where}: id 重复`);
      else topicIds.add(topic.id);
      if (typeof topic.title !== "string" || !topic.title.trim()) fail(`${where}: 缺少 title`);
      if (!Number.isInteger(topic.importance) || topic.importance < 1 || topic.importance > 3) {
        fail(`${where}: importance 必须是 1–3 的整数`);
      }
      if (
        !Array.isArray(topic.sourceRefs) ||
        topic.sourceRefs.length === 0 ||
        topic.sourceRefs.some((ref) => typeof ref !== "string" || !ref.trim())
      ) {
        fail(`${where}: sourceRefs 必须是非空字符串数组`);
      }
      if (
        topic.prerequisites !== undefined &&
        (!Array.isArray(topic.prerequisites) ||
          topic.prerequisites.some((ref) => typeof ref !== "string"))
      ) {
        fail(`${where}: prerequisites 必须是字符串数组`);
      }
    }
    for (const topic of syllabus.topics) {
      if (isObject(topic) && Array.isArray(topic.prerequisites)) {
        for (const prerequisite of topic.prerequisites) {
          if (!topicIds.has(prerequisite)) {
            fail(`topics (${topic.id}): 前置主题 ${prerequisite} 不存在`);
          }
        }
      }
    }
  }

  const chunkIds = new Set();
  if (!Array.isArray(syllabus.chunks) || syllabus.chunks.length === 0) {
    fail("chunks 必须是非空数组");
  } else {
    for (const [index, chunk] of syllabus.chunks.entries()) {
      const where = `chunks[${index}]` + (isObject(chunk) && typeof chunk.id === "string" ? ` (${chunk.id})` : "");
      if (!isObject(chunk)) {
        fail(`${where}: 必须是对象`);
        continue;
      }
      if (typeof chunk.id !== "string" || !chunk.id.trim()) fail(`${where}: 缺少 id`);
      else if (chunkIds.has(chunk.id)) fail(`${where}: id 重复`);
      else chunkIds.add(chunk.id);
      if (typeof chunk.title !== "string" || !chunk.title.trim()) fail(`${where}: 缺少 title`);
      if (!Array.isArray(chunk.topics) || chunk.topics.length === 0) {
        fail(`${where}: topics 必须是非空数组`);
      } else {
        for (const topicId of chunk.topics) {
          if (!topicIds.has(topicId)) fail(`${where}: 主题 ${topicId} 不存在`);
        }
      }
      if (typeof chunk.quiz !== "string" || !chunk.quiz.trim()) fail(`${where}: 缺少 quiz 路径`);
      if (
        chunk.estimatedMinutes !== undefined &&
        (typeof chunk.estimatedMinutes !== "number" || chunk.estimatedMinutes <= 0)
      ) {
        fail(`${where}: estimatedMinutes 必须是正数`);
      }
    }
  }
  if (errors.length) throw new ReviewError(errors.join("\n"));
  return syllabus;
}

export function validateAttempt(attempt) {
  const problems = [];
  if (!isObject(attempt)) return ["必须是对象"];
  if (attempt.schemaVersion !== 1) problems.push("schemaVersion 必须为 1");
  if (typeof attempt.questionId !== "string" || !attempt.questionId.trim()) problems.push("缺少 questionId");
  if (typeof attempt.score !== "number" || attempt.score < 0 || attempt.score > 1) {
    problems.push("score 必须是 0–1 的数字");
  }
  if (typeof attempt.submittedAt !== "string" || Number.isNaN(Date.parse(attempt.submittedAt))) {
    problems.push("submittedAt 必须是 ISO 日期时间");
  }
  return problems;
}

export function validateSelfRating(record) {
  const problems = [];
  if (!isObject(record)) return ["必须是对象"];
  if (record.schemaVersion !== 1) problems.push("schemaVersion 必须为 1");
  if (record.kind !== "review-self-rating") problems.push("kind 必须为 review-self-rating");
  if (typeof record.paperId !== "string" || !record.paperId.trim()) problems.push("缺少 paperId");
  if (!Number.isInteger(record.rating) || record.rating < 1 || record.rating > 5) {
    problems.push("rating 必须是 1–5 的整数");
  }
  if (typeof record.submittedAt !== "string" || Number.isNaN(Date.parse(record.submittedAt))) {
    problems.push("submittedAt 必须是 ISO 日期时间");
  }
  if (record.note !== undefined && typeof record.note !== "string") problems.push("note 必须是字符串");
  return problems;
}

export function readAttemptsDir(dir) {
  const result = { attempts: [], ratings: [], files: [], errors: [] };
  if (!fs.existsSync(dir)) return result;
  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".jsonl")).sort();
  result.files = files;
  for (const file of files) {
    const full = path.join(dir, file);
    const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      if (!line.trim()) continue;
      let attempt;
      try {
        attempt = JSON.parse(line);
      } catch (error) {
        result.errors.push(`${file}:${index + 1} 不是合法 JSON: ${error.message}`);
        continue;
      }
      const isRating = isObject(attempt) && attempt.kind === "review-self-rating";
      const problems = isRating ? validateSelfRating(attempt) : validateAttempt(attempt);
      if (problems.length) result.errors.push(`${file}:${index + 1} ${problems.join("；")}`);
      else if (isRating) result.ratings.push(attempt);
      else result.attempts.push(attempt);
    }
  }
  return result;
}
