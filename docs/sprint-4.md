# Sprint 4 — Observabilidade do pipeline

**Product Owner deste sprint:** José Baptista  
**Jira:** [XOG-19](https://ubi-team-jjr.atlassian.net/browse/XOG-19), [XOG-20](https://ubi-team-jjr.atlassian.net/browse/XOG-20), [XOG-21](https://ubi-team-jjr.atlassian.net/browse/XOG-21)  
**Objetivo:** tornar visível onde o pipeline perde tempo antes da entrega e garantir que qualquer falha chega ao CI.

## Entregas

| Issue | O que foi feito | Evidência |
|---|---|---|
| XOG-19 e XOG-20 — Painel e medição da espera | Cada execução publica no resumo do GitHub Actions a duração e o estado de cada etapa e identifica a última dependência do deploy. Se a diferença para a penúltima for de pelo menos 30 s, o painel emite um alerta. Os dados de origem ficam no artefacto `observabilidade`. | Job *Painel de observabilidade* em `.github/workflows/ci.yml`, `scripts/painel-ci.js`, [painel de referência](painel-referencia.md) |
| XOG-21 — Propagação de falhas | O workflow usa `bash` com `pipefail`, por isso uma falha dos testes já não é escondida pelo `tee`. A espera pelo servidor do DAST falha se a última tentativa falhar. O gate de IA passou a exigir JSON no protocolo da API e a rejeitar respostas truncadas. | `ci.yml`, `scripts/ai-client.js`, `ai-gate/config.json` (1.3.1 e 1.3.2) |

## Resultado de referência

Na [execução de referência](https://github.com/ZeZe2004/reservastudy/actions/runs/44370821461) (commit `c9a796e`), o gate de IA durou 158 s e foi a última dependência do deploy: o DAST terminou 81 s antes. A entrega esteve parada à espera da IA durante 45% do tempo até todos os gates estarem prontos. Acelerar o build (8 s) teria um impacto quase nulo; o caminho crítico é o fornecedor de IA.

## Architectural Feedback (P1)

A numeração continua a do [Sprint 2](sprint-2.md).

| ID | Origem | O que aconteceu | Decisão de arquitetura exposta | Correção estrutural |
|---|---|---|---|---|
| AF-5 | Testes (CI) | `npm run test:ci \| tee` terminava com sucesso mesmo com testes a falhar. | Contrato entre passos do pipeline: o código de saída avaliado era o do `tee`, não o do processo testado. | `shell: bash` em todo o workflow (o GitHub Actions ativa `pipefail`). |
| AF-6 | DAST | A espera pelo servidor podia esgotar as tentativas sem falhar o passo. | Dependência implícita entre o servidor e o ZAP, sem verificação de prontidão. | `curl --fail --retry-connrefused`; o passo falha se o servidor não responder. |
| AF-7 | SAST (`npm audit`) | `cross-spawn` 7.0.6 com vulnerabilidade alta. | Dependência transitiva das ferramentas de desenvolvimento. | Atualização para 7.1.2; o limiar *high* mantém-se. |
| AF-8 | Gate de IA | Com a configuração 1.3.0, o modelo devolveu texto livre e o gate falhou ([execução](https://github.com/ZeZe2004/reservastudy/actions/runs/48327343694)). | O contrato de interface com o fornecedor de IA dependia apenas do texto do prompt. | 1.3.1 pede `response_format: json_object` e mantém a validação do conteúdo. |
| AF-9 | Gate de IA | Em duas execuções o JSON chegou incompleto. | O orçamento de tokens cortava a resposta sem o sinalizar. | 1.3.2 sobe para 16 384 tokens e rejeita `finish_reason = length`. |
| AF-10 | Observabilidade | O gate de IA foi a última dependência do deploy durante 81 s (45%). | Um fornecedor externo está no caminho crítico da entrega. | Alerta no painel; no Sprint 5 o painel passa a comparar com o histórico e a IA explica os alertas. |

## Reprodutibilidade (P2)

| Versão | Mudança | Motivo |
|---|---|---|
| 1.3.0 | Gemini `gemini-3.8-flash`, temperatura 0, top_p 1, 2 execuções, concordância bloqueante ≥ 80%. | Configuração estável de referência. |
| 1.3.1 | `response_format: json_object`. | AF-8: resposta em texto livre. |
| 1.3.2 | `max_tokens` 16 384 e deteção de truncagem. | AF-9: respostas incompletas. |

Cada relatório do gate (`reports/ai-gate.json`) guarda os hashes SHA-256 da configuração, do prompt e do código analisado, o modelo que respondeu em cada execução e as duas decisões.

## Revisão e retrospetiva

A revisão e a retrospetiva do Sprint 4 estão registadas no Jira.
