// Validação das respostas da IA para os relatórios não bloqueantes:
// manutenibilidade (code smells e refatoração) e observabilidade (alertas do pipeline).
const SEVERIDADES = ["baixa", "media", "alta"];
const TIPOS_ALERTA = ["gargalo", "anomalia", "dependencia", "falha"];

function texto(valor, campo, maximo = 600) {
  if (typeof valor !== "string" || !valor.trim()) throw new Error(`Campo "${campo}" em falta ou vazio`);
  return valor.trim().slice(0, maximo);
}

function objeto(json, lista) {
  if (!json || typeof json !== "object" || !Array.isArray(json[lista])) {
    throw new Error(`A resposta não tem a lista "${lista}"`);
  }
}

function validarManutenibilidade(json, entradas) {
  objeto(json, "smells");
  const vistos = new Set();
  const smells = json.smells.map((s, i) => {
    const onde = `smell ${i + 1}`;
    if (!entradas.includes(s.ficheiro)) throw new Error(`${onde}: ficheiro não analisado (${s.ficheiro})`);
    if (!Number.isInteger(s.linha) || s.linha < 1) throw new Error(`${onde}: linha inválida`);
    if (!SEVERIDADES.includes(s.severidade)) throw new Error(`${onde}: severidade inválida (${s.severidade})`);
    const item = {
      ficheiro: s.ficheiro, linha: s.linha, severidade: s.severidade,
      smell: texto(s.smell, `${onde}.smell`, 80),
      descricao: texto(s.descricao, `${onde}.descricao`),
      refatoracao: texto(s.refatoracao, `${onde}.refatoracao`, 120),
      sugestao: texto(s.sugestao, `${onde}.sugestao`, 1500)
    };
    const chave = `${item.ficheiro}|${item.linha}|${item.smell}`;
    if (vistos.has(chave)) throw new Error(`${onde}: repetido`);
    vistos.add(chave);
    return item;
  });
  return { resumo: texto(json.resumo, "resumo"), smells };
}

function validarObservabilidade(json, etapas) {
  objeto(json, "alertas");
  const alertas = json.alertas.map((a, i) => {
    const onde = `alerta ${i + 1}`;
    if (!TIPOS_ALERTA.includes(a.tipo)) throw new Error(`${onde}: tipo inválido (${a.tipo})`);
    if (!SEVERIDADES.includes(a.severidade)) throw new Error(`${onde}: severidade inválida (${a.severidade})`);
    if (!etapas.includes(a.etapa)) throw new Error(`${onde}: etapa inexistente (${a.etapa})`);
    return {
      tipo: a.tipo, etapa: a.etapa, severidade: a.severidade,
      explicacao: texto(a.explicacao, `${onde}.explicacao`),
      insight_arquitetural: texto(a.insight_arquitetural, `${onde}.insight_arquitetural`),
      acao: texto(a.acao, `${onde}.acao`)
    };
  });
  return { resumo: texto(json.resumo, "resumo"), alertas };
}

const celula = (valor) => String(valor).replace(/\|/g, "/").replace(/[\r\n]+/g, " ");

function tabela(cabecalho, linhas) {
  return [`| ${cabecalho.join(" | ")} |`, `|${cabecalho.map(() => "---").join("|")}|`,
    ...linhas.map((l) => `| ${l.map(celula).join(" | ")} |`)].join("\n");
}

// Mensagem de anotação do GitHub Actions (::warning::), com os caracteres especiais escapados.
function anotacao(nivel, titulo, mensagem) {
  const escapar = (t) => String(t).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  return `::${nivel} title=${escapar(titulo).replace(/[:,]/g, " ")}::${escapar(mensagem)}`;
}

module.exports = { validarManutenibilidade, validarObservabilidade, tabela, anotacao, SEVERIDADES, TIPOS_ALERTA };
