# Sprint 5 — Aplicação partilhada, entrega em contentor e IA na operação

**Product Owner deste sprint:** Rafael Vicente  
**Jira:** [XOG-18](https://ubi-team-jjr.atlassian.net/browse/XOG-18), [XOG-22](https://ubi-team-jjr.atlassian.net/browse/XOG-22), [XOG-23](https://ubi-team-jjr.atlassian.net/browse/XOG-23), [XOG-24](https://ubi-team-jjr.atlassian.net/browse/XOG-24)  
**Objetivo:** passar de um protótipo local para uma aplicação com reservas partilhadas, contas e administração, entregue como imagem testada, com IA a apoiar a qualidade do código e a operação do pipeline.

## Arquitetura

```
Navegador                         Servidor (Node.js 22, server/app.js)          Base de dados
index.html + src/app.js  ──JSON──▶ /api/register, /api/login, /api/session  ──▶ SQLite (server/store.js)
src/booking-domain.js             /api/bookings (+ edit/cancel/restore/delete)    users · sessions · bookings
src/admin-domain.js               /api/health
        └──── regras de reserva partilhadas (booking-domain.js) ────┘
```

**Estilo:** monólito modular cliente-servidor em camadas. A interface corre no navegador, a API e as regras no servidor e a persistência numa base SQLite embutida. As regras de reserva (`booking-domain.js`) são o mesmo módulo no cliente (validação imediata) e no servidor (validação definitiva).

**Porquê:**
- **Reservas partilhadas e sem conflitos:** o servidor volta a validar cada pedido dentro de uma transação `BEGIN IMMEDIATE`, por isso dois estudantes não conseguem reservar o mesmo intervalo.
- **Sem infraestrutura extra:** o SQLite vem com o Node.js 22 (`node:sqlite`). Não há servidor de base de dados nem dependências de produção, e a aplicação inteira cabe numa imagem pequena.
- **Proporcional à equipa:** com duas pessoas e um domínio pequeno, um monólito modular tem um custo de operação muito menor do que serviços separados.
- **Evolução preparada:** o domínio já estava isolado desde o [Sprint 1](sprint-1.md), por isso passou para o servidor sem ser reescrito.

**Alternativas consideradas:**

| Alternativa | Vantagem | Porque não |
|---|---|---|
| Manter o site estático com `localStorage` | Nenhum servidor | Cada navegador tinha a sua agenda: não há reservas partilhadas nem controlo de acesso. |
| Microsserviços (contas, reservas) | Escala e deploy independentes | Complexidade desproporcional; a consistência das reservas exigiria coordenação entre serviços. |
| Backend-as-a-Service (por exemplo Firebase) | Sem servidor próprio | As regras de conflito ficariam espalhadas pelo cliente e por regras do fornecedor, e cria-se uma dependência externa. |
| PostgreSQL | Concorrência entre várias instâncias | Exige um servidor de base de dados. É a evolução natural se a aplicação precisar de várias instâncias. |

**Limites conhecidos:**
- Funciona como instância única: o SQLite e o limite de tentativas de login vivem num só processo.
- Em produção precisa de um proxy com HTTPS à frente do contentor.

## Base de dados

| Tabela | Conteúdo | Proteção |
|---|---|---|
| `users` | nome, email, perfil (`student` ou `admin`) | Palavra-passe guardada com scrypt e sal aleatório |
| `sessions` | sessão de cada utilizador e validade (8 h) | Só o hash SHA-256 do token; cookie HttpOnly e SameSite=Strict |
| `bookings` | sala, data, início, fim, estado (`booked` ou `cancelled`) | Cada estudante só vê os dados pessoais das suas reservas |

- **Ficheiro:** `data/reservastudy.sqlite` (ou `data/demonstracao.sqlite` na demonstração). No contentor fica em `/data`, num volume.
- **Esquema:** `server/store.js`.
- **Consultar o conteúdo:** `VER_BASE_DE_DADOS.cmd` ou `npm run bd`.

## Pipeline

```
push / pull request
 ├─ Análise estática (ESLint) ─┐
 ├─ Testes e cobertura ────────┼─ Build (site e imagem Docker) ── DAST (ZAP contra a imagem) ─┐
 │                             ├─ Gate de IA (2 execuções) ───────────────────────────────────┤
 │                             └─ Code smells e refatoração (IA, não bloqueante)               │
 └─ SAST (Semgrep + npm audit) ───────────────────────────────────────────────────────────────┴─ Deploy no GHCR (só main)
 Painel de observabilidade + alertas de IA (no fim de todas as execuções)
```

| Etapa | Falha o pipeline se… |
|---|---|
| ESLint | houver 1 erro ou 1 aviso (inclui `server/`) |
| Testes | algum dos 64 testes falhar, ou a cobertura ficar abaixo de 80% das linhas, 80% das funções ou 70% dos ramos |
| Build | faltar um ficheiro do site ou a imagem Docker não construir |
| npm audit / Semgrep | houver dependência *high* ou *critical* / 1 resultado ERROR |
| DAST | a imagem não arrancar com a base de dados, houver 1 alerta de risco alto ou disparar uma regra FAIL de `.zap/rules.tsv` |
| Gate de IA | houver alerta crítico ou alto com confiança ≥ 0,7, mais de 5 médios, ou as duas execuções divergirem |
| Deploy | a imagem descarregada do registo não confirmar o commit testado e o acesso à base de dados em `/api/health` |

**Construir uma vez, entregar o mesmo artefacto:** o build gera a imagem uma única vez. O DAST testa essa imagem e o deploy publica exatamente essa imagem em `ghcr.io/zeze2004/reservastudy`, com duas tags: o SHA do commit e `latest`. Depois de publicar, o deploy descarrega a imagem do registo, arranca-a e confirma a versão.

**Rollback:** *Actions → Rollback → Run workflow* com o SHA completo de um commit anterior. A tag `latest` volta a apontar para essa imagem, que é arrancada e verificada.

## IA no pipeline

| Uso | Onde | Bloqueia? |
|---|---|---|
| Revisão de código (segurança, correção, robustez), 2 execuções comparadas | job *Gate de IA* | Sim |
| Code smells e refatorações sugeridas | job *Code smells e refatoração (IA)* | Não: as sugestões são revistas pela equipa |
| Sugestão de testes | workflow manual *Sugerir testes com IA* | Não |
| Alertas de observabilidade: a IA explica gargalos e anomalias em termos de arquitetura | job *Painel de observabilidade* | Não |

O painel deteta anomalias sem IA: uma etapa é anómala quando demora pelo menos 1,5× a mediana das últimas execuções bem-sucedidas da `main` (e +30 s), com um mínimo de 3 amostras. A IA recebe esses números e devolve alertas com o insight de arquitetura e a ação sugerida, que aparecem nas anotações da execução.

## Reprodutibilidade (P2): configuração 1.4.0

| Mudança | Motivo |
|---|---|
| O gate passa a analisar também `server/app.js`, `server/store.js` e `src/admin-domain.js` | AF-12 |
| O prompt de revisão descreve a arquitetura atual (servidor, SQLite, sessões, perfis) | AF-12 |
| `timeout_segundos` passa de 90 para 180 | Mais código analisado por pedido |
| Novos prompts versionados: `prompt-manutenibilidade.md` e `prompt-observabilidade.md` | Novos usos de IA, com a mesma configuração de modelo e parâmetros |

O modelo, a temperatura, as duas execuções e os limiares de decisão e de concordância não mudaram.

## Architectural Feedback (P1)

| ID | Origem | O que aconteceu | Decisão de arquitetura exposta | Correção estrutural |
|---|---|---|---|---|
| AF-11 | Deploy | Com o servidor, a página publicada no GitHub Pages deixaria de funcionar, porque chama `/api`. A verificação do deploy (só `version.json`) teria aprovado a publicação na mesma. | O alojamento estático do Sprint 1 é incompatível com estado partilhado, e a verificação do deploy não testava a aplicação. | Deploy de uma imagem Docker no GHCR, verificada em `/api/health` (commit e base de dados) depois de descarregada do registo. |
| AF-12 | Gate de IA | O prompt descrevia uma "aplicação estática com localStorage" e o gate só lia dois ficheiros do cliente. | A configuração do gate não acompanhou a mudança de arquitetura (contrato entre o gate e o sistema). | Configuração 1.4.0 com o servidor nas entradas e o prompt atualizado. |
| AF-13 | DAST | O ZAP analisava um servidor de ficheiros Python, não a aplicação. | O teste dinâmico estava acoplado ao alojamento antigo. | O DAST arranca a imagem do build e analisa o servidor, a API e os cabeçalhos reais. |
| AF-14 | Gate de IA | Com a configuração 1.4.0, o fornecedor respondeu 200 sem conteúdo e o gate terminou com um erro de programa ([execução #45](https://github.com/ZeZe2004/reservastudy/actions/runs/49833266548)). | O cliente assumia que uma resposta 200 trazia sempre texto: o contrato com o fornecedor não cobria respostas vazias. | A resposta vazia conta como falha temporária (nova tentativa e, se persistir, modelo alternativo); o log regista o motivo de fim e os tokens; 5 testes com a API simulada. |
| AF-15 | Deploy | Na [execução #49](https://github.com/ZeZe2004/reservastudy/actions/runs/49838726626), a primeira publicação no GHCR deixou a imagem sem tag e o deploy falhou; a versão anterior não foi afetada. | "Construir uma vez e publicar o mesmo artefacto" assume que o ficheiro da imagem guarda tudo o que o registo exige. Causa provável: as atestações de proveniência que o build gera por omissão não sobrevivem ao guardar e carregar a imagem. | Imagem construída sem atestações (`--provenance=false --sbom=false`) e log do deploy com a versão do Docker e o identificador da imagem. A [execução #50](https://github.com/ZeZe2004/reservastudy/actions/runs/49842691227) publicou e verificou a imagem. |
| AF-2, AF-3, AF-4 | — | Fechados. | — | O servidor envia CSP com `frame-ancestors 'none'`, `nosniff` e `no-store`; as actions estão fixadas por SHA em versões com Node 24; a imagem do ZAP e a base `node:22-slim` estão fixadas por digest. |

## Testes

| Ficheiro | Testes | O que cobre |
|---|---:|---|
| `tests/booking-domain.test.js` | 7 | Regras de reserva |
| `tests/booking-ai-assisted.test.js` | 10 | Casos-limite sugeridos pela IA e revistos |
| `tests/admin-domain.test.js` | 5 | Filtros, estatísticas, edição, reativação, CSV seguro |
| `tests/server-api.test.js` | 13 | API real com SQLite temporário: contas, login, sessões, permissões, conflitos, administração, pedidos malformados, limite de tentativas, saúde |
| `tests/ai-gate.test.js` | 14 | Validação, decisão e reprodutibilidade do gate |
| `tests/painel-ci.test.js` | 5 | Espera do deploy, anomalias face ao histórico, falhas |
| `tests/ai-relatorios.test.js` | 5 | Validação das respostas de IA de manutenibilidade e observabilidade |
| `tests/ai-client.test.js` | 5 | Cliente de IA com a API simulada: novas tentativas, resposta vazia, modelo alternativo, truncagem |

Cobertura local: 96% das linhas, 94% dos ramos e 98% das funções nos módulos medidos.

## Resultados no GitHub

| Execução | Resultado |
|---|---|
| [#45](https://github.com/ZeZe2004/reservastudy/actions/runs/49833266548) | Primeira execução com o servidor. Lint, testes, SAST, build e DAST passaram; o gate de IA falhou com uma resposta vazia do fornecedor (AF-14) e o deploy não correu. |
| [#48](https://github.com/ZeZe2004/reservastudy/actions/runs/49836259792) | Tudo verde em 7 min 49 s. Gate de IA APROVADO nas duas execuções (o job só passa com decisão estável). |
| [#49](https://github.com/ZeZe2004/reservastudy/actions/runs/49838726626) | Primeira execução na `main`. Tudo passou até ao deploy, que falhou ao publicar a imagem (AF-15). |
| [#50](https://github.com/ZeZe2004/reservastudy/actions/runs/49842691227) | Tudo verde em 12 min 55 s, incluindo o deploy: imagem publicada no GHCR como `latest` e com o commit, e verificada depois de descarregada do registo. O gate de IA demorou 7 min 30 s e o deploy esperou 359 s só por ele (77% do tempo até os gates ficarem prontos). Os alertas de IA do painel ficaram indisponíveis por um erro 503 do fornecedor, sem bloquear. |

Na execução #48:

- **Code smells (IA):** cinco sugestões, nenhuma bloqueante. Quatro *Long Method* (o tratamento de autenticação e a função de reservas em `server/app.js`, `getStats` em `src/admin-domain.js` e `submitBooking` em `src/app.js`) e um *Magic Numbers* (códigos de estado e mensagens de erro em `server/app.js`).
- **Painel de observabilidade:** o gate de IA foi o gargalo (302 s) e o deploy esperou 163 s só por ele, 51% do tempo até os gates ficarem prontos. O DAST demorou 118 s face a uma mediana histórica de 70 s e foi assinalado como anomalia.
- **Alertas da IA:** relacionaram o gargalo com a dependência síncrona de um serviço de IA externo no caminho crítico do deploy, e a anomalia do DAST com a variabilidade de um ambiente partilhado.

## Revisão e retrospetiva

A revisão e a retrospetiva do Sprint 5 estão registadas no Jira.
