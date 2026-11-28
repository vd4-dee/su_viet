import { LANE_ORDER, PERIOD, type LaneId } from './lanes';
import type { Person, TimelineEvent } from './data';

export interface RailMark {
  id: string;
  title: string;
  years: string;
  sig: number;
  /** vị trí theo % chiều cao dải */
  top: number;
  /** chiều dài thanh (%) nếu sự kiện kéo dài nhiều năm trong dải này */
  bar: number | null;
}

export interface Band {
  id: string;
  from: number;
  to: number;
  /** nhãn đầy đủ, vd. "1280–1284" */
  label: string;
  /** nhãn ngắn trên thanh ray */
  tick: string;
  sub: boolean;
  total: number;
  byLane: Record<LaneId, TimelineEvent[]>;
  /** thứ tự niên đại trong dải (dùng cho luồng một cột trên điện thoại) */
  order: Map<string, number>;
  rail: Record<LaneId, RailMark[]>;
  /** thanh "đang diễn ra" của các sự kiện bắt đầu từ dải trước */
  through: Record<LaneId, { bar: number }[]>;
}

const SPLIT_OVER = 6;
const emptyLanes = <T>(make: () => T) => Object.fromEntries(LANE_ORDER.map((l) => [l, make()])) as Record<LaneId, T>;
const clampYear = (y: number) => Math.min(Math.max(y, PERIOD.from), PERIOD.to);

/** Chia trục 1200–1400 thành các dải 10 năm; dải nào quá 6 sự kiện thì tách thành hai nửa 5 năm. */
export function buildBands(events: TimelineEvent[]): Band[] {
  const ranges: { from: number; to: number; sub: boolean }[] = [];
  for (let d = PERIOD.from; d <= PERIOD.to; d += 10) {
    const to = Math.min(d + 9, PERIOD.to);
    const n = events.filter((e) => e.yearStart >= d && e.yearStart <= to).length;
    if (n > SPLIT_OVER && to - d >= 9) {
      ranges.push({ from: d, to: d + 4, sub: true }, { from: d + 5, to, sub: true });
    } else ranges.push({ from: d, to, sub: false });
  }

  return ranges.map(({ from, to, sub }) => {
    const inBand = events.filter((e) => e.yearStart >= from && e.yearStart <= to);
    const chrono = [...inBand].sort(
      (a, b) => a.yearStart - b.yearStart || LANE_ORDER.indexOf(a.lane) - LANE_ORDER.indexOf(b.lane) || b.significance - a.significance,
    );
    const span = to - from + 1;
    const byLane = emptyLanes<TimelineEvent[]>(() => []);
    const rail = emptyLanes<RailMark[]>(() => []);
    const through = emptyLanes<{ bar: number }[]>(() => []);
    for (const e of chrono) byLane[e.lane].push(e);

    for (const lane of LANE_ORDER) {
      const list = byLane[lane];
      const gap = Math.min(18, 88 / Math.max(list.length, 1));
      let prev = -gap;
      for (const e of list) {
        const raw = ((e.yearStart - from) / span) * 88;
        const top = Math.min(Math.max(raw, prev + gap), 92);
        prev = top;
        const end = clampYear(e.yearEnd);
        const bar = end > e.yearStart ? Math.min(((Math.min(end, to) + 1 - e.yearStart) / span) * 100, 100 - top) : null;
        rail[lane].push({ id: e.id, title: e.title, years: e.yearStart === e.yearEnd ? String(e.yearStart) : `${e.yearStart}–${e.yearEnd}`, sig: e.significance, top, bar: end > to ? 100 - top : bar });
      }
      for (const e of events) {
        if (e.lane !== lane || e.yearStart >= from) continue;
        const end = clampYear(e.yearEnd);
        if (end < from) continue;
        through[lane].push({ bar: end >= to ? 100 : ((end + 1 - from) / span) * 100 });
      }
    }

    return {
      id: `dai-${from}`,
      from,
      to,
      label: from === to ? String(from) : `${from}–${to}`,
      tick: String(from),
      sub,
      total: inBand.length,
      byLane,
      order: new Map(chrono.map((e, i) => [e.id, i])),
      rail,
      through,
    };
  });
}

/**
 * Gợi ý "cùng khoảng thời gian" khi biên tập viên chưa điền `links`:
 * mỗi làn khác lấy sự kiện gần năm nhất (lệch tối đa 12 năm), ưu tiên sự kiện quan trọng hơn.
 */
export function nearbyEvents(e: TimelineEvent, events: TimelineEvent[], max = 4): TimelineEvent[] {
  const picks: { ev: TimelineEvent; score: number }[] = [];
  for (const lane of LANE_ORDER) {
    if (lane === e.lane) continue;
    let best: { ev: TimelineEvent; score: number } | undefined;
    for (const o of events) {
      if (o.lane !== lane) continue;
      const overlap = o.yearStart <= e.yearEnd && o.yearEnd >= e.yearStart;
      const dist = overlap ? Math.min(Math.abs(o.yearStart - e.yearStart), 3) : Math.min(Math.abs(o.yearStart - e.yearEnd), Math.abs(o.yearEnd - e.yearStart), Math.abs(o.yearStart - e.yearStart));
      if (dist > 12) continue;
      // sự kiện kéo dài cả thế kỷ thì "trùng" với mọi thứ: phạt theo độ dài
      const score = dist + (o.yearEnd - o.yearStart) / 25 - o.significance * 1.5;
      if (!best || score < best.score) best = { ev: o, score };
    }
    if (best) picks.push(best);
  }
  return picks.sort((a, b) => a.score - b.score).slice(0, max).map((p) => p.ev);
}

export interface LifeBar {
  left: number;
  width: number;
  fadeStart: boolean;
  fadeEnd: boolean;
  cutStart: boolean;
  cutEnd: boolean;
}

/** Thanh tuổi đời trên trục 1200–1400. Năm sinh/mất không rõ → ước lượng để vẽ đầu mờ dần. */
export function lifeBar(p: Person, eventYears: number[]): LifeBar | null {
  const first = eventYears.length ? Math.min(...eventYears) : null;
  const last = eventYears.length ? Math.max(...eventYears) : null;
  let start = p.born ?? (p.died !== null ? Math.min(p.died - 45, (first ?? p.died) - 20) : first !== null ? first - 25 : null);
  let end = p.died ?? (p.born !== null ? Math.max(p.born + 60, (last ?? p.born) + 10) : last !== null ? last + 25 : null);
  if (start === null || end === null) return null;
  const cutStart = start < PERIOD.from;
  const cutEnd = end > PERIOD.to;
  start = clampYear(start);
  end = clampYear(end);
  const total = PERIOD.to - PERIOD.from;
  const left = ((start - PERIOD.from) / total) * 100;
  const width = Math.max(((end - start) / total) * 100, 3);
  return { left: Math.min(left, 97), width, fadeStart: p.born === null, fadeEnd: p.died === null, cutStart, cutEnd };
}
