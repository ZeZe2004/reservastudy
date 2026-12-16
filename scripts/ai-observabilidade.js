// Alertas de observabilidade com IA: a IA lê o painel do CI (durações, histórico, espera do deploy)
// e explica gargalos e anomalias em termos de arquitetura. Não bloqueia o pipeline.
const fs = require("node:fs");
const path = require("node:path");
const { config, perguntar, root } = require("./ai-client.js");
const { validarObservabilidade, tabela, anotacao } = require("./ai-relatorios-core.js");

async function main() {
  const painel = JSON.parse(fs.readFileSync(process.argv[2] || path.join(root, "reports/painel.json"), "utf8"));
  const template = fs.readFileSync(path.join(root, config.observabilidade.prompt), "utf8");
  const prompt = template.replace("{{DADOS}}", JSON.stringify(painel, null, 2));
  const { json, modeloUsado } = await perguntar(prompt);
  const resultado = validarObservabilidade(json, painel.etapas.map((e) => e.nome));
  const relatorio = { data: new Date().toISOString(), commit: process.env.GITHUB_SHA || "local", configuracao: config.versao, modeloUsado, ...resultado };

  fs.mkdirSync(path.join(root, "reports"), { recursive: true });
  fs.writeFileSync(path.join(root, "reports/ai-observabilidade.json"), JSON.stringify(relatorio, null, 2));

  const resumo = [
    `## Alertas de observabilidade (IA · ${modeloUsado})`, "", resultado.resumo, "",
    resultado.alertas.length
      ? tabela(["Severidade", "Tipo", "Etapa", "Explicação", "Insight de arquitetura", "Ação"],
        resultado.alertas.map((a) => [a.severidade, a.tipo, a.etapa, a.explicacao, a.insight_arquitetural, a.acao]))
      : "Sem alertas para esta execução.",
    "", "> Gerado por IA a partir dos dados do painel; confirmar nos logs antes de agir."
  ].join("\n");
  console.log(resumo);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo + "\n");
  for (const a of resultado.alertas.filter((x) => x.severidade !== "baixa")) {
    console.log(anotacao("warning", `IA · ${a.tipo} em ${a.etapa}`, `${a.explicacao} Insight: ${a.insight_arquitetural}`));
  }
}

main().catch((erro) => {
  console.error(`::warning::Alertas de IA indisponíveis nesta execução: ${erro.message}`);
  process.exit(1);
});
