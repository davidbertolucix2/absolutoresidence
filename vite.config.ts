import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';
import fs from 'fs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const siteUrl = (env.VITE_SITE_URL || 'https://yesconstrutora.vercel.app').replace(/\/$/, '');

  return {
    server: { host: '::', port: 5173 },
    plugins: [
      react(),
      {
        // As áreas do app (/admin e /membros) ganham HTML próprio com o manifesto e o service worker
        // já no carregamento: o Chrome/Android avalia a instalação na hora e oferece o "Instalar" nativo.
        // O site público continua com o index.html sem manifesto (não é instalável).
        name: 'pwa-area-html',
        enforce: 'post',
        writeBundle(options) {
          const dir = options.dir || path.resolve(__dirname, 'dist');
          const file = path.join(dir, 'index.html');
          if (!fs.existsSync(file)) return;
          const html = fs.readFileSync(file, 'utf8');
          for (const [area, title] of [
            ['admin', 'YES Gestão'],
            ['membros', 'YES Corretor'],
          ]) {
            const tags = [
              `<link rel="manifest" href="/${area}/manifest.webmanifest" data-pwa="1" />`,
              `<meta name="mobile-web-app-capable" content="yes" data-pwa="1" />`,
              `<meta name="apple-mobile-web-app-capable" content="yes" data-pwa="1" />`,
              `<meta name="apple-mobile-web-app-title" content="${title}" data-pwa="1" />`,
              `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" data-pwa="1" />`,
              `<script>window.__yesInstall=null;addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__yesInstall=e;dispatchEvent(new Event('yes-installable'))});if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw-${area}.js',{scope:'/${area}'}).catch(function(){});</script>`,
            ].join('\n    ');
            const out = html
              .replace('<link rel="apple-touch-icon" href="/img/marca/yes-icone-180.png" />', `<link rel="apple-touch-icon" href="/${area}/apple-touch-icon.png" data-pwa="1" />`)
              .replace('</head>', `    ${tags}\n  </head>`);
            fs.writeFileSync(path.join(dir, `${area}.html`), out);
          }
        },
      },
      {
        name: 'html-tokens',
        transformIndexHtml(html) {
          return html.replaceAll('{{OG_IMAGE}}', `${siteUrl}/img/marca/yes-og.jpg`).replaceAll('{{SITE_URL}}', siteUrl);
        },
      },
    ],
    resolve: {
      alias: { '@': path.resolve(__dirname, './src') },
    },
  };
});
