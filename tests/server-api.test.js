"use strict";

// Testes de integração da API: arrancam o servidor real com uma base de dados SQLite temporária.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "reservastudy-"));
process.env.RESERVASTUDY_DB = path.join(pasta, "teste.sqlite");
delete process.env.PUBLIC_ORIGIN;
const db = require("../server/store.js");
const server = require("../server/app.js");
const { version } = require("../package.json");

let porta;
const dia = "2099-05-10";
const reserva = (extra = {}) => ({ roomId: "lounge", date: dia, start: "10:00", end: "11:00", ...extra });

// Pedido HTTP com controlo total dos cabeçalhos (o fetch do Node não deixa definir alguns).
function pedido(caminho, { method = "GET", body, cookie, headers = {}, raw } = {}) {
  return new Promise((resolve, reject) => {
    const dados = raw !== undefined ? raw : body === undefined ? undefined : JSON.stringify(body);
    const cabecalhos = { ...headers };
    if (dados !== undefined && !("Content-Type" in cabecalhos)) cabecalhos["Content-Type"] = "application/json";
    if (cookie) cabecalhos.Cookie = cookie;
    const req = http.request({ host: "127.0.0.1", port: porta, path: caminho, method, headers: cabecalhos }, (res) => {
      let texto = "";
      res.setEncoding("utf8");
      res.on("data", (parte) => { texto += parte; });
      res.on("end", () => {
        const tipo = res.headers["content-type"] || "";
        const json = tipo.includes("json") ? JSON.parse(texto) : null;
        const sessao = (res.headers["set-cookie"] || []).map((c) => c.split(";")[0]).find((c) => c.startsWith("rs_session="));
        resolve({ status: res.statusCode, headers: res.headers, json, texto, cookie: sessao });
      });
    });
    req.on("error", reject);
    if (dados !== undefined) req.write(dados);
    req.end();
  });
}

const post = (caminho, body, cookie, extra = {}) => pedido(caminho, { method: "POST", body, cookie, ...extra });

async function criarConta(nome, email) {
  const resposta = await post("/api/register", { name: nome, email, password: "palavra-passe-segura" });
  assert.equal(resposta.status, 200);
  assert.match(resposta.cookie, /^rs_session=[a-f0-9]{64}$/);
  return resposta.cookie;
}

const contas = {};

before(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  porta = server.address().port;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  db.close();
  fs.rmSync(pasta, { recursive: true, force: true });
});

test("serve a página e os scripts com cabeçalhos de segurança", async () => {
  const pagina = await pedido("/");
  assert.equal(pagina.status, 200);
  assert.match(pagina.headers["content-type"], /text\/html/);
  assert.match(pagina.headers["content-security-policy"], /frame-ancestors 'none'/);
  assert.equal(pagina.headers["x-content-type-options"], "nosniff");
  const script = await pedido("/src/booking-domain.js");
  assert.equal(script.status, 200);
  assert.match(script.headers["content-type"], /javascript/);
  const inexistente = await pedido("/../package.json");
  assert.equal(inexistente.status, 404);
});

test("verificação de saúde indica versão, commit e base de dados", async () => {
  const saude = await pedido("/api/health");
  assert.equal(saude.status, 200);
  assert.deepEqual(saude.json, { estado: "ok", versao: version, commit: "local", baseDados: "ok" });
});

test("sem sessão: não há utilizador e as reservas exigem autenticação", async () => {
  assert.deepEqual((await pedido("/api/session")).json, { user: null });
  assert.equal((await pedido("/api/bookings")).status, 401);
  assert.equal((await pedido("/api/session", { cookie: "rs_session=" + "a".repeat(64) })).json.user, null);
});

test("registo valida email, nome, palavra-passe e formato do pedido", async () => {
  assert.equal((await post("/api/register", { name: "Ana", email: "sem-arroba", password: "palavra-passe-segura" })).status, 400);
  assert.equal((await post("/api/register", { name: "Ana", email: "ana@exemplo.pt", password: "curta" })).status, 400);
  assert.equal((await post("/api/register", { name: "", email: "ana@exemplo.pt", password: "palavra-passe-segura" })).status, 400);
  const semJson = await post("/api/register", undefined, undefined, { raw: "x", headers: { "Content-Type": "text/plain" } });
  assert.equal(semJson.status, 415);
});

test("cria contas de estudante e recusa email repetido", async () => {
  contas.ana = await criarConta("Ana Estudante", "ana@exemplo.pt");
  contas.bruno = await criarConta("Bruno Estudante", "bruno@exemplo.pt");
  contas.admin = await criarConta("Administração", "admin@exemplo.pt");
  db.prepare("UPDATE users SET role='admin' WHERE email=?").run("admin@exemplo.pt");
  const repetida = await post("/api/register", { name: "Outra", email: "ANA@exemplo.pt", password: "palavra-passe-segura" });
  assert.equal(repetida.status, 409);
  const sessao = await pedido("/api/session", { cookie: contas.ana });
  assert.equal(sessao.json.user.email, "ana@exemplo.pt");
  assert.equal(sessao.json.user.role, "student");
});

test("login aceita a palavra-passe certa e recusa a errada", async () => {
  assert.equal((await post("/api/login", { email: "ana@exemplo.pt", password: "errada-mas-longa" })).status, 401);
  assert.equal((await post("/api/login", { email: "ninguem@exemplo.pt", password: "palavra-passe-segura" })).status, 401);
  const entrada = await post("/api/login", { email: "ana@exemplo.pt", password: "palavra-passe-segura" });
  assert.equal(entrada.status, 200);
  contas.ana = entrada.cookie;
});

test("guarda reservas e recusa conflitos e dados inválidos", async () => {
  assert.equal((await post("/api/bookings", reserva(), contas.ana)).status, 200);
  const conflito = await post("/api/bookings", reserva({ start: "10:30", end: "11:30" }), contas.bruno);
  assert.equal(conflito.status, 409);
  assert.match(conflito.json.error, /ocupada/);
  assert.equal((await post("/api/bookings", reserva({ start: "07:00", end: "08:30" }), contas.bruno)).status, 400);
  assert.equal((await post("/api/bookings", reserva({ date: 20990510 }), contas.bruno)).status, 400);
  assert.equal((await post("/api/bookings", reserva({ date: "2000-01-01" }), contas.bruno)).status, 400);
});

test("cada estudante só vê os dados pessoais das suas reservas", async () => {
  const daAna = (await pedido("/api/bookings", { cookie: contas.ana })).json;
  assert.equal(daAna.length, 1);
  assert.equal(daAna[0].name, "Ana Estudante");
  assert.equal(daAna[0].mine, true);
  contas.reservaAna = daAna[0].id;
  const doBruno = (await pedido("/api/bookings", { cookie: contas.bruno })).json;
  assert.deepEqual(doBruno, [{ roomId: "lounge", date: dia, start: "10:00", end: "11:00", status: "booked" }]);
});

test("estudantes só cancelam as suas reservas e não as editam", async () => {
  const id = contas.reservaAna;
  assert.equal((await post(`/api/bookings/${id}/cancel`, {}, contas.bruno)).status, 404);
  assert.equal((await post(`/api/bookings/${id}/edit`, reserva(), contas.ana)).status, 403);
  assert.equal((await post(`/api/bookings/${id}/delete`, {}, contas.ana)).status, 403);
  assert.equal((await post(`/api/bookings/${id}/cancel`, {}, contas.ana)).status, 200);
  const cancelada = (await pedido("/api/bookings", { cookie: contas.ana })).json[0];
  assert.equal(cancelada.status, "cancelled");
  assert.equal((await post("/api/bookings", reserva(), contas.bruno)).status, 200, "o intervalo libertado volta a estar disponível");
});

test("administração edita, reativa e apaga reservas", async () => {
  const id = contas.reservaAna;
  const todas = (await pedido("/api/bookings", { cookie: contas.admin })).json;
  assert.equal(todas.length, 2);
  const doBruno = todas.find((b) => b.id !== id);
  assert.equal((await post(`/api/bookings/${id}/restore`, {}, contas.admin)).status, 409, "conflito com a reserva do Bruno");
  assert.equal((await post(`/api/bookings/${doBruno.id}/restore`, {}, contas.admin)).status, 409, "já está ativa");
  const editada = await post(`/api/bookings/${doBruno.id}/edit`, reserva({ name: "Bruno E.", start: "14:00", end: "15:00" }), contas.admin);
  assert.equal(editada.status, 200);
  assert.equal((await post(`/api/bookings/${id}/restore`, {}, contas.admin)).status, 200);
  assert.equal((await post(`/api/bookings/${doBruno.id}/delete`, {}, contas.admin)).status, 200);
  const restantes = (await pedido("/api/bookings", { cookie: contas.admin })).json;
  assert.deepEqual(restantes.map((b) => [b.id, b.status]), [[id, "booked"]]);
  assert.equal((await post("/api/bookings/inexistente/cancel", {}, contas.admin)).status, 404);
});

test("rejeita operações desconhecidas, outra origem e pedidos malformados", async () => {
  assert.equal((await post("/api/bookings/x/voar", {}, contas.ana)).status, 404);
  assert.equal((await pedido("/api/outra", { cookie: contas.ana })).status, 404);
  const origem = await post("/api/bookings", reserva(), contas.ana, { headers: { Origin: "http://atacante.exemplo" } });
  assert.equal(origem.status, 403);
  assert.equal((await post("/api/bookings", undefined, contas.ana, { raw: "{" })).status, 400);
  assert.equal((await post("/api/bookings", undefined, contas.ana, { raw: "[]" })).status, 400);
  assert.equal((await post("/api/bookings", undefined, contas.ana, { raw: JSON.stringify({ x: "y".repeat(9000) }) })).status, 413);
});

test("terminar sessão invalida o cookie", async () => {
  const saida = await post("/api/logout", {}, contas.bruno);
  assert.equal(saida.status, 200);
  assert.equal((await pedido("/api/session", { cookie: contas.bruno })).json.user, null);
});

test("limita tentativas repetidas de autenticação", async () => {
  let estado = 0;
  for (let i = 0; i < 35 && estado !== 429; i += 1) {
    estado = (await post("/api/login", { email: "ana@exemplo.pt", password: "errada-mas-longa" })).status;
  }
  assert.equal(estado, 429);
});
