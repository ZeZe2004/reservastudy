# ReservaStudy — entrega final e guião de demonstração

## Onde está cada coisa

| Para mostrar | Onde | Como |
|---|---|---|
| Aplicação a funcionar | `ABRIR_DEMO.cmd` | Arranca o servidor local com a base de demonstração e abre o navegador. A janela mostra o email e a palavra-passe de administração desta sessão. |
| Testes | `CORRER_TESTES.cmd` (ou `npm test`) e a pasta `tests/` | Corre os 64 testes e mostra a cobertura. No GitHub: job *Testes e cobertura* e artefacto `relatorio-testes`. |
| Base de dados | `VER_BASE_DE_DADOS.cmd` (ou `npm run bd`); esquema em `server/store.js`; ficheiro `data/demonstracao.sqlite` | Mostra as tabelas, os utilizadores (sem palavras-passe), as sessões ativas e as reservas. |
| Ligação ao GitHub e arranque do pipeline | [github.com/ZeZe2004/reservastudy](https://github.com/ZeZe2004/reservastudy) → *Actions* | Um `git push` (ou *Run workflow*) inicia o CI/CD em segundos. |
| Pipelines | `.github/workflows/ci.yml`, `rollback.yml`, `ai-testes.yml` | *Actions → CI/CD* → abrir uma execução → grafo dos jobs. |
| Gates de segurança | Jobs *SAST* e *DAST*; `.zap/rules.tsv`, `scripts/check-semgrep.js`, `scripts/check-zap.js` | Resumo da execução e artefactos `relatorio-sast` e `relatorio-dast`. |
| IA | `ai-gate/` (configuração e prompts); jobs *Gate de IA*, *Code smells e refatoração (IA)* e *Painel de observabilidade* | Resumo da execução e artefactos `relatorio-ai-gate`, `relatorio-manutenibilidade` e `observabilidade`. |
| Imagem entregue | *Packages* do repositório (`ghcr.io/zeze2004/reservastudy`) | `docker run -p 3000:3000 ghcr.io/zeze2004/reservastudy:latest` |
| Scrum e Product Owner | Jira, [contrato](contrato-equipa.md) e documentos dos sprints [1](sprint-1.md), [2](sprint-2.md), [3](sprint-3.md), [4](sprint-4.md), [5](sprint-5.md) | — |

## Guião de demonstração (cerca de 8 minutos)

| Tempo | O que mostrar | Resultado a observar |
|---|---|---|
| 0:00–1:30 | `ABRIR_DEMO.cmd`. Criar uma conta de estudante, reservar uma sala, tentar o mesmo intervalo noutra conta e cancelar a primeira reserva. Entrar como administração e mostrar o painel e a exportação CSV. | Reserva aceite, conflito recusado, intervalo libertado, gestão pela administração. |
| 1:30–2:30 | `VER_BASE_DE_DADOS.cmd` com a demo aberta. | As reservas acabadas de criar estão na base SQLite; as palavras-passe e as sessões só existem como hash. |
| 2:30–3:30 | `CORRER_TESTES.cmd`. | 64 testes a passar, incluindo a API real com uma base de dados temporária, e a tabela de cobertura. |
| 3:30–5:00 | Fazer um `git push` (ver abaixo) e abrir *Actions*. | A execução *CI/CD* aparece logo; os jobs arrancam em paralelo segundo as dependências. |
| 5:00–6:30 | Abrir a [execução #50](https://github.com/ZeZe2004/reservastudy/actions/runs/49842691227) da `main`: resumo do gate de IA (duas execuções e decisão), code smells sugeridos, DAST e SAST. | A IA aprova ou bloqueia com base em limiares versionados; as sugestões de refatoração não bloqueiam. |
| 6:30–8:00 | Na mesma execução, o job *Deploy* e o *Painel de observabilidade*; os alertas da IA estão na [execução #48](https://github.com/ZeZe2004/reservastudy/actions/runs/49836259792). Abrir *Packages*. | A imagem publicada confirma o commit e a base de dados; o painel mostra o gargalo, as anomalias e os alertas da IA. Falar do rollback. |

O pipeline completo demora vários minutos (o gate de IA é a etapa mais longa). Na apresentação, mostra-se o arranque ao vivo e os resultados numa execução já concluída.

### Fazer o push na demonstração

Na pasta do projeto, num terminal:

```powershell
git switch -c demo/apresentacao
```

```powershell
Add-Content README.md "`nDemonstração: $(Get-Date -Format 'dd/MM/yyyy HH:mm')"
```

```powershell
git commit -am "Demonstração: alteração feita na apresentação"
```

```powershell
git push -u origin demo/apresentacao
```

Num branch que não é a `main` corre tudo exceto o deploy. Sem alterar código: *Actions → CI/CD → Run workflow*.

## Evidência técnica

- [Execução da entrega com deploy no GHCR](https://github.com/ZeZe2004/reservastudy/actions/runs/49842691227) (#50): todos os gates verdes, imagem publicada e verificada depois de descarregada.
- [Execução com alertas de IA do painel](https://github.com/ZeZe2004/reservastudy/actions/runs/49836259792) (#48): gargalo do gate de IA, anomalia do DAST e cinco sugestões de refatoração.
- [Execução de referência com deploy](https://github.com/ZeZe2004/reservastudy/actions/runs/44370821461), commit `c9a796e`: o gate de IA foi a última dependência do deploy durante 81 s ([painel](painel-referencia.md)).
- [Ensaio de IA bloqueado](https://github.com/ZeZe2004/reservastudy/actions/runs/44365648485): duas decisões APROVADO com 50% de concordância, abaixo dos 80% exigidos, depois de o modelo alternativo responder a erros 503/429. Resultado: REVISAO_HUMANA.
- [Revisão da política de estabilidade](https://github.com/ZeZe2004/reservastudy/pull/1): diferenças em avisos informativos não bloqueiam; divergência de decisão, modelo diferente ou concordância bloqueante abaixo de 80% exigem revisão humana.
- Configurações 1.3.1 e 1.3.2 do gate (JSON obrigatório e deteção de truncagem): ver [Sprint 4](sprint-4.md).
- Servidor, base de dados, imagem Docker, DAST contra a aplicação real, deploy no GHCR, code smells e alertas com IA: ver [Sprint 5](sprint-5.md).

## Scrum e rotação de Product Owner

| Sprint | Product Owner | Incremento |
|---|---|---|
| 1 | Rafael Vicente | [Protótipo, regras e CI inicial](sprint-1.md) |
| 2 | José Baptista | [Pipeline CI/CD com SAST, DAST e deploy](sprint-2.md) |
| 3 | Rafael Vicente | [Gate de IA e reprodutibilidade](sprint-3.md) |
| 4 | José Baptista | [Observabilidade e propagação de falhas](sprint-4.md) |
| 5 | Rafael Vicente | [Servidor, base de dados, contentor e IA na operação](sprint-5.md) |

A rotação está no [contrato de equipa](contrato-equipa.md) e em [XOG-8](https://ubi-team-jjr.atlassian.net/browse/XOG-8). O planeamento, os dailies, as revisões e as retrospetivas de cada sprint estão registados no Jira.
