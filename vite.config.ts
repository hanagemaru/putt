import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Node の型は入れていないので、ここで使う分だけ宣言する
declare const process: { env: Record<string, string | undefined> };

const fixedOgp = "https://hanage.app/games/putt/play/ogp.png";
const versionedOgp = (JSON.parse(process.env.HANAGE_FIXED_OGP_MAP || "{}") as Record<string, string>)[fixedOgp] || fixedOgp;

// 配信先ごとにベースパスが違う。
// - GitHub Pages（従来）: プロジェクトサイトなので `/putt/` 配下
// - Cloudflare Workers（putt.hanage.app）: 独自ドメインの直下なので `/`
// - hanage.app配下の検証: `/games/putt/play/`（静的資産とPWAのscopeを揃える）
// 既定は GitHub Pages。Cloudflare 向けのビルドだけ `PUTT_BASE=/` を渡す。
const base = process.env.PUTT_BASE ?? '/putt/';

const MANIFEST_FILE = 'manifest.webmanifest';

// PWA のマニフェスト。start_url / scope / アイコンのパスは配信先で変わるので、
// public/ に静的なJSONを置かず、ベースパスから組み立てる。
// `id` も配信先ごとに別アプリとして扱われる（Pages と Cloudflare は別オリジン）。
function buildManifest(basePath: string): string {
  const icon = (name: string, size: number, purpose: 'any' | 'maskable') => ({
    src: `${basePath}icons/${name}`,
    sizes: `${size}x${size}`,
    type: 'image/png',
    purpose,
  });

  return `${JSON.stringify(
    {
      id: basePath,
      name: 'PUTT パッティングゲーム',
      short_name: 'PUTT',
      description: 'スマホ縦画面で遊ぶ一人称パッティングゲーム',
      lang: 'ja',
      start_url: basePath,
      scope: basePath,
      display: 'standalone',
      orientation: 'portrait',
      // メニューと同じ暗い緑。起動時のスプラッシュとステータスバーを本編とつなげる
      background_color: '#101410',
      theme_color: '#101410',
      icons: [
        icon('icon-192.png', 192, 'any'),
        icon('icon-512.png', 512, 'any'),
        icon('icon-maskable-192.png', 192, 'maskable'),
        icon('icon-maskable-512.png', 512, 'maskable'),
      ],
    },
    null,
    2,
  )}\n`;
}

// マニフェストを配信先のベース入りで出力する。
// dev サーバーでも同じ内容を返し、`npm run dev` のまま「ホーム画面に追加」を試せるようにする。
function puttPwa(basePath: string): Plugin {
  return {
    name: 'putt-pwa',
    // マニフェストは public/ に置かず生成するので、Vite の公開ファイル書き換えが効かない。
    // 出来上がったHTMLの href だけ、ここで配信先のベースへ直す
    transformIndexHtml: {
      order: 'post',
      handler(html: string) {
        let result = html.split(fixedOgp).join(versionedOgp).split(`"/${MANIFEST_FILE}"`).join(`"${basePath}${MANIFEST_FILE}"`);
        const hubPlayUrl = 'https://hanage.app/games/putt/play/';
        // New path: signal the preferred indexable game URL to crawlers.
        // Old Putt: only switch canonical after the new game is actually live.
        // Both preview Workers explicitly return X-Robots-Tag: noindex.
        const canonicalToHub =
          basePath === '/games/putt/play/' ||
          (basePath === '/' && process.env.VITE_LEGACY_NEW_SITE_URL === hubPlayUrl);
        if (canonicalToHub) {
          result = result.replace(
            '</head>',
            `    <link rel="canonical" href="${hubPlayUrl}" />\n  </head>`,
          );
        }
        return result;
      },
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        // Node の型を入れていないので、使う分だけここで名前を付ける
        const request = req as unknown as { url?: string };
        const response = res as unknown as {
          setHeader(name: string, value: string): void;
          end(body: string): void;
        };

        const path = request.url ? new URL(request.url, 'http://localhost').pathname : '';
        if (path !== `${basePath}${MANIFEST_FILE}` && path !== `/${MANIFEST_FILE}`) {
          next();
          return;
        }
        response.setHeader('Content-Type', 'application/manifest+json');
        response.end(buildManifest(basePath));
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: MANIFEST_FILE,
        source: buildManifest(basePath),
      });
    },
  };
}

export default defineConfig({
  base,
  plugins: [
    puttPwa(base),
    // オフラインで開けるようにする。マニフェストは上の puttPwa が作るので生成させない。
    // 検証ページ（swipe-test / green-test / jingle-test）はキャッシュしない。本編だけを持ち歩く。
    VitePWA({
      base,
      scope: base,
      manifest: false,
      // 新しい版は待機させ、次の起動で入れ替える。ラウンド中に読み込み直さないため。
      // 登録は src/entry.ts で行う（検証ページには登録しない）
      registerType: 'prompt',
      injectRegister: false,
      workbox: {
        globPatterns: [
          'index.html',
          'manifest.webmanifest',
          'assets/**/*.{js,css,woff2,mp3}',
          'icons/*.png',
        ],
        // 除外するのは検証ページのHTMLと、その入口チャンクだけ。
        // swipe-measure は本編（stroke-view / audio-bootstrap）も使う共有チャンクなので、
        // 名前が似ていても外さない。外すとオフラインでストロークが動かなくなる
        globIgnores: [
          'swipe-test/**',
          'green-test/**',
          'jingle-test/**',
          'assets/swipeTest-*',
          'assets/greenTest-*',
          'assets/jingleTest-*',
        ],
        // 単独URLで開かれても本編のHTMLを返す。検証ページはネットワークのまま
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/\/api\/share\//, /\/swipe-test\//, /\/green-test\//, /\/jingle-test\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    rollupOptions: {
      // マルチページ構成。パスは root からの相対
      input: {
        // ゲーム本体 → <base>
        main: 'index.html',
        // スワイプ速度計測の検証ページ → <base>swipe-test/
        swipeTest: 'swipe-test/index.html',
        // グリーンと転がりの検証ページ → <base>green-test/
        greenTest: 'green-test/index.html',
        // ホールアウトのジングル試聴ページ → <base>jingle-test/
        jingleTest: 'jingle-test/index.html',
      },
    },
  },
});
