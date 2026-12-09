const fs = require("node:fs");

const gates = ["Build do site", "SAST (Semgrep + npm audit)", "DAST (OWASP ZAP baseline)", "Gate de IA (revisão de código)"];
const percentagem = (valor, total) => total ? Math.round(100 * valor / total) : 0;
function painel(jobs, url) {
  const medidas = jobs.filter(j => j.name !== "Painel de observabilidade");
  const resultado = ["# ReservaStudy · Observabilidade", "", "[Abrir execução](" + url + ")", "",
    "| Etapa | Estado | Duração |", "|---|---|---:|"];
  for (const j of medidas) {
    const segundos = j.started_at && j.completed_at && j.conclusion !== "skipped"
      ? Math.round((Date.parse(j.completed_at) - Date.parse(j.started_at)) / 1000) + " s" : "—";
    resultado.push(`| ${j.name} | ${j.conclusion || j.status} | ${segundos} |`);
  }
  const fins = gates.map(nome => medidas.find(j => j.name === nome));
  resultado.push("", "## Dependências do deploy", "");
  if (fins.every(j => j?.conclusion === "success" && j.completed_at)) {
    fins.sort((a,b) => Date.parse(b.completed_at) - Date.parse(a.completed_at));
    const espera = (Date.parse(fins[0].completed_at) - Date.parse(fins[1].completed_at)) / 1000;
    resultado.push(`Última dependência pronta: **${fins[0].name}**. Diferença para a penúltima: **${espera} s**.`);
    const inicio = Math.min(...medidas.filter(j => j.started_at && j.conclusion !== "skipped").map(j => Date.parse(j.started_at)));
    const fracao = percentagem(espera, (Date.parse(fins[0].completed_at) - inicio) / 1000);
    if (espera >= 30) resultado.push("", `⚠ A entrega ficou à espera desta etapa durante ${fracao}% do tempo até todos os gates estarem prontos. Investigar os passos e tentativas no log da etapa.`);
  } else {
    resultado.push("Dependências sem sucesso ou sem resultado: " + gates.filter((_, i) => fins[i]?.conclusion !== "success").join(", ") + ". Consultar os logs antes de publicar.");
  }
  return resultado.join("\n") + "\n";
}
if (require.main === module) {
  const dados = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  process.stdout.write(painel(dados.jobs, process.argv[3]));
}
module.exports = { painel };
