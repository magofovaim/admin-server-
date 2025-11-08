import express from "express";
import cors from "cors";
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const db = new Database("keys.db");
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); // <-- adiciona essa linha pra servir o painel

// cria a tabela de keys se não existir
db.prepare(`CREATE TABLE IF NOT EXISTS keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key_text TEXT UNIQUE,
  status TEXT DEFAULT 'unused',
  device_id TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  assigned_at TEXT
)`).run();

// middleware para proteger rotas admin
function requireAdmin(req, res, next) {
  const token = req.headers["x-admin-token"];
  if (token !== "ADMINISTRADOR1234567899019192828") {
    return res.status(403).json({ ok: false, msg: "token inválido" });
  }
  next();
}

// rota admin: listar todas as keys
app.get("/keys", requireAdmin, (req, res) => {
  const keys = db.prepare("SELECT * FROM keys ORDER BY id DESC").all();
  res.json({ ok: true, keys });
});

// rota admin: gerar novas keys
app.post("/generate", requireAdmin, (req, res) => {
  const count = parseInt(req.body.count || 0);
  if (count <= 0) return res.status(400).json({ ok: false, msg: "count inválido" });
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const gen = db.prepare("INSERT OR IGNORE INTO keys (key_text) VALUES (?)");
  let generated = 0;
  for (let i = 0; i < count; i++) {
    const k = Array.from({ length: 16 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
    gen.run(k);
    generated++;
  }
  res.json({ ok: true, generatedCount: generated });
});

// rota admin: importar keys de um arquivo
app.post("/import-from-file", requireAdmin, (req, res) => {
  if (!fs.existsSync("keys_1000.txt")) return res.status(404).json({ ok: false, msg: "arquivo não encontrado" });
  const lines = fs.readFileSync("keys_1000.txt", "utf8").split(/\r?\n/).filter(Boolean);
  const insert = db.prepare("INSERT OR IGNORE INTO keys (key_text) VALUES (?)");
  let count = 0;
  for (const l of lines) {
    insert.run(l.trim());
    count++;
  }
  res.json({ ok: true, imported: count });
});

// rota admin: bloquear key
app.post("/block", requireAdmin, (req, res) => {
  const { key } = req.body;
  if (!key) return res.status(400).json({ ok: false, msg: "sem key" });
  db.prepare("UPDATE keys SET status='blocked' WHERE key_text=?").run(key);
  res.json({ ok: true });
});

// rota admin: desbloquear key
app.post("/unblock", requireAdmin, (req, res) => {
  const { key } = req.body;
  if (!key) return res.status(400).json({ ok: false, msg: "sem key" });
  db.prepare("UPDATE keys SET status='unused', device_id=NULL, assigned_at=NULL WHERE key_text=?").run(key);
  res.json({ ok: true });
});

// inicia o servidor
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log("Servidor rodando na porta", PORT));