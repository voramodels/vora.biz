import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Local seed-job titles (the real function resolves them from the portal's
// jobs blob, which the local wrangler KV doesn't have).
const LOCAL_TITLES = { 1: "Velocity Editor", 8: "Marketing Team Lead", 3: "AI Tool R&D", 4: "Socials Manager" };

// Dev-only stand-in for the Vercel function api/ashby-apply.js, so the
// local board can complete an application against the local portal
// (wrangler pages dev on VITE_VORA_API) and hand off to the Eye test (or Stage 2) for real.
// Same contract as the real function: the portal record is the hard gate,
// the response carries candidateId + assessmentToken. `apply: "serve"`
// keeps it out of every build; nothing here ships.
function localApplyStandIn() {
  return {
    name: "vora-local-apply",
    apply: "serve",
    configureServer(server) {
      const portal = (process.env.VITE_VORA_API || "http://127.0.0.1:8799").replace(/\/$/, "");
      const secret = process.env.APPLY_RECORD_SECRET || "";
      server.middlewares.use("/api/ashby-apply", async (req, res) => {
        res.setHeader("content-type", "application/json");
        if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
        if (req.method !== "POST") { res.statusCode = 405; return res.end(JSON.stringify({ error: "method-not-allowed" })); }
        let raw = "";
        for await (const chunk of req) raw += chunk;
        let body = {};
        try { body = JSON.parse(raw || "{}"); } catch { body = {}; }
        const answers = [];
        for (const line of String(body.notes || "").split("\n")) {
          const t = line.trim();
          const c = t.indexOf(":");
          if (c > 0) answers.push({ label: t.slice(0, c).trim(), value: t.slice(c + 1).trim() });
        }
        const minted = randomUUID();
        const recordBody = {
          candidateId: minted,
          name: body.name, email: body.email, phone: body.phone || "",
          jobTitle: LOCAL_TITLES[Number(body.jobId)] || "", jobId: body.jobId ?? "",
          tier: body.tier ?? null, country: body.country || "", salaryShown: body.salaryShown || "",
          portfolio: body.portfolio || "",
          attachments: Array.isArray(body.attachments) ? body.attachments : [],
          answers, source: body.source || "", referredBy: null,
          assessmentKey: body.assessmentKey || "",
          test: body.test === "eye" ? "eye" : "",
          intake: body.intake || "", jobSlug: body.jobSlug || "", listingId: body.listingId || "",
          listingLabel: body.listingLabel || "", accountName: body.accountName || "", listingUrl: body.listingUrl || "",
          submittedAt: new Date().toISOString(),
        };
        try {
          const r = await fetch(`${portal}/api/vora/application-record`, {
            method: "POST",
            headers: { "content-type": "application/json", "x-apply-secret": secret },
            body: JSON.stringify(recordBody),
          });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) {
            res.statusCode = 502;
            return res.end(JSON.stringify({ error: "portal-record-failed", detail: `record-http-${r.status}` }));
          }
          const candidateId = d.candidateId || minted;
          res.statusCode = 200;
          return res.end(JSON.stringify({
            ok: true, local: true, candidateId,
            reviewUrl: `${portal}/api/vora/review/${candidateId}`,
            jobId: body.jobId ?? null,
            assessmentToken: d.assessmentToken || "",
            assessmentStatus: d.assessmentStatus || "",
            eyeUrl: d.eyeUrl || "",
            eyeStatus: d.eyeStatus || "",
          }));
        } catch (err) {
          res.statusCode = 502;
          return res.end(JSON.stringify({ error: "portal-unreachable", detail: String(err?.message || err) }));
        }
      });
    },
  };
}

const __dirname = dirname(fileURLToPath(import.meta.url));

// Round flags after "Hiring globally." (src/motion/HiringFlags.jsx): the visitor's own country's flag is fetched from
// /flags/XX.svg. The files are the square cuts in country-flag-icons (MIT); the build copies them into the output and
// the dev server serves them from the package, so none of them is kept in this repo or weighs on the page's script.
function flagFiles() {
  const dir = resolve(__dirname, "node_modules/country-flag-icons/1x1");
  return {
    name: "vora-flags",
    configureServer(server) {
      server.middlewares.use("/flags", (req, res, next) => {
        const m = /^\/([A-Z]{2})\.svg(?:\?|$)/.exec(req.url || "");
        if (!m) return next();
        try {
          const body = readFileSync(join(dir, `${m[1]}.svg`));
          res.setHeader("content-type", "image/svg+xml");
          return res.end(body);
        } catch { return next(); }
      });
    },
    generateBundle() {
      for (const name of readdirSync(dir)) {
        if (/^[A-Z]{2}\.svg$/.test(name)) this.emitFile({ type: "asset", fileName: `flags/${name}`, source: readFileSync(join(dir, name)) });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), localApplyStandIn(), flagFiles()],
  // Two HTML shells over one app: index.html for vora.biz, apply.html (no
  // brand, no pixel, no icons) for the job-board funnel domain — vercel.json
  // serves it by host.
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        apply: resolve(__dirname, "apply.html"),
      },
    },
  },
});
