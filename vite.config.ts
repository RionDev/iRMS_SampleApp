/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import pkg from './package.json' with { type: 'json' };

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxyTarget = env.API_PROXY_TARGET?.trim();

  return {
    base: '/sample/',
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    plugins: [react()],
    resolve: {
      alias: {
        '@common': path.resolve(import.meta.dirname, 'common/src'),
      },
    },
    server: {
      port: 3005,
      host: '0.0.0.0',
      proxy: proxyTarget
        ? {
            '/api': {
              target: proxyTarget,
              changeOrigin: true,
            },
          }
        : undefined,
    },
    test: {
      globals: true,
      // 통계 컴포넌트 테스트(jsdom)용 — 공통 themeStore 가 import 시 matchMedia 를 부른다
      setupFiles: ['./src/stats/test/setup.ts'],
    },
  };
});
