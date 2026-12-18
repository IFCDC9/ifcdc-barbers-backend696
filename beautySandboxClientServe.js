import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

const repoRoot = path.dirname(fileURLToPath(import.meta.url));

/** Isolated Render sandbox only. Production backend696 must stay a JSON API. */
export const D8UI_RENDER_SERVICE_ID = "srv-d8gn9h77f7vs73evmfgg";
export const PRODUCTION_RENDER_SERVICE_ID = "srv-d6tmai24d50c73cdi0mg";
export const D8UI_API_ORIGIN = "https://ifcdc-barbers-backend696-d8ui.onrender.com";

/**
 * HTML is served only for the verified d8ui service.
 * A local opt-in flag works when no Render service id is present (tests and workstation builds).
 * Production and every other Render service keep the JSON 404 catch-all.
 */
export function beautySandboxServeClientEnabled(env = process.env) {
  if (String(env.IFCDC_API_ONLY || "").trim() === "1") return false;
  const serviceId = String(env.RENDER_SERVICE_ID || "").trim();
  if (serviceId === PRODUCTION_RENDER_SERVICE_ID) return false;
  if (serviceId === D8UI_RENDER_SERVICE_ID) return true;
  if (serviceId) return false;
  return String(env.BEAUTY_SANDBOX_SERVE_CLIENT || "").trim() === "1";
}

export function resolveClientDistDir({ env = process.env, cwd = process.cwd(), root = repoRoot } = {}) {
  const fromEnv = String(env.CLIENT_DIST_PATH || "").trim();
  if (fromEnv) {
    const abs = path.resolve(fromEnv);
    if (fs.existsSync(path.join(abs, "index.html"))) return abs;
  }
  const candidates = [
    path.join(root, "client", "dist"),
    path.join(cwd, "client", "dist"),
    path.join(root, "client", "build"),
    path.join(cwd, "client", "build"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "index.html"))) return dir;
  }
  return path.join(root, "client", "dist");
}

export function clientDistIndexHtml(distDir) {
  return path.join(distDir, "index.html");
}

/**
 * Serve built `client/dist` (including `/login`, `/beauty-supply`, and `/admin/beauty-supply`)
 * when this process is the d8ui sandbox. `/api/*` is never rewritten to HTML.
 */
export function mountBeautySandboxClient(app, options = {}) {
  const env = options.env || process.env;
  if (!beautySandboxServeClientEnabled(env)) {
    return { enabled: false, clientBuildReady: false, distDir: null };
  }
  const distDir = options.distDir || resolveClientDistDir({ env, cwd: options.cwd, root: options.root });
  const indexHtml = clientDistIndexHtml(distDir);
  const clientBuildReady = fs.existsSync(indexHtml);
  if (!clientBuildReady) {
    return { enabled: true, clientBuildReady: false, distDir };
  }
  app.use(express.static(distDir, { index: "index.html", fallthrough: true }));
  const spaFallback = (req, res, next) => {
    const p = String(req.path || "");
    if (p.startsWith("/api")) return next();
    res.type("html");
    return res.sendFile(path.resolve(indexHtml));
  };
  app.get("*", spaFallback);
  app.head("*", spaFallback);
  return { enabled: true, clientBuildReady: true, distDir };
}
