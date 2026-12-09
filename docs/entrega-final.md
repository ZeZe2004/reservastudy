# ReservaStudy — demonstração e evidências dos Sprints 4 e 5

## Guião de demonstração (5 minutos)

| Tempo | O que mostrar | Resultado a observar |
|---|---|---|
| 0:00–1:00 | Na app, escolher uma sala e uma data futura, criar uma reserva e repetir o intervalo. Depois cancelar a primeira. | Uma reserva aceite, a segunda recusada por conflito, intervalo libertado após cancelamento. |
| 1:00–2:00 | Abrir a execução de referência, da análise estática ao deploy. Abrir o job de publicação. | O site entregue identifica o commit aprovado em version.json. |
| 2:00–3:00 | Abrir o caso de divergência do gate e comparar com a execução aprovada. | Duas decisões individuais favoráveis não bastaram para publicar. Explicar a alteração da política de estabilidade. |
| 3:00–4:00 | Mostrar o painel de referência e os tempos de fim do DAST e da IA. | O gate de IA foi a última dependência durante 81 segundos. Comparar com o painel da execução mais recente. |
| 4:00–5:00 | Mostrar a alteração de shell em ci.yml e a lista de evidências no Jira. | Uma falha dos testes chega ao CI mesmo que tee tenha gravado o log. Identificar os limites do armazenamento local e da amostra de tempos. |

## Evidência técnica

- [Execução integral com deploy](https://github.com/ZeZe2004/reservastudy/actions/runs/44370821461), commit c9a796e. A página de resumo de cada nova execução apresenta o painel. O artefacto observabilidade contém a tabela e os dados de origem. Para reproduzir a medida de referência, passar o JSON dos jobs da execução e o URL ao script scripts/painel-ci.js.
- [Painel de referência](painel-referencia.md). O alerta assinala uma diferença de pelo menos 30 s entre a última e a penúltima dependências diretas do deploy. É um limiar operacional escolhido para esta demo. Inclui diferenças de arranque e espera dos runners. Não mede latência da aplicação.
- XOG-21. O shell bash explícito ativa pipefail no GitHub Actions. Antes, tee podia ocultar o código de saída dos testes. A espera pelo servidor do DAST também passa a falhar se a última tentativa de ligação falhar.
- [Ensaio de IA bloqueado](https://github.com/ZeZe2004/reservastudy/actions/runs/44365648485). O registo de XOG-16 identifica duas decisões APROVADO com 50% de concordância, abaixo dos 80% então exigidos. O modelo alternativo foi gemini-3.5-flash-lite após respostas 503/429. Resultado agregado REVISAO_HUMANA. [Artefacto original](https://github.com/ZeZe2004/reservastudy/actions/runs/44365648485/artifacts/14455754475), sujeito à retenção do GitHub.
- [Alteração e revisão](https://github.com/ZeZe2004/reservastudy/pull/1). A configuração 1.3.0 solicita gemini-3.8-flash, temperatura 0, top_p 1, até 4 000 tokens e duas execuções. Inputs, prompts, configuração e commit são identificados por hashes no relatório do gate. Divergência de decisão, modelo diferente ou concordância bloqueante inferior a 80% exige revisão. A concordância global continua disponível para inspeção. Falsos negativos partilhados pelos dois ensaios continuam possíveis. Exemplos de avisos revistos e decisões constam de [Sprint 3](sprint-3.md).

## Scrum e rotação de Product Owner

| Sprint | PO acordado | Incremento e registo disponível |
|---|---|---|
| 1 | Rafael Vicente | [Backlog e incremento](sprint-1.md). Review e retro de 29/10 com ambos presentes em XOG-10. Ação atribuída a José: fazer push diário com CI. |
| 2 | José Baptista | [Pipeline, falhas e decisões](sprint-2.md). Campo de revisão e retro por preencher no registo do sprint. |
| 3 | Rafael Vicente | [Ensaios e decisões de estabilidade](sprint-3.md). PR e CI em XOG-16. |
| 4 | José Baptista | XOG-19 a XOG-21. Painel, medição da espera e propagação de falhas no CI. |
| 5 | Rafael Vicente | XOG-18 e XOG-22 a XOG-24. Demonstração, relatório IEEE e consolidação das evidências. |

O [contrato](contrato-equipa.md) e [XOG-8](https://ubi-team-jjr.atlassian.net/browse/XOG-8) registam a rotação e a assinatura pelos dois membros. [XOG-10](https://ubi-team-jjr.atlassian.net/browse/XOG-10) comprova as cerimónias do primeiro sprint. Para completar a verificação de XOG-24, faltam atas ou registos equivalentes das reviews/retros posteriores e confirmação do exercício dos papéis. Os commits comprovam incrementos técnicos.

## Verificação do incremento

No PR desta entrega, a auditoria detetou uma dependência vulnerável. A atualização de cross-spawn de 7.0.6 para 7.1.2 eliminou o aviso e o SAST passou. A revisão por IA devolveu texto livre numa resposta à configuração 1.3.0; a versão 1.3.1 solicita um objeto JSON também no protocolo da API. A validação do conteúdo e os limiares continuam ativos. [Execução que revelou o problema de formato](https://github.com/ZeZe2004/reservastudy/actions/runs/48327343694).

Em duas execuções com JSON solicitado, a resposta começou com um objeto, mas ficou incompleta. A versão 1.3.2 alarga o orçamento de resposta para 16 384 tokens e identifica explicitamente o fim por limite de comprimento. O workflow rejeita respostas parciais.
