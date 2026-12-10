import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * E197: Quelltext-Karten des Editors (Monaco, TypeScript-Worker …) wären über 40 MB im Image – die braucht niemand.
 * Die Karten der eigenen App bleiben.
 */
const editorOhneKarten = () => ({
  name: 'dorf-editor-ohne-karten',
  apply: 'build' as const,
  closeBundle() {
    const ordner = path.resolve(import.meta.dirname, 'dist/assets/editor');
    if (!fs.existsSync(ordner)) return;
    for (const n of fs.readdirSync(ordner)) if (n.endsWith('.map')) fs.rmSync(path.join(ordner, n));
  },
});

/**
 * E292: Sticker-Packs für das Atelier aus OpenMoji (CC BY-SA 4.0, npm „openmoji“, Version fest in package.json).
 * Nur farbige SVGs ohne Hautton-Varianten; dazu sticker/index.json (Packs, Name, Stichwörter – englisch wie bei OpenMoji).
 * Gebaut: dist/sticker/ (nicht im PWA-Vorrat, erst beim Öffnen geladen); im Dev-Server direkt aus node_modules.
 */
const STICKER_PACKS: [string, string, string][] = [
  ['smileys-emotion', 'Gesichter', '1F600'],
  ['people-body', 'Menschen & Gesten', '1F44B'],
  ['animals-nature', 'Tiere & Natur', '1F436'],
  ['food-drink', 'Essen & Trinken', '1F355'],
  ['travel-places', 'Orte & Verkehr', '1F697'],
  ['activities', 'Sport & Freizeit', '26BD'],
  ['objects', 'Dinge', '1F4A1'],
  ['symbols', 'Symbole', '2764'],
  ['flags', 'Flaggen', '1F3C1'],
  ['extras-openmoji', 'OpenMoji-Extras', '2728'],
];
const STICKER_QUELLE = path.resolve(import.meta.dirname, 'node_modules/openmoji');
function stickerIndex() {
  type Eintrag = { emoji: string; hexcode: string; group: string; annotation: string; tags: string; openmoji_tags: string; skintone: string };
  const alle = JSON.parse(fs.readFileSync(path.join(STICKER_QUELLE, 'data/openmoji.json'), 'utf8')) as Eintrag[];
  const packs = STICKER_PACKS.map(([id, titel, bild]) => ({
    id,
    titel,
    bild,
    // [Datei, Zeichen, Name, Stichwörter]
    sticker: alle
      .filter((e) => e.group === id && !e.skintone && /^[0-9A-F-]+$/.test(e.hexcode) && fs.existsSync(path.join(STICKER_QUELLE, 'color/svg', `${e.hexcode}.svg`)))
      .map((e) => [e.hexcode, e.emoji, e.annotation, [e.tags, e.openmoji_tags].filter(Boolean).join(', ')]),
  }));
  return { lizenz: 'OpenMoji – the open-source emoji and icon project. License: CC BY-SA 4.0 (openmoji.org)', packs };
}
const stickerPacks = () => ({
  name: 'dorf-sticker',
  configureServer(server: { middlewares: { use: (f: (req: { url?: string }, res: { setHeader: (k: string, v: string) => void; end: (b: string | Buffer) => void }, next: () => void) => void) => void } }) {
    server.middlewares.use((req, res, next) => {
      const m = /^\/sticker\/(index\.json|([0-9A-F-]+)\.svg)$/.exec(req.url?.split('?')[0] ?? '');
      if (!m) return next();
      if (m[1] === 'index.json') {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify(stickerIndex()));
      }
      const datei = path.join(STICKER_QUELLE, 'color/svg', `${m[2]}.svg`);
      if (!fs.existsSync(datei)) return next();
      res.setHeader('Content-Type', 'image/svg+xml');
      res.end(fs.readFileSync(datei));
    });
  },
  generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: string | Uint8Array }) => void }) {
    const index = stickerIndex();
    this.emitFile({ type: 'asset', fileName: 'sticker/index.json', source: JSON.stringify(index) });
    for (const p of index.packs) for (const [hex] of p.sticker) this.emitFile({ type: 'asset', fileName: `sticker/${hex}.svg`, source: fs.readFileSync(path.join(STICKER_QUELLE, 'color/svg', `${hex}.svg`)) });
  },
});

export default defineConfig({
  // E179: Bauzeit der Seite (Einstellungen zeigen sie neben dem Dorf-Stand)
  define: { __BAU_ZEIT__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    editorOhneKarten(),
    stickerPacks(),
    VitePWA({
      registerType: 'autoUpdate',
      // E179: registriert wird in src/aktualisierung.ts (mit Prüfen, Hinweis und Neuladen nur im Hintergrund)
      injectRegister: false,
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Agentendorf',
        short_name: 'Dorf',
        description: 'Leifs Agenten-Zentrale',
        lang: 'de',
        start_url: '/',
        display: 'standalone',
        background_color: '#f4efe4',
        theme_color: '#35624a',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Langes Drücken auf das App-Symbol (Android/Desktop): direkt dorthin
        shortcuts: [
          { name: 'Heute', short_name: 'Heute', url: '/heute', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
          { name: 'To-dos', short_name: 'To-dos', url: '/gebaeude/Marktplatz?reiter=todo', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
          { name: 'Kalender', short_name: 'Kalender', url: '/gebaeude/Marktplatz?reiter=kalender', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
          { name: 'Notizen', short_name: 'Notizen', url: '/gebaeude/Rathaus?reiter=notizen', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        // E179: neue Fassung übernimmt sofort auch offene Seiten → controllerchange → Hinweis/Neuladen
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        // API-Antworten werden nie zwischengespeichert – der Server ist die einzige Quelle der Wahrheit.
        runtimeCaching: [],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // E197: Editor (Monaco, Sprachen, Worker, xterm) nie vorab laden – nur wer die Editor-Seite öffnet, holt ihn (online)
        // E282: Stockfish findet seine .wasm über den #-Anhang der Worker-Adresse. Kommt das Skript aus dem Vorrat des
        // Service Workers, trägt der Worker die Adresse OHNE Anhang (Antwort-URL) → falsche .wasm → HTML statt Engine.
        // Darum nie vorab laden: ohne Antwort des Service Workers holt der Browser die Datei selbst, der Anhang bleibt.
        globIgnores: ['assets/editor/**', 'assets/stockfish-*', 'sticker/**'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://localhost:3000', ws: true, changeOrigin: false } },
  },
  // E197: alles, was zum Editor im Codehaus gehört, liegt in assets/editor/ (siehe globIgnores oben)
  worker: { format: 'es', rollupOptions: { output: { entryFileNames: 'assets/editor/[name]-[hash].js', chunkFileNames: 'assets/editor/[name]-[hash].js' } } },
  build: {
    // E294: Schriften (KaTeX) nie als data:-Adresse einbetten – die CSP des Servers erlaubt Schriften nur von 'self'
    assetsInlineLimit: (datei: string) => (/\.(woff2?|ttf|otf|eot)$/i.test(datei) ? false : undefined),
    sourcemap: true,
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        chunkFileNames: (c) => (c.moduleIds.some((id) => /node_modules\/(monaco-editor|@xterm)\/|\/src\/codeeditor\//.test(id)) ? 'assets/editor/[name]-[hash].js' : 'assets/[name]-[hash].js'),
        assetFileNames: (a) => ((a.names ?? []).some((n) => /codicon|^(CodeEditor|editor)\.css$/.test(n)) ? 'assets/editor/[name]-[hash][extname]' : 'assets/[name]-[hash][extname]'),
      },
    },
  },
});
