// Painel de observabilidade do CI: duração de cada etapa, espera entre as dependências do deploy
// e anomalias face ao histórico de execuções bem-sucedidas da main.
const fs = require("node:fs");

const GATES = ["Build (site e imagem)", "SAST (Semgrep + npm audit)", "DAST (OWASP ZAP baseline)", "Gate de IA (revisão de código)"];
const PROPRIO = "Painel de observabilidade";
// Limiares operacionais escolhidos para esta demo (documentados em docs/sprint-4.md).
const LIMIAR_ESPERA = 30;
const ANOMALIA = { fator: 1.5, minimoSegundos: 30, amostras: 3 };

function duracao(job) {
  if (!job || !job.started_at || !job.completed_at || job.conclusion === "skipped") return null;
  return Math.round((Date.parse(job.completed_at) - Date.parse(job.started_at)) / 1000);
}

function mediana(valores) {
  if (!valores.length) return null;
  const v = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(v.length / 2);
  return v.length % 2 ? v[meio] : (v[meio - 1] + v[meio]) / 2;
}

function analisar(jobs, historico = { runs: [] }) {
  const medidas = jobs.filter((j) => j.name !== PROPRIO);
  const etapas = medidas.map((j) => {
    const segundos = duracao(j);
    const anteriores = historico.runs
      .map((run) => duracao(run.jobs.find((x) => x.name === j.name && x.conclusion === "success")))
      .filter((s) => s !== null);
    const referencia = anteriores.length >= ANOMALIA.amostras ? mediana(anteriores) : null;
    const anomalia = segundos !== null && referencia !== null
      && segundos >= referencia * ANOMALIA.fator && segundos - referencia >= ANOMALIA.minimoSegundos;
    return { nome: j.name, estado: j.conclusion || j.status, segundos, mediana: referencia, amostras: anteriores.length, anomalia };
  });

  const fins = GATES.map((nome) => medidas.find((j) => j.name === nome));
  const resultado = { etapas, dependencias: null, semSucesso: [], limiares: { espera: LIMIAR_ESPERA, anomalia: ANOMALIA } };
  if (fins.every((j) => j?.conclusion === "success" && j.completed_at)) {
    const ordem = [...fins].sort((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at));
    const espera = (Date.parse(ordem[0].completed_at) - Date.parse(ordem[1].completed_at)) / 1000;
    const inicio = Math.min(...medidas.filter((j) => j.started_at && j.conclusion !== "skipped").map((j) => Date.parse(j.started_at)));
    const total = (Date.parse(ordem[0].completed_at) - inicio) / 1000;
    resultado.dependencias = {
      ultima: ordem[0].name, penultima: ordem[1].name, espera,
      fracao: total > 0 ? Math.round(100 * espera / total) : 0, alerta: espera >= LIMIAR_ESPERA
    };
  } else {
    resultado.semSucesso = GATES.filter((_, i) => fins[i]?.conclusion !== "success");
  }
  return resultado;
}

const segundosTexto = (s) => s === null ? "—" : `${s} s`;

function painel(analise, url) {
  const linhas = ["# ReservaStudy · Observabilidade", "", `[Abrir execução](${url})`, "",
    "| Etapa | Estado | Duração | Mediana na main | Anomalia |", "|---|---|---:|---:|---|"];
  for (const e of analise.etapas) {
    const referencia = e.mediana === null ? `— (${e.amostras} amostras)` : `${e.mediana} s`;
    linhas.push(`| ${e.nome} | ${e.estado} | ${segundosTexto(e.segundos)} | ${referencia} | ${e.anomalia ? "⚠ sim" : ""} |`);
  }
  linhas.push("", "## Dependências do deploy", "");
  const d = analise.dependencias;
  if (d) {
    linhas.push(`Última dependência pronta: **${d.ultima}**. Diferença para a penúltima (${d.penultima}): **${d.espera} s**.`);
    if (d.alerta) {
      linhas.push("", `⚠ A entrega ficou à espera desta etapa durante ${d.fracao}% do tempo até todos os gates estarem prontos. Investigar os passos e tentativas no log da etapa.`);
    }
  } else {
    linhas.push(`Dependências sem sucesso ou sem resultado: ${analise.semSucesso.join(", ")}. Consultar os logs antes de publicar.`);
  }
  const anomalias = analise.etapas.filter((e) => e.anomalia);
  linhas.push("", "## Anomalias de duração", "");
  linhas.push(anomalias.length
    ? anomalias.map((e) => `- **${e.nome}**: ${e.segundos} s, contra a mediana de ${e.mediana} s nas últimas ${e.amostras} execuções bem-sucedidas da main.`).join("\n")
    : `Nenhuma etapa ultrapassou ${ANOMALIA.fator}× a mediana (e pelo menos +${ANOMALIA.minimoSegundos} s).`);
  return linhas.join("\n") + "\n";
}

// Avisos que o GitHub mostra nas anotações da execução.
function avisos(analise) {
  const lista = analise.etapas.filter((e) => e.anomalia)
    .map((e) => `::warning title=Anomalia de duração::${e.nome} demorou ${e.segundos} s (mediana ${e.mediana} s).`);
  if (analise.dependencias?.alerta) {
    const d = analise.dependencias;
    lista.push(`::warning title=Gargalo do deploy::O deploy esperou ${d.espera} s por ${d.ultima} (${d.fracao}% do tempo até os gates estarem prontos).`);
  }
  return lista;
}

if (require.main === module) {
  const [etapasFicheiro, url, historicoFicheiro, saidaMd, saidaJson] = process.argv.slice(2);
  const jobs = JSON.parse(fs.readFileSync(etapasFicheiro, "utf8")).jobs;
  const historico = historicoFicheiro && fs.existsSync(historicoFicheiro)
    ? JSON.parse(fs.readFileSync(historicoFicheiro, "utf8")) : { runs: [] };
  const analise = analisar(jobs, historico);
  const markdown = painel(analise, url);
  if (saidaMd) fs.writeFileSync(saidaMd, markdown); else process.stdout.write(markdown);
  if (saidaJson) fs.writeFileSync(saidaJson, JSON.stringify({ url, ...analise }, null, 2));
  for (const aviso of avisos(analise)) console.log(aviso);
}

module.exports = { analisar, painel, avisos, mediana, GATES };
