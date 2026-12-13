import { createReadStream, existsSync, mkdirSync, copyFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const repoDataDir = resolve(here, "..", "data");

const SNAPSHOT_FILES = [
  "world_data.json",
  "manifest.json",
  "countries.geojson",
] as const;

function contentTypeFor(fileName: string): string {
  if (fileName.endsWith(".geojson")) return "application/geo+json; charset=utf-8";
  return "application/json; charset=utf-8";
}

/**
 * Serves canonical snapshot artifacts directly from repo-root `data/` in dev/preview
 * and copies them into `web/dist/data/` during production builds so `data/` stays
 * the single source of truth with zero checked-in duplicates.
 */
function biruniDataPlugin(): Plugin {
  const allowed = new Set<string>(SNAPSHOT_FILES);

  const attachDataMiddleware = (
    middlewares: {
      use: (
        fn: (
          req: { url?: string; method?: string },
          res: {
            statusCode: number;
            setHeader: (name: string, value: string | number) => void;
            end: (body?: string) => void;
          },
          next: () => void,
        ) => void,
      ) => void;
    },
  ) => {
    middlewares.use((req, res, next) => {
      if (!req.url || (req.method !== "GET" && req.method !== "HEAD")) {
        next();
        return;
      }
      const pathname = req.url.split("?")[0] ?? "";
      if (!pathname.startsWith("/data/")) {
        next();
        return;
      }
      const fileName = pathname.slice("/data/".length);
      if (!allowed.has(fileName)) {
        next();
        return;
      }
      const fullPath = join(repoDataDir, fileName);
      if (!existsSync(fullPath)) {
        res.statusCode = 404;
        res.end(`Missing snapshot artifact: ${fileName}`);
        return;
      }
      const stats = statSync(fullPath);
      res.statusCode = 200;
      res.setHeader("Content-Type", contentTypeFor(fileName));
      res.setHeader("Content-Length", stats.size);
      res.setHeader("Cache-Control", "no-cache");
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      createReadStream(fullPath).pipe(res as unknown as NodeJS.WritableStream);
    });
  };

  return {
    name: "biruni-canonical-data",
    configureServer(server) {
      attachDataMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachDataMiddleware(server.middlewares);
    },
    writeBundle(options) {
      const outDir = options.dir ? resolve(options.dir) : resolve(here, "dist");
      const targetDataDir = join(outDir, "data");
      mkdirSync(targetDataDir, { recursive: true });
      for (const fileName of SNAPSHOT_FILES) {
        const src = join(repoDataDir, fileName);
        if (!existsSync(src)) {
          throw new Error(
            `Missing canonical snapshot file at ${src}. Run pipeline build:offline first.`,
          );
        }
        copyFileSync(src, join(targetDataDir, fileName));
      }
    },
  };
}

export default defineConfig({
  plugins: [svelte(), biruniDataPlugin()],
  server: {
    port: 5173,
    strictPort: false,
  },
  preview: {
    port: 4173,
    strictPort: false,
  },
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 1100,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/maplibre-gl")) return "maplibre";
          if (id.includes("vendor/biruni-core")) return "biruni-core";
          return undefined;
        },
      },
    },
  },
});
