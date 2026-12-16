"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { validarManutenibilidade, validarObservabilidade, tabela, anotacao } = require("../scripts/ai-relatorios-core.js");

const entradas = ["server/app.js", "src/app.js"];
const smell = (extra = {}) => ({ ficheiro: "server/app.js", linha: 72, severidade: "media", smell: "Long Method",
  descricao: "handle trata todas as rotas", refatoracao: "Extract Method", sugestao: "function rotaSessao() {}", ...extra });
const etapas = ["Gate de IA (revisão de código)", "DAST (OWASP ZAP baseline)"];
const alerta = (extra = {}) => ({ tipo: "gargalo", etapa: etapas[0], severidade: "alta", explicacao: "O deploy esperou 80 s.",
  insight_arquitetural: "Acoplamento a um fornecedor externo no caminho crítico.", acao: "Executar em paralelo com cache.", ...extra });

test("aceita e normaliza o relatório de manutenibilidade", () => {
  const r = validarManutenibilidade({ resumo: " Código legível ", smells: [smell({ smell: "  Long Method " })] }, entradas);
  assert.equal(r.resumo, "Código legível");
  assert.equal(r.smells[0].smell, "Long Method");
  assert.deepEqual(validarManutenibilidade({ resumo: "ok", smells: [] }, entradas).smells, []);
});

test("rejeita smells inválidos ou repetidos", () => {
  assert.throws(() => validarManutenibilidade({ resumo: "x" }, entradas), /lista "smells"/);
  assert.throws(() => validarManutenibilidade(null, entradas), /lista "smells"/);
  for (const errado of [smell({ ficheiro: "outro.js" }), smell({ linha: 0 }), smell({ linha: 1.5 }),
    smell({ severidade: "critica" }), smell({ descricao: " " }), smell({ refatoracao: 3 })]) {
    assert.throws(() => validarManutenibilidade({ resumo: "x", smells: [errado] }, entradas));
  }
  assert.throws(() => validarManutenibilidade({ resumo: "x", smells: [smell(), smell()] }, entradas), /repetido/);
  assert.throws(() => validarManutenibilidade({ resumo: "", smells: [] }, entradas), /resumo/);
});

test("aceita alertas de observabilidade sobre etapas existentes", () => {
  const r = validarObservabilidade({ resumo: "Gate de IA é o gargalo.", alertas: [alerta()] }, etapas);
  assert.equal(r.alertas[0].etapa, etapas[0]);
  assert.equal(r.alertas[0].insight_arquitetural, "Acoplamento a um fornecedor externo no caminho crítico.");
});

test("rejeita alertas com tipo, severidade ou etapa desconhecidos", () => {
  assert.throws(() => validarObservabilidade({ resumo: "x", alertas: "nada" }, etapas), /lista "alertas"/);
  assert.throws(() => validarObservabilidade({ resumo: "x", alertas: [alerta({ tipo: "lento" })] }, etapas), /tipo inválido/);
  assert.throws(() => validarObservabilidade({ resumo: "x", alertas: [alerta({ severidade: "urgente" })] }, etapas), /severidade/);
  assert.throws(() => validarObservabilidade({ resumo: "x", alertas: [alerta({ etapa: "Inventada" })] }, etapas), /etapa inexistente/);
  assert.throws(() => validarObservabilidade({ resumo: "x", alertas: [alerta({ acao: "" })] }, etapas), /acao/);
});

test("tabelas e anotações escapam caracteres especiais", () => {
  assert.equal(tabela(["A", "B"], [["x|y", "1\n2"]]), "| A | B |\n|---|---|\n| x/y | 1 2 |");
  assert.equal(anotacao("warning", "IA: gargalo, deploy", "50%\nlinha"), "::warning title=IA  gargalo  deploy::50%25%0Alinha");
});
