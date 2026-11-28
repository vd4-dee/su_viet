export const LANE_IDS = ['vn', 'cn', 'sea', 'eu', 'am'] as const;
export type LaneId = (typeof LANE_IDS)[number];

/** Thứ tự hiển thị: Đông Nam Á đứng ngay cạnh Đại Việt (khác thứ tự liệt kê trong hợp đồng dữ liệu). */
export const LANE_ORDER: LaneId[] = ['vn', 'sea', 'cn', 'eu', 'am'];

export const LANE_META: Record<LaneId, { name: string; short: string; glyph: string }> = {
  vn: { name: 'Đại Việt', short: 'Đại Việt', glyph: 'lá đề' },
  sea: { name: 'Đông Nam Á', short: 'ĐNÁ', glyph: 'sóng nước' },
  cn: { name: 'Trung Quốc & Mông Cổ', short: 'Trung Quốc', glyph: 'mây cuộn' },
  eu: { name: 'Châu Âu', short: 'Châu Âu', glyph: 'hoa bốn cánh' },
  am: { name: 'Châu Mỹ', short: 'Châu Mỹ', glyph: 'mặt trời bậc thang' },
};

export const PERIOD = { from: 1200, to: 1400, dynastyFrom: 1225, dynastyTo: 1400 } as const;

export function fmtYears(start: number, end: number): string {
  return start === end ? String(start) : `${start}–${end}`;
}

export function fmtLife(born: number | null, died: number | null): string {
  if (born === null && died === null) return 'không rõ năm sinh, năm mất';
  return `${born ?? '?'}–${died ?? '?'}`;
}
