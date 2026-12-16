"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { analisar, painel, avisos, mediana, GATES } = require("../scripts/painel-ci.js");

const base = Date.parse("2099-01-01T10:00:00Z");
const job = (name, inicio, fim, conclusion = "success") => ({
  name, conclusion, status: "completed",
  started_at: new Date(base + inicio * 1000).toISOString(),
  completed_at: new Date(base + fim * 1000).toISOString()
});
const jobsAtuais = () => [
  job("Análise estática (ESLint)", 0, 10),
  job("Testes e cobertura", 0, 20),
  job(GATES[0], 20, 60),
  job(GATES[1], 0, 25),
  job(GATES[2], 60, 120),
  job(GATES[3], 20, 200),
  job("Deploy (imagem no GitHub Container Registry)", 200, 230),
  job("Painel de observabilidade", 230, 240)
];
const historico = { runs: [40, 50, 60].map((s, i) => ({ id: i, jobs: [job(GATES[3], 0, s), job(GATES[2], 0, 60)] })) };

test("mediana de listas pares, ímpares e vazias", () => {
  assert.equal(mediana([]), null);
  assert.equal(mediana([3, 1, 2]), 2);
  assert.equal(mediana([4, 1, 3, 2]), 2.5);
});

test("identifica a última dependência do deploy e o tempo de espera", () => {
  const analise = analisar(jobsAtuais());
  assert.equal(analise.etapas.length, 7, "o próprio painel não é medido");
  assert.deepEqual(analise.dependencias, {
    ultima: GATES[3], penultima: GATES[2], espera: 80, fracao: 40, alerta: true
  });
  assert.match(painel(analise, "https://exemplo/run"), /Última dependência pronta: \*\*Gate de IA/);
  assert.equal(avisos(analise).length, 1);
});

test("deteta anomalias face à mediana da main só com amostras suficientes", () => {
  const analise = analisar(jobsAtuais(), historico);
  const gate = analise.etapas.find((e) => e.nome === GATES[3]);
  assert.equal(gate.mediana, 50);
  assert.equal(gate.anomalia, true);
  assert.equal(analise.etapas.find((e) => e.nome === GATES[2]).anomalia, false);
  assert.equal(analise.etapas.find((e) => e.nome === GATES[0]).mediana, null);
  assert.match(painel(analise, "u"), /Gate de IA \(revisão de código\)\*\*: 180 s, contra a mediana de 50 s/);
  assert.ok(avisos(analise).some((a) => a.startsWith("::warning title=Anomalia de duração::Gate de IA")));
  const poucas = analisar(jobsAtuais(), { runs: historico.runs.slice(0, 2) });
  assert.equal(poucas.etapas.find((e) => e.nome === GATES[3]).anomalia, false);
});

test("sinaliza dependências falhadas ou omitidas sem calcular a espera", () => {
  const jobs = jobsAtuais().map((j) => j.name === GATES[2] ? { ...j, conclusion: "failure" } : j)
    .filter((j) => j.name !== GATES[1]);
  const analise = analisar(jobs);
  assert.equal(analise.dependencias, null);
  assert.deepEqual(analise.semSucesso, [GATES[1], GATES[2]]);
  assert.match(painel(analise, "u"), /Dependências sem sucesso ou sem resultado: SAST/);
  assert.deepEqual(avisos(analise), []);
});

test("etapas omitidas não contam para a duração nem para o início", () => {
  const jobs = [...jobsAtuais(), { name: "Opcional", conclusion: "skipped", status: "completed", started_at: null, completed_at: null }];
  const analise = analisar(jobs);
  assert.equal(analise.etapas.find((e) => e.nome === "Opcional").segundos, null);
  assert.match(painel(analise, "u"), /\| Opcional \| skipped \| — \|/);
  assert.match(painel(analisar(jobsAtuais().map((j) => ({ ...j, completed_at: j.started_at })))), /Nenhuma etapa ultrapassou/);
});
