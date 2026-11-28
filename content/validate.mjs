#!/usr/bin/env node
// Kiểm tra dữ liệu nội dung theo data contract. Chạy: node content/validate.mjs [thư mục, mặc định ./tran cạnh file này]
// Thoát mã 1 nếu có lỗi (ERROR); cảnh báo (WARN) không làm hỏng build.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(process.argv[2] ?? path.join(here, "tran"));
const LANES = ["vn", "cn", "sea", "eu", "am"];
const TAGS = ["chiến tranh", "chính trị", "văn hoá", "tôn giáo", "kinh tế", "khoa học", "xã hội", "ngoại giao"];
const PERIOD = [1200, 1400];
const errors = [], warns = [];
const err = (m) => errors.push(m), warn = (m) => warns.push(m);
const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const isStr = (v) => typeof v === "string" && v.trim().length > 0;
const isInt = (v) => Number.isInteger(v);

function load(name) {
  const p = path.join(DIR, name);
  if (!fs.existsSync(p)) { err(`${name}: thiếu file`); return null; }
  const buf = fs.readFileSync(p);
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch { err(`${name}: không phải UTF-8 hợp lệ`); return null; }
  try { return JSON.parse(text); } catch (e) { err(`${name}: JSON lỗi (${e.message})`); return null; }
}

// ---------- people ----------
const people = new Map();
for (const lane of LANES) {
  const f = `people.${lane}.json`, arr = load(f);
  if (!Array.isArray(arr)) { if (arr) err(`${f}: phải là mảng`); continue; }
  for (const p of arr) {
    const w = `${f} ${p?.id}`;
    if (!isStr(p.id) || !/^p-[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id)) err(`${w}: id sai định dạng`);
    if (p.lane !== lane) err(`${w}: lane "${p.lane}" khác file`);
    for (const k of ["name", "role", "oneLiner"]) if (!isStr(p[k])) err(`${w}: thiếu ${k}`);
    for (const k of ["born", "died"]) if (!(p[k] === null || isInt(p[k]))) err(`${w}: ${k} phải là số nguyên hoặc null`);
    if (isInt(p.born) && isInt(p.died) && p.died < p.born) err(`${w}: died < born`);
    if (isStr(p.oneLiner) && words(p.oneLiner) > 30) warn(`${w}: oneLiner ${words(p.oneLiner)} từ (> 30)`);
    if (people.has(p.id)) warn(`${w}: id người trùng với people.${people.get(p.id).lane}.json (cùng một nhân vật ở hai làn?)`);
    else people.set(p.id, p);
  }
}

// ---------- events ----------
const events = new Map(), perLane = {};
for (const lane of LANES) {
  const f = `events.${lane}.json`, arr = load(f);
  perLane[lane] = 0;
  if (!Array.isArray(arr)) { if (arr) err(`${f}: phải là mảng`); continue; }
  for (const e of arr) {
    const w = `${f} ${e?.id}`;
    perLane[lane]++;
    if (!isStr(e.id) || !new RegExp(`^${lane}-\\d{4}-[a-z0-9]+(-[a-z0-9]+)*$`).test(e.id)) err(`${w}: id phải dạng ${lane}-<năm>-<slug>`);
    if (events.has(e.id)) err(`${w}: id sự kiện trùng`); else events.set(e.id, e);
    if (e.lane !== lane) err(`${w}: lane "${e.lane}" khác file`);
    if (!isInt(e.yearStart) || !isInt(e.yearEnd)) err(`${w}: yearStart/yearEnd phải là số nguyên`);
    else {
      if (e.yearEnd < e.yearStart) err(`${w}: yearEnd < yearStart`);
      if (e.yearStart < PERIOD[0] || e.yearEnd > PERIOD[1]) err(`${w}: ngoài giai đoạn ${PERIOD.join("–")}`);
    }
    for (const k of ["title", "summary", "detail", "imageIdea"]) if (!isStr(e[k])) err(`${w}: thiếu ${k}`);
    if (isStr(e.title) && [...e.title].length > 60) err(`${w}: title ${[...e.title].length} ký tự (> 60)`);
    if (isStr(e.summary) && words(e.summary) > 45) err(`${w}: summary ${words(e.summary)} từ (> 45)`);
    if (isStr(e.detail)) { const n = words(e.detail); if (n < 90 || n > 160) err(`${w}: detail ${n} từ (cần 90–160)`); }
    if (![1, 2, 3].includes(e.significance)) err(`${w}: significance phải là 1|2|3`);
    if (!Array.isArray(e.tags) || e.tags.length === 0) err(`${w}: tags rỗng`);
    else for (const t of e.tags) if (!TAGS.includes(t)) err(`${w}: tag lạ "${t}"`);
    if (!Array.isArray(e.people)) err(`${w}: people phải là mảng`);
    else for (const pid of e.people) if (!people.has(pid)) err(`${w}: people "${pid}" không tồn tại`);
    if (!Array.isArray(e.links)) err(`${w}: links phải là mảng`);
    if (!Array.isArray(e.sources) || e.sources.length < 1) err(`${w}: cần >= 1 nguồn`);
    else for (const s of e.sources) if (!isStr(s?.title) || typeof s?.note !== "string") err(`${w}: source thiếu title/note`);
    if (!(e.disputed === null || isStr(e.disputed))) err(`${w}: disputed phải là chuỗi hoặc null`);
  }
}

// ---------- links ----------
let linkEnds = 0;
for (const e of events.values()) {
  if (!Array.isArray(e.links)) continue;
  if (e.links.length > 4) err(`${e.id}: ${e.links.length} links (> 4)`);
  if (new Set(e.links).size !== e.links.length) err(`${e.id}: links lặp`);
  for (const id of e.links) {
    linkEnds++;
    const t = events.get(id);
    if (!t) { err(`${e.id}: link "${id}" không tồn tại`); continue; }
    if (t.lane === e.lane) err(`${e.id}: link "${id}" cùng làn`);
    if (!Array.isArray(t.links) || !t.links.includes(e.id)) err(`${e.id} -> ${id}: link không đối xứng`);
  }
}

// ---------- synchronic ----------
const sync = load("synchronic.json");
if (Array.isArray(sync)) {
  if (sync.length < 8 || sync.length > 10) err(`synchronic.json: ${sync.length} mục (cần 8–10)`);
  const ids = new Set();
  for (const s of sync) {
    const w = `synchronic.json ${s?.id}`;
    if (!isStr(s.id) || !/^sync-[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id)) err(`${w}: id sai định dạng`);
    if (ids.has(s.id)) err(`${w}: id trùng`); ids.add(s.id);
    if (!isInt(s.yearStart) || !isInt(s.yearEnd) || s.yearEnd < s.yearStart) err(`${w}: năm không hợp lệ`);
    if (!isStr(s.headline)) err(`${w}: thiếu headline`);
    if (!isStr(s.insight)) err(`${w}: thiếu insight`);
    else { const n = words(s.insight); if (n < 40 || n > 80) err(`${w}: insight ${n} từ (cần 40–80)`); }
    if (!Array.isArray(s.eventIds)) { err(`${w}: eventIds phải là mảng`); continue; }
    const lanes = new Set();
    for (const id of s.eventIds) { const e = events.get(id); if (!e) err(`${w}: eventId "${id}" không tồn tại`); else lanes.add(e.lane); }
    if (lanes.size < 3) err(`${w}: chỉ phủ ${lanes.size} làn (cần >= 3)`);
    if (!lanes.has("vn")) warn(`${w}: không có sự kiện vn`);
  }
} else if (sync) err("synchronic.json: phải là mảng");

// ---------- quiz ----------
const quiz = load("quiz.json");
if (Array.isArray(quiz)) {
  if (quiz.length !== 10) err(`quiz.json: ${quiz.length} câu (cần 10)`);
  const ids = new Set(), idx = new Set();
  for (const q of quiz) {
    const w = `quiz.json ${q?.id}`;
    if (!isStr(q.id) || ids.has(q.id)) err(`${w}: id thiếu hoặc trùng`); ids.add(q.id);
    if (!isStr(q.question) || !isStr(q.explain)) err(`${w}: thiếu question/explain`);
    if (!Array.isArray(q.options) || q.options.length !== 4 || !q.options.every(isStr)) err(`${w}: cần đúng 4 options`);
    else if (new Set(q.options).size !== 4) err(`${w}: options trùng nhau`);
    if (!isInt(q.answerIndex) || q.answerIndex < 0 || q.answerIndex > 3) err(`${w}: answerIndex phải 0–3`);
    idx.add(q.answerIndex);
    if (!events.has(q.eventId)) err(`${w}: eventId "${q.eventId}" không tồn tại`);
  }
  if (idx.size < 3) warn("quiz.json: answerIndex ít đa dạng");
} else if (quiz) err("quiz.json: phải là mảng");

// ---------- overview ----------
const ov = load("overview.json");
if (ov && typeof ov === "object" && !Array.isArray(ov)) {
  for (const k of ["title", "tagline", "intro"]) if (!isStr(ov[k])) err(`overview.json: thiếu ${k}`);
  if (isStr(ov.intro)) { const n = words(ov.intro); if (n < 80 || n > 120) err(`overview.json: intro ${n} từ (cần 80–120)`); }
  if (!Array.isArray(ov.keyNumbers) || ov.keyNumbers.length < 4 || ov.keyNumbers.length > 5) err("overview.json: keyNumbers cần 4–5 mục");
  else for (const k of ov.keyNumbers) if (!isStr(k?.value) || !isStr(k?.label)) err("overview.json: keyNumbers thiếu value/label");
  const got = Array.isArray(ov.lanes) ? ov.lanes.map((l) => l.id) : [];
  if (got.length !== LANES.length || !LANES.every((l) => got.includes(l))) err(`overview.json: lanes phải gồm đủ ${LANES.join(", ")}`);
  for (const l of ov.lanes ?? []) {
    if (!isStr(l.name) || !isStr(l.blurb)) err(`overview.json lane ${l.id}: thiếu name/blurb`);
    else if (words(l.blurb) > 25) err(`overview.json lane ${l.id}: blurb ${words(l.blurb)} từ (> 25)`);
  }
} else if (ov) err("overview.json: phải là object");

// ---------- report ----------
const unlinked = [...events.values()].filter((e) => Array.isArray(e.links) && e.links.length === 0).length;
console.log(`Thư mục: ${DIR}`);
console.log(`Sự kiện: ${events.size} (${LANES.map((l) => `${l} ${perLane[l]}`).join(", ")}) | Nhân vật: ${people.size}`);
console.log(`Liên kết: ${linkEnds / 2} cặp (${linkEnds} đầu mút) | Sự kiện chưa có link: ${unlinked}`);
for (const m of warns) console.log(`WARN  ${m}`);
for (const m of errors) console.log(`ERROR ${m}`);
console.log(errors.length ? `HỎNG: ${errors.length} lỗi, ${warns.length} cảnh báo` : `ĐẠT: 0 lỗi, ${warns.length} cảnh báo`);
process.exit(errors.length ? 1 : 0);
