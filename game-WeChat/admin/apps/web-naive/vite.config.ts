import { defineConfig } from '@vben/vite-config';

export default defineConfig(async () => {
  return {
    application: {},
    vite: {
      server: {
        proxy: {
          '/api': {
            changeOrigin: true,
            rewrite: (path) => path.replace(/^\/api/, ''),
            // 后端 NestJS 服务地址（全局前缀 v1）
            target: 'http://localhost:3008/v1',
            ws: true,
          },
        },
      },
    },
  };
});
