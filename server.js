const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const rooms = new Map();

const server = http.createServer((req, res) => {
  const requested = req.url === "/" ? "/index.html" : decodeURIComponent(req.url.split("?")[0]);
  const file = path.join(ROOT, requested);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end("Forbidden"); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end("Not found"); return; }
    const ext = path.extname(file);
    const types = { ".html":"text/html; charset=utf-8", ".css":"text/css", ".js":"text/javascript" };
    res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
function send(ws, data) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(data));
}
function leave(ws) {
  const room = rooms.get(ws.room);
  if (!room) return;
  if (room[ws.role] === ws) room[ws.role] = null;
  const other = room[ws.role === "viewer" ? "sender" : "viewer"];
  send(other, { type: "peer-left" });
  if (!room.sender && !room.viewer) rooms.delete(ws.room);
}
wss.on("connection", ws => {
  ws.on("message", raw => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (msg.type === "join") {
      const code = String(msg.code || "").replace(/\D/g, "").slice(0, 6);
      const role = msg.role;
      if (!/^\d{6}$/.test(code) || !["sender", "viewer"].includes(role)) {
        send(ws, { type: "error", message: "Código ou função inválidos." }); return;
      }
      const room = rooms.get(code) || { sender: null, viewer: null };
      if (room[role] && room[role].readyState === 1) {
        send(ws, { type: "error", message: "Já existe um dispositivo nessa função." }); return;
      }
      rooms.set(code, room);
      room[role] = ws; ws.room = code; ws.role = role;
      send(ws, { type: "joined", code });
      const other = room[role === "sender" ? "viewer" : "sender"];
      if (other) {
        send(ws, { type: "peer-ready" });
        send(other, { type: "peer-ready" });
      } else {
        send(ws, { type: "waiting" });
      }
      return;
    }
    if (msg.type === "signal" && ws.room) {
      const room = rooms.get(ws.room);
      const other = room && room[ws.role === "sender" ? "viewer" : "sender"];
      send(other, { type: "signal", data: msg.data });
    }
  });
  ws.on("close", () => leave(ws));
  ws.on("error", () => leave(ws));
});

server.listen(PORT, () => console.log(`Phone Connect disponível em http://localhost:${PORT}`));
