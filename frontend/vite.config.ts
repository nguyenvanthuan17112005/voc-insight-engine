import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

function ogImageUrlPlugin(): Plugin {
  return {
    name: 'voc-og-image-url',
    transformIndexHtml(html) {
      const base = (process.env.VITE_PUBLIC_URL || '').trim().replace(/\/+$/, '');
      const ogUrl = base ? `${base}/og-image.png` : '/og-image.png';
      return html.replace(/__OG_IMAGE_URL__/g, ogUrl);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), ogImageUrlPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/zrender")) {
            return "vendor-zrender";
          }
          if (id.includes("node_modules/echarts")) {
            return "vendor-echarts";
          }
          if (id.includes("node_modules/motion") || id.includes("node_modules/framer-motion")) {
            return "vendor-motion";
          }
          if (id.includes("node_modules/lucide-react")) {
            return "vendor-icons";
          }
          if (id.includes("node_modules/ascii-magic-art")) {
            return "vendor-ascii";
          }
          if (id.includes("node_modules/react") || id.includes("node_modules/react-dom")) {
            return "vendor-react";
          }
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET || 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
