// Kiểm tra nội dung mà không cần build: npm run check:content
import { loadPeriod } from '../src/lib/data.ts';

try {
  const d = loadPeriod();
  console.log(`OK — ${d.events.length} sự kiện hợp lệ, ${d.warnings.length} cảnh báo.`);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
