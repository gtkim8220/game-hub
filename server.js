// 게임 모음 서버: 옆 폴더들을 살펴 게임을 자동으로 찾아 보여 주고, 고른 게임이 꺼져 있으면 켜 줍니다.
// 게임으로 인정하는 폴더: package.json + server.js + public/index.html 이 모두 있는 폴더
const http = require("http"), fs = require("fs"), path = require("path"), net = require("net");
const { spawn } = require("child_process");

const PORT = Number(process.env.PORT) || 3333;
const ROOT = process.env.GAMES_DIR || path.join(__dirname, "..");
const PUBLIC = path.join(__dirname, "public"), COVERS = path.join(PUBLIC, "covers");
const DATA = process.env.HUB_DATA || __dirname; // 정해 준 번호와 기록을 두는 곳
const PORTS_FILE = path.join(DATA, "ports.json"), LOGS = path.join(DATA, "logs");
const TYPES = { ".html": "text/html; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };

const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };
const json = (f) => { try { return JSON.parse(read(f)) || {}; } catch { return {}; } };
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
const splitName = (s) => { const m = s.match(/^(.+?)\s+[-–—|]\s+(.+)$/); return m ? [m[1].trim(), m[2].trim()] : [s.trim(), ""]; };

function scan() {
  const saved = json(PORTS_FILE), blurbs = json(path.join(__dirname, "blurbs.json")), games = [], used = new Set([PORT]);
  let dirs = [];
  try { dirs = fs.readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[\w가-힣][\w가-힣.-]*$/.test(d.name)); } catch {}
  for (const { name: id } of dirs) {
    const dir = path.join(ROOT, id);
    if (path.resolve(dir) === __dirname || id === "game-hub") continue;
    const page = path.join(dir, "public", "index.html");
    if (![page, path.join(dir, "server.js"), path.join(dir, "package.json")].every(fs.existsSync)) continue;
    const html = read(page), pkg = json(path.join(dir, "package.json"));
    const title = unesc((html.match(/<title>([^<]*)/i) || [])[1] || id);
    const meta = unesc((html.match(/<meta\s+name="description"\s+content="([^"]*)"/i) || [])[1] || "");
    const [name, tail] = splitName(title);
    const about = blurbs[id] || meta || splitName(String(pkg.description || ""))[1] || tail;
    const compose = read(path.join(dir, "docker-compose.yml")) || read(path.join(dir, "docker-compose.yaml"));
    const born = fs.statSync(dir).birthtimeMs;
    const cover = [".jpg", ".webp", ".png"].map((x) => id + x).find((f) => fs.existsSync(path.join(COVERS, f)));
    const icon = ["icon-512.png", "icon.svg", "icon-180.png"].find((f) => fs.existsSync(path.join(dir, "public", f)));
    games.push({ id, dir, title, name, about, born, cover, icon, want: saved[id] || Number((compose.match(/["']?(\d{2,5}):\d{2,5}["']?/) || [])[1]) || 0 });
  }
  // 먼저 만든 게임이 원래 포트를 갖고, 겹치면 뒤의 게임에 빈 번호를 줍니다.
  games.sort((a, b) => a.born - b.born);
  for (const g of games) if (g.want && !used.has(g.want)) used.add(g.port = g.want);
  let next = 3400, changed = false;
  for (const g of games) if (!g.port) { while (used.has(next)) next++; used.add(g.port = next); saved[g.id] = next; changed = true; }
  if (changed) fs.writeFileSync(PORTS_FILE, JSON.stringify(saved, null, 2));
  return games.reverse();
}

// 그 포트에서 "이 게임"이 답하는지 봅니다. 결과: "on"(켜짐) / "off"(비어 있음) / "other"(다른 프로그램이 씀)
function probe(g) {
  return new Promise((done) => {
    const req = http.get({ host: "127.0.0.1", port: g.port, path: "/", timeout: 2500 }, (res) => {
      let s = ""; res.setEncoding("utf8");
      const end = () => { const m = s.match(/<title>([^<]*)/i); done(m && splitName(unesc(m[1]))[0] === g.name ? "on" : "other"); req.destroy(); };
      res.on("data", (d) => { s += d; if (/<title>[^<]*</i.test(s) || s.length > 3e5) end(); });
      res.on("end", end);
    });
    req.on("timeout", () => { done("other"); req.destroy(); });
    req.on("error", (e) => done(e.code === "ECONNREFUSED" ? "off" : "other"));
  });
}
const free = (port) => new Promise((ok) => { const s = net.createServer().once("error", () => ok(false)).listen(port, () => s.close(() => ok(true))); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const starting = new Map();
function start(g) {
  if (!starting.has(g.id)) starting.set(g.id, launch(g).finally(() => starting.delete(g.id)));
  return starting.get(g.id);
}
async function launch(g) {
  let state = await probe(g);
  if (state === "on") return g.port;
  if (state === "other" || !(await free(g.port))) { // 다른 프로그램이 쓰는 번호면 새 번호로 옮깁니다.
    const taken = new Set(scan().map((x) => x.port)); let p = 3400;
    while (taken.has(p) || !(await free(p))) p++;
    const saved = json(PORTS_FILE); saved[g.id] = g.port = p;
    fs.writeFileSync(PORTS_FILE, JSON.stringify(saved, null, 2));
  }
  fs.mkdirSync(LOGS, { recursive: true });
  const log = fs.openSync(path.join(LOGS, g.id + ".log"), "w");
  const child = spawn(process.execPath, ["server.js"], { cwd: g.dir, env: { ...process.env, PORT: String(g.port) }, stdio: ["ignore", log, log], detached: true });
  fs.closeSync(log);
  let dead = false;
  child.on("error", () => { dead = true; }); child.on("exit", () => { dead = true; });
  child.unref();
  for (let i = 0; i < 60 && !dead; i++) { if ((await probe(g)) === "on") return g.port; await sleep(250); }
  if (!dead) child.kill();
  throw new Error("start failed: " + g.id);
}

function sendFile(res, root, rel) {
  const f = path.normalize(path.join(root, rel));
  if (!f.startsWith(root + path.sep)) return send(res, 403, "403");
  fs.readFile(f, (e, b) => e ? send(res, 404, "404") : send(res, 200, b, TYPES[path.extname(f)] || "application/octet-stream"));
}
function send(res, code, body, type = "text/plain; charset=utf-8") {
  res.writeHead(code, { "content-type": type, "cache-control": "no-cache", "x-content-type-options": "nosniff" }); res.end(body);
}
const sendJson = (res, code, o) => send(res, code, JSON.stringify(o), "application/json; charset=utf-8");

http.createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, "http://x").pathname), [, a, id] = p.split("/");
    if (p === "/healthz") return send(res, 200, "ok");
    if (p === "/api/games") return sendJson(res, 200, scan().map(({ id, name, about, born, cover, icon }) => ({ id, name, about, born, image: cover ? "covers/" + cover : null, icon: icon ? "icon/" + id : null })));
    if (a === "api" && id === "start" && req.method === "POST") {
      const g = scan().find((x) => x.id === p.split("/")[3]);
      if (!g) return sendJson(res, 404, { error: "none" });
      try { return sendJson(res, 200, { port: await start(g) }); } catch (e) { console.error(e.message); return sendJson(res, 500, { error: "start" }); }
    }
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "405");
    if (a === "icon") { const g = scan().find((x) => x.id === id && x.icon); return g ? sendFile(res, path.join(g.dir, "public"), g.icon) : send(res, 404, "404"); }
    if (a === "play") return sendFile(res, PUBLIC, "play.html");
    sendFile(res, PUBLIC, p === "/" ? "index.html" : p);
  } catch { send(res, 400, "400"); }
}).listen(PORT, () => console.log("게임 모음: http://localhost:" + PORT));

// KEEP=1 이면 모든 게임을 계속 켜 둡니다. 두 번 연속(약 1분) 꺼져 있을 때만 켜고, 계속 실패하면 점점 뜸하게 다시 해 봅니다.
if (process.env.KEEP === "1") (async () => {
  const miss = new Map(), fails = new Map(), wait = new Map();
  for (let round = 0; ; round++) {
    try {
      for (const g of scan()) {
        if ((await probe(g)) !== "off") { miss.delete(g.id); continue; }
        const n = (miss.get(g.id) || 0) + 1; miss.set(g.id, n);
        if ((round && n < 2) || Date.now() < (wait.get(g.id) || 0)) continue;
        try { await start(g); console.log(new Date().toISOString(), "켬", g.id, g.port); miss.delete(g.id); fails.delete(g.id); }
        catch (e) { const f = (fails.get(g.id) || 0) + 1; fails.set(g.id, f); wait.set(g.id, Date.now() + Math.min(60, 2 ** f) * 60000); console.error(e.message); }
      }
    } catch (e) { console.error(e.message); }
    await sleep(30000);
  }
})();
