// Mostra o conteúdo da base de dados SQLite da ReservaStudy (só leitura).
// Uso: node scripts/ver-base-dados.js [ficheiro]   (por omissão, a base da demonstração)
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const ficheiro = path.resolve(process.argv[2] || "data/demonstracao.sqlite");
if (!fs.existsSync(ficheiro)) {
  console.error(`Não existe a base de dados ${ficheiro}. Arranca primeiro a demonstração (ABRIR_DEMO.cmd).`);
  process.exit(1);
}

const db = new DatabaseSync(ficheiro);
const agora = Math.floor(Date.now() / 1000);

console.log(`\nReservaStudy | Base de dados SQLite\nFicheiro: ${ficheiro}\n`);
console.log("Tabelas:");
for (const { name, sql } of db.prepare("SELECT name, sql FROM sqlite_master WHERE type='table' ORDER BY name").all()) {
  console.log(`\n- ${name}\n  ${sql.replace(/\s+/g, " ")}`);
}

console.log("\nUtilizadores (as palavras-passe estão guardadas como hash scrypt com sal e não são mostradas):");
console.table(db.prepare("SELECT name AS nome, email, role AS perfil FROM users ORDER BY role, name").all());

const sessoes = db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE expires > ?").get(agora).n;
console.log(`Sessões ativas: ${sessoes} (só o hash SHA-256 do token fica guardado)\n`);

console.log("Reservas:");
console.table(db.prepare(`SELECT name AS estudante, roomId AS sala, date AS data, start AS inicio, end AS fim,
  CASE status WHEN 'booked' THEN 'ativa' ELSE 'cancelada' END AS estado FROM bookings ORDER BY date, start`).all());
db.close();
