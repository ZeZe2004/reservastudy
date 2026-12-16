// Confirma que uma instância da ReservaStudy está pronta e corresponde ao commit esperado.
// Uso: node scripts/verificar-saude.js <url-base> <commit> [tentativas]
const [base, commit, tentativasArg] = process.argv.slice(2);
const tentativas = Number(tentativasArg || 30);

if (!base || !commit) {
  console.error("Uso: node scripts/verificar-saude.js <url-base> <commit> [tentativas]");
  process.exit(2);
}

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  let ultimo = "sem resposta";
  for (let i = 1; i <= tentativas; i += 1) {
    try {
      const resposta = await fetch(new URL("/api/health", base), { signal: AbortSignal.timeout(5000) });
      const dados = await resposta.json();
      if (resposta.ok && dados.estado === "ok" && dados.baseDados === "ok" && dados.commit === commit) {
        console.log(`Instância pronta: versão ${dados.versao}, commit ${dados.commit}, base de dados ${dados.baseDados}.`);
        return;
      }
      ultimo = `HTTP ${resposta.status} ${JSON.stringify(dados)}`;
      if (resposta.ok && dados.commit !== commit) break;
    } catch (erro) {
      ultimo = erro.message;
    }
    await esperar(2000);
  }
  console.error(`::error::A instância não confirmou o commit ${commit}: ${ultimo}`);
  process.exit(1);
}

main();
