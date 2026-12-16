// Relatório de manutenibilidade com IA: code smells e refatorações sugeridas.
// Não bloqueia o pipeline: as sugestões são revistas pela equipa antes de serem aplicadas.
const fs = require("node:fs");
const path = require("node:path");
const { config, montarPrompt, perguntar, root } = require("./ai-client.js");
const { validarManutenibilidade, tabela, anotacao } = require("./ai-relatorios-core.js");

async function main() {
  const { prompt: ficheiroPrompt, entradas } = config.manutenibilidade;
  const { json, modeloUsado } = await perguntar(montarPrompt(ficheiroPrompt, entradas));
  const resultado = validarManutenibilidade(json, entradas);
  const relatorio = { data: new Date().toISOString(), commit: process.env.GITHUB_SHA || "local", configuracao: config.versao, modeloUsado, ...resultado };

  fs.mkdirSync(path.join(root, "reports"), { recursive: true });
  fs.writeFileSync(path.join(root, "reports/ai-manutenibilidade.json"), JSON.stringify(relatorio, null, 2));

  const resumo = [
    `### Code smells e refatoração (IA · ${modeloUsado})`, "", resultado.resumo, "",
    tabela(["Severidade", "Local", "Smell", "Refatoração", "Descrição"],
      resultado.smells.map((s) => [s.severidade, `${s.ficheiro}:${s.linha}`, s.smell, s.refatoracao, s.descricao])),
    "", "> Sugestões da IA: rever antes de aplicar. O código proposto está em reports/ai-manutenibilidade.json."
  ].join("\n");
  console.log(resumo);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo + "\n");
  for (const s of resultado.smells.filter((x) => x.severidade !== "baixa")) {
    console.log(anotacao("notice", `${s.smell} (${s.ficheiro}:${s.linha})`, `${s.refatoracao}: ${s.descricao}`));
  }
}

main().catch((erro) => {
  console.error(`::warning::Relatório de manutenibilidade indisponível: ${erro.message}`);
  process.exit(1);
});
