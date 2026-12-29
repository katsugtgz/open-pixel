const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, "..", "data", "world_db.json");

// This is a trusted-network host. Keep clients same-origin and bound the
// amount of traffic that can reach the room and persistence handlers.
app.disable("x-powered-by");
const windows = new Map();
app.use("/api/v1", (req, res, next) => {
  if (req.method !== "POST") return next();
  const origin = req.get("Origin");
  if (origin && origin !== req.protocol + "://" + req.get("Host")) {
    return res.status(403).json({error: "Open the game on this host."});
  }
  const now = Date.now();
  for (const [ip, bucket] of windows) if (bucket.until <= now) windows.delete(ip);
  const bucket = windows.get(req.ip) || {until: now + 10000, count: 0};
  if ((!windows.has(req.ip) && windows.size >= 256) || ++bucket.count > 360) {
    return res.status(429).json({error: "Too many updates. Try again in a few seconds."});
  }
  windows.set(req.ip, bucket);
  next();
});
app.use("/api/v1/beacon", express.json({ limit: "2kb" }));
require("./cooperative")(app);
// Only this host serves the co-op API. Static copies and downloads play solo.
function serveGame(file) {
  return (_req, res, next) => {
    fs.readFile(path.join(__dirname, "..", file), "utf8", (err, html) => {
      if (err) return next(err);
      res.type("html").send(html.replace("</head>", '<meta name="skyhaven-coop" content="lan"></head>'));
    });
  };
}
app.get(["/", "/index.html"], serveGame("public/index.html"));
app.get("/src/skyhaven_source.html", serveGame("src/skyhaven_source.html"));
app.use(express.static(path.join(__dirname, "..", "public")));
app.use("/assets", express.static(path.join(__dirname, "..", "assets")));
app.use("/src", express.static(path.join(__dirname, "..", "src")));

for (const file of ["three/build/three.min.js", "gsap/dist/gsap.min.js"]) {
  app.get("/node_modules/" + file, (_req, res) => res.sendFile(path.resolve(__dirname, "../node_modules", file)));
}

function readDb() {
  try {
    if (fs.existsSync(DB_FILE)) return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  } catch (err) {}
  return { worlds: {}, crests: [] };
}

function writeDb(data) {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

app.get("/api/v1/health", (_req, res) => {
  res.json({ ok: true, engine: "Skyhaven Full-Stack Engine v7.0", timestamp: new Date().toISOString() });
});

app.get("/api/v1/assets", (_req, res) => {
  const manifestPath = path.join(__dirname, "..", "assets", "asset_manifest.json");
  res.sendFile(manifestPath);
});

// Optional legacy editor API. Offline play and room visits do not need it.
if (process.env.SKYHAVEN_LEGACY_EDITOR === "1") {
  app.use(express.json({ limit: "8mb" }));
  app.get("/api/v1/world/:slotId", (req, res) => {
    const db = readDb();
    res.json({ ok: true, slotId: req.params.slotId, world: db.worlds[req.params.slotId] || null });
  });

  app.post("/api/v1/world/:slotId", (req, res) => {
    const db = readDb();
    db.worlds[req.params.slotId] = { ...(req.body || {}), slotId: req.params.slotId, savedAt: new Date().toISOString() };
    writeDb(db);
    res.json({ ok: true, slotId: req.params.slotId, savedAt: db.worlds[req.params.slotId].savedAt });
  });

  app.post("/api/v1/crests", (req, res) => {
    const db = readDb();
    const entry = { id: "crest_" + Date.now(), ...(req.body || {}), createdAt: new Date().toISOString() };
    db.crests.push(entry);
    writeDb(db);
    res.status(201).json({ ok: true, crest: entry });
  });
}

module.exports = app;
if (require.main === module) app.listen(PORT, () => {
  console.log(`Skyhaven v7.0 running at http://localhost:${PORT}`);
});
