/**
 * Tầng dữ liệu: đọc JSON của nhóm nội dung lúc build, kiểm tra theo hợp đồng dữ liệu,
 * và trả về các cấu trúc đã gõ kiểu.
 *
 * - Thư mục nội dung: env CONTENT_DIR (mặc định ../content/tran tính từ thư mục web).
 * - Tệp nào chưa có thì dùng tệp cùng tên trong fixtures/tran (từng tệp một).
 * - STRICT_CONTENT=1: không dùng fixtures, mọi tham chiếu hỏng đều làm build thất bại.
 */
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { LANE_IDS, PERIOD, type LaneId } from './lanes.ts';

const CONTENT_DIR = path.resolve(process.env.CONTENT_DIR ?? path.join(process.cwd(), '..', 'content', 'tran'));
const FIXTURE_DIR = path.resolve(process.env.FIXTURE_DIR ?? path.join(process.cwd(), 'fixtures', 'tran'));
const STRICT = process.env.STRICT_CONTENT === '1';

export const TAGS = ['chiến tranh', 'chính trị', 'văn hoá', 'tôn giáo', 'kinh tế', 'khoa học', 'xã hội', 'ngoại giao'] as const;

const laneSchema = z.enum(LANE_IDS, { error: `làn phải là một trong: ${LANE_IDS.join(', ')}` });
const text = z.string().trim().min(1, 'không được để trống');
const year = z.number({ error: 'năm phải là số nguyên' }).int('năm phải là số nguyên');

const EVENT_ID = /^(vn|cn|sea|eu|am)-\d{3,4}-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PERSON_ID = /^p-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const eventSchema = z
  .object({
    id: z.string().regex(EVENT_ID, 'id phải có dạng <làn>-<năm>-<slug> viết thường không dấu, ví dụ "vn-1288-bach-dang"'),
    lane: laneSchema,
    yearStart: year,
    yearEnd: year,
    title: text,
    summary: text,
    detail: text,
    significance: z.union([z.literal(1), z.literal(2), z.literal(3)], { error: 'significance phải là 1, 2 hoặc 3' }),
    tags: z.array(z.enum(TAGS, { error: `tag không hợp lệ (cho phép: ${TAGS.join(', ')})` })),
    people: z.array(z.string()),
    links: z.array(z.string()),
    sources: z
      .array(z.object({ title: text, note: z.string().optional().default('') }))
      .min(1, 'mỗi sự kiện cần ít nhất 1 nguồn'),
    disputed: z.string().trim().min(1).nullable(),
    imageIdea: z.string().optional().default(''),
  })
  .superRefine((e, ctx) => {
    if (!e.id.startsWith(e.lane + '-')) ctx.addIssue({ code: 'custom', path: ['id'], message: `id phải bắt đầu bằng làn "${e.lane}-"` });
    if (e.yearEnd < e.yearStart) ctx.addIssue({ code: 'custom', path: ['yearEnd'], message: `yearEnd (${e.yearEnd}) nhỏ hơn yearStart (${e.yearStart})` });
    if (e.yearStart < PERIOD.from || e.yearStart > PERIOD.to)
      ctx.addIssue({ code: 'custom', path: ['yearStart'], message: `yearStart (${e.yearStart}) nằm ngoài giai đoạn ${PERIOD.from}–${PERIOD.to}` });
  });

const personSchema = z
  .object({
    id: z.string().regex(PERSON_ID, 'id nhân vật phải có dạng p-<slug> viết thường không dấu'),
    lane: laneSchema,
    name: text,
    born: year.nullable(),
    died: year.nullable(),
    role: text,
    oneLiner: text,
  })
  .superRefine((p, ctx) => {
    if (p.born !== null && p.died !== null && p.died < p.born)
      ctx.addIssue({ code: 'custom', path: ['died'], message: `năm mất (${p.died}) nhỏ hơn năm sinh (${p.born})` });
  });

const synchronicSchema = z.object({
  id: z.string().regex(SLUG, 'id phải là kebab-case không dấu'),
  yearStart: year,
  yearEnd: year,
  headline: text,
  insight: text,
  eventIds: z.array(z.string()).min(1, 'cần ít nhất 1 sự kiện'),
});

const quizSchema = z.object({
  id: z.string().regex(SLUG, 'id phải là kebab-case không dấu'),
  question: text,
  options: z.array(text).length(4, 'phải có đúng 4 lựa chọn'),
  answerIndex: z.number().int().min(0).max(3),
  explain: text,
  eventId: z.string(),
});

const overviewSchema = z.object({
  title: text,
  tagline: text,
  intro: text,
  keyNumbers: z.array(z.object({ value: z.union([z.string(), z.number()]).transform(String), label: text })),
  lanes: z.array(z.object({ id: laneSchema, name: text, blurb: text })),
});

export type TimelineEvent = z.infer<typeof eventSchema>;
export type Person = z.infer<typeof personSchema>;
export type Synchronic = z.infer<typeof synchronicSchema>;
export type QuizItem = z.infer<typeof quizSchema>;
export type Overview = z.infer<typeof overviewSchema>;
export type FileOrigin = 'content' | 'fixture';

export interface PeriodData {
  events: TimelineEvent[];
  eventsById: Map<string, TimelineEvent>;
  people: Person[];
  peopleById: Map<string, Person>;
  synchronic: Synchronic[];
  quiz: QuizItem[];
  overview: Overview;
  /** tệp nào đang lấy từ fixtures */
  origins: Record<string, FileOrigin>;
  fixtureLanes: LaneId[];
  warnings: string[];
  contentDir: string;
}

class Report {
  errors: string[] = [];
  warnings: string[] = [];
  err(file: string, where: string, msg: string) {
    this.errors.push(`  ✗ ${file}${where ? ' › ' + where : ''}: ${msg}`);
  }
  warn(file: string, where: string, msg: string) {
    this.warnings.push(`  ! ${file}${where ? ' › ' + where : ''}: ${msg}`);
  }
}

function readJson(file: string, report: Report, origins: Record<string, FileOrigin>): unknown | undefined {
  const real = path.join(CONTENT_DIR, file);
  const fixture = path.join(FIXTURE_DIR, file);
  let chosen = real;
  if (fs.existsSync(real)) {
    origins[file] = 'content';
  } else if (!STRICT && fs.existsSync(fixture)) {
    origins[file] = 'fixture';
    chosen = fixture;
  } else {
    report.err(file, '', STRICT ? `không tìm thấy trong ${CONTENT_DIR} (STRICT_CONTENT=1 nên không dùng fixtures)` : `không tìm thấy trong ${CONTENT_DIR} lẫn ${FIXTURE_DIR}`);
    return undefined;
  }
  try {
    const raw = fs.readFileSync(chosen, 'utf8');
    if (raw.includes('\uFFFD')) report.err(file, '', 'tệp không phải UTF-8 hợp lệ');
    return JSON.parse(raw);
  } catch (e) {
    report.err(file, '', `JSON không hợp lệ (${(e as Error).message}). Tệp có thể đang được ghi dở.`);
    return undefined;
  }
}

function parseArray<T>(file: string, raw: unknown, schema: z.ZodType<T>, report: Report): T[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    report.err(file, '', 'phải là một mảng JSON');
    return [];
  }
  const out: T[] = [];
  raw.forEach((item, i) => {
    const res = schema.safeParse(item);
    const label = `[${i}]${item && typeof item === 'object' && 'id' in item ? ` id="${String((item as { id: unknown }).id)}"` : ''}`;
    if (res.success) out.push(res.data);
    else for (const issue of res.error.issues) report.err(file, `${label} › ${issue.path.join('.') || '(gốc)'}`, issue.message);
  });
  return out;
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

let cache: PeriodData | undefined;

export function loadPeriod(): PeriodData {
  if (cache) return cache;
  const report = new Report();
  const origins: Record<string, FileOrigin> = {};

  // ---- sự kiện & nhân vật theo làn
  const events: TimelineEvent[] = [];
  const people: Person[] = [];
  const eventFile = new Map<string, string>();
  const eventsById = new Map<string, TimelineEvent>();
  const peopleById = new Map<string, Person>();
  const personFile = new Map<string, string>();

  for (const lane of LANE_IDS) {
    const ef = `events.${lane}.json`;
    for (const e of parseArray(ef, readJson(ef, report, origins), eventSchema, report)) {
      if (e.lane !== lane) report.err(ef, `id="${e.id}" › lane`, `tệp của làn "${lane}" nhưng sự kiện ghi làn "${e.lane}"`);
      if (eventsById.has(e.id)) {
        report.err(ef, `id="${e.id}"`, `id trùng với một sự kiện trong ${eventFile.get(e.id)}`);
        continue;
      }
      // giới hạn mềm của hợp đồng: chỉ cảnh báo để nhóm nội dung biết
      if ([...e.title].length > 60) report.warn(ef, `id="${e.id}" › title`, `dài ${[...e.title].length} ký tự (hợp đồng: ≤ 60)`);
      if (words(e.summary) > 45) report.warn(ef, `id="${e.id}" › summary`, `${words(e.summary)} từ (hợp đồng: ≤ 45)`);
      const dw = words(e.detail);
      if (dw < 90 || dw > 160) report.warn(ef, `id="${e.id}" › detail`, `${dw} từ (hợp đồng: 90–160)`);
      if (e.tags.length === 0) report.warn(ef, `id="${e.id}" › tags`, 'chưa có tag nào');
      const idYear = Number(e.id.split('-')[1]);
      if (idYear < e.yearStart || idYear > e.yearEnd) report.warn(ef, `id="${e.id}"`, `năm trong id (${idYear}) nằm ngoài khoảng ${e.yearStart}–${e.yearEnd}`);
      eventsById.set(e.id, e);
      eventFile.set(e.id, ef);
      events.push(e);
    }
    const pf = `people.${lane}.json`;
    for (const p of parseArray(pf, readJson(pf, report, origins), personSchema, report)) {
      if (p.lane !== lane) report.err(pf, `id="${p.id}" › lane`, `tệp của làn "${lane}" nhưng nhân vật ghi làn "${p.lane}"`);
      const prevFile = personFile.get(p.id);
      if (prevFile === pf) {
        report.err(pf, `id="${p.id}"`, 'id nhân vật bị lặp trong cùng một tệp');
        continue;
      }
      if (prevFile) {
        // cùng một người xuất hiện ở hai làn (vd. Marco Polo): giữ bản ghi đầu, báo cho biên tập
        report.warn(pf, `id="${p.id}"`, `đã có trong ${prevFile}; dùng bản ghi ở ${prevFile}`);
        continue;
      }
      if ([...p.oneLiner].length && words(p.oneLiner) > 30) report.warn(pf, `id="${p.id}" › oneLiner`, `${words(p.oneLiner)} từ (hợp đồng: ≤ 30)`);
      peopleById.set(p.id, p);
      personFile.set(p.id, pf);
      people.push(p);
    }
  }

  const anyEventFixture = LANE_IDS.some((l) => origins[`events.${l}.json`] === 'fixture');
  const anyPeopleFixture = LANE_IDS.some((l) => origins[`people.${l}.json`] === 'fixture');

  /**
   * Tham chiếu hỏng là lỗi hợp đồng → build thất bại. Ngoại lệ duy nhất: khi một bên của tham chiếu
   * đang là dữ liệu fixtures (nội dung thật chưa viết xong) thì bỏ tham chiếu đó và cảnh báo.
   */
  const dangling = (file: string, where: string, msg: string, lenient: boolean) =>
    lenient && !STRICT ? report.warn(file, where, msg + ' — tạm bỏ qua vì đang trộn với fixtures') : report.err(file, where, msg);

  for (const e of events) {
    const ef = eventFile.get(e.id)!;
    const fromFixture = origins[ef] === 'fixture';
    e.people = e.people.filter((pid) => {
      if (peopleById.has(pid)) return true;
      dangling(ef, `id="${e.id}" › people`, `không tìm thấy nhân vật "${pid}" trong people.*.json`, fromFixture || anyPeopleFixture);
      return false;
    });
    e.links = e.links.filter((lid) => {
      const target = eventsById.get(lid);
      if (!target) {
        dangling(ef, `id="${e.id}" › links`, `không tìm thấy sự kiện "${lid}"`, fromFixture || anyEventFixture);
        return false;
      }
      if (lid === e.id || target.lane === e.lane) {
        report.err(ef, `id="${e.id}" › links`, `"${lid}" cùng làn "${e.lane}" (links chỉ trỏ sang làn KHÁC)`);
        return false;
      }
      return true;
    });
    e.links = [...new Set(e.links)];
    if (e.yearEnd > PERIOD.to) report.warn(ef, `id="${e.id}" › yearEnd`, `${e.yearEnd} vượt quá ${PERIOD.to}; trục thời gian sẽ cắt ở ${PERIOD.to}`);
  }

  // ---- tệp của biên tập viên
  const sf = 'synchronic.json';
  let synchronic = parseArray(sf, readJson(sf, report, origins), synchronicSchema, report);
  const seen = new Set<string>();
  for (const s of synchronic) {
    if (seen.has(s.id)) report.err(sf, `id="${s.id}"`, 'id bị lặp');
    seen.add(s.id);
    if (s.yearEnd < s.yearStart) report.err(sf, `id="${s.id}" › yearEnd`, 'nhỏ hơn yearStart');
    s.eventIds = s.eventIds.filter((id) => {
      if (eventsById.has(id)) return true;
      dangling(sf, `id="${s.id}" › eventIds`, `không tìm thấy sự kiện "${id}"`, origins[sf] === 'fixture' || anyEventFixture);
      return false;
    });
  }
  synchronic = synchronic.filter((s) => s.eventIds.length > 0);

  const qf = 'quiz.json';
  let quiz = parseArray(qf, readJson(qf, report, origins), quizSchema, report);
  seen.clear();
  quiz = quiz.filter((q) => {
    if (seen.has(q.id)) report.err(qf, `id="${q.id}"`, 'id bị lặp');
    seen.add(q.id);
    if (eventsById.has(q.eventId)) return true;
    dangling(qf, `id="${q.id}" › eventId`, `không tìm thấy sự kiện "${q.eventId}"`, origins[qf] === 'fixture' || anyEventFixture);
    return false;
  });

  const of = 'overview.json';
  const rawOverview = readJson(of, report, origins);
  let overview: Overview = { title: '', tagline: '', intro: '', keyNumbers: [], lanes: [] };
  if (rawOverview !== undefined) {
    const res = overviewSchema.safeParse(rawOverview);
    if (res.success) overview = res.data;
    else for (const issue of res.error.issues) report.err(of, issue.path.join('.') || '(gốc)', issue.message);
  }

  // ---- kết quả
  const pad = Math.max(...Object.keys(origins).map((f) => f.length));
  console.log(
    `\n[nội dung] Nguồn từng tệp (CONTENT_DIR=${CONTENT_DIR}${STRICT ? ', STRICT_CONTENT=1' : ''}):\n` +
      Object.entries(origins)
        .map(([f, o]) => `  ${f.padEnd(pad)}  ← ${o === 'content' ? 'NỘI DUNG THẬT  ' + path.join(CONTENT_DIR, f) : 'FIXTURE        ' + path.join(FIXTURE_DIR, f)}`)
        .join('\n'),
  );
  const fixtureFiles = Object.entries(origins).filter(([, o]) => o === 'fixture').map(([f]) => f);
  if (fixtureFiles.length) console.warn(`\n[nội dung] Đang dùng FIXTURES cho: ${fixtureFiles.join(', ')}\n          (chưa có trong ${CONTENT_DIR})`);
  if (report.warnings.length) console.warn(`\n[nội dung] ${report.warnings.length} cảnh báo:\n${report.warnings.join('\n')}`);
  if (report.errors.length) {
    throw new Error(
      `\n\nNội dung vi phạm hợp đồng dữ liệu — ${report.errors.length} lỗi (thư mục: ${CONTENT_DIR}):\n${report.errors.join('\n')}\n\nSửa các tệp JSON trên rồi build lại.\n`,
    );
  }

  events.sort((a, b) => a.yearStart - b.yearStart || b.significance - a.significance || a.yearEnd - b.yearEnd || a.id.localeCompare(b.id));
  console.log(`[nội dung] ${events.length} sự kiện, ${people.length} nhân vật, ${synchronic.length} thời điểm song song, ${quiz.length} câu đố.`);

  cache = {
    events,
    eventsById,
    people,
    peopleById,
    synchronic,
    quiz,
    overview,
    origins,
    fixtureLanes: LANE_IDS.filter((l) => origins[`events.${l}.json`] === 'fixture'),
    warnings: report.warnings,
    contentDir: CONTENT_DIR,
  };
  return cache;
}
