"use strict";

// Testes do cliente de IA com a API simulada: nenhuma chamada sai para a rede.
const { test, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const cliente = require("../scripts/ai-client.js");

const { config, perguntar } = cliente;
const fetchOriginal = global.fetch;
const esperasOriginais = config.tentativas.espera_segundos;
let respostas;
let pedidos;

const json = (corpo, estado = 200) => ({ estado, corpo: JSON.stringify(corpo), tipo: "application/json" });
const escolha = (content, finish_reason = "stop", model = config.modelo) =>
  json({ model, choices: [{ finish_reason, message: { content } }], usage: { total_tokens: 10 } });

beforeEach(() => {
  process.env.AI_API_KEY = "chave-de-teste";
  config.tentativas.espera_segundos = [0];
  pedidos = [];
  global.fetch = async (_url, opcoes) => {
    pedidos.push(JSON.parse(opcoes.body).model);
    const r = respostas.shift();
    if (r instanceof Error) throw r;
    return { status: r.estado, headers: { get: () => r.tipo }, text: async () => r.corpo };
  };
});

after(() => {
  global.fetch = fetchOriginal;
  config.tentativas.espera_segundos = esperasOriginais;
});

test("devolve o JSON da resposta, mesmo dentro de um bloco de código", async () => {
  respostas = [escolha("```json\n{\"resumo\":\"ok\",\"problemas\":[]}\n```")];
  const r = await perguntar("prompt");
  assert.deepEqual(r.json, { resumo: "ok", problemas: [] });
  assert.equal(r.alternativo, false);
  assert.equal(r.tentativas, 1);
});

test("repete quando a resposta vem sem conteúdo", async () => {
  respostas = [escolha(null), escolha("{\"resumo\":\"ok\"}")];
  const r = await perguntar("prompt");
  assert.equal(r.tentativas, 2);
  assert.deepEqual(pedidos, [config.modelo, config.modelo]);
});

test("passa ao modelo alternativo quando o principal continua indisponível", async () => {
  respostas = [json({}, 503), new Error("rede"), escolha("   "),
    escolha("{\"resumo\":\"alt\"}", "stop", config.modelo_alternativo)];
  const r = await perguntar("prompt");
  assert.equal(r.alternativo, true);
  assert.equal(r.modeloUsado, config.modelo_alternativo);
  assert.deepEqual(pedidos, [config.modelo, config.modelo, config.modelo, config.modelo_alternativo]);
});

test("erros não temporários passam logo ao modelo alternativo e acabam por falhar", async () => {
  respostas = [json({ error: "pedido inválido" }, 400), json({ error: "pedido inválido" }, 400)];
  await assert.rejects(perguntar("prompt"), /A API de IA não respondeu: .*400/);
  assert.deepEqual(pedidos, [config.modelo, config.modelo_alternativo]);
});

test("rejeita respostas truncadas, texto sem JSON e falta de chave", async () => {
  respostas = [escolha("{\"resumo\":", "length")];
  await assert.rejects(perguntar("prompt"), /truncada/);
  respostas = [escolha("sem json aqui")];
  await assert.rejects(perguntar("prompt"), /não devolveu JSON/);
  delete process.env.AI_API_KEY;
  await assert.rejects(perguntar("prompt"), /Falta AI_API_KEY/);
});
