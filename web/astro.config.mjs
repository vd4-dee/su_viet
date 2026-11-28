import { defineConfig } from 'astro/config';

// Trang tĩnh thuần, không adapter. Đổi `site` khi có tên miền thật.
export default defineConfig({
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
});
