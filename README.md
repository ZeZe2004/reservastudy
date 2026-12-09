# ReservaStudy

Protótipo de reservas de salas de estudo — projeto de Plataformas e Serviços X-Ops (UBI, 2026/27).
Equipa: José Baptista e Rafael Vicente.

**Site:** https://zeze2004.github.io/reservastudy/

## Executar localmente

- Abrir `index.html` num navegador (ou servir a pasta com `npx serve .`).
- `npm ci` para instalar as ferramentas de desenvolvimento (Node.js 22).
- `npm test` corre os testes; `npm run lint` a análise estática; `npm run build` gera a pasta `dist/`.

## Pipeline

Cada push corre lint, testes com cobertura, SAST (Semgrep e npm audit), build, DAST (OWASP ZAP) e, na `main`, o deploy para o GitHub Pages. Detalhes, limiares e rollback em [docs/sprint-2.md](docs/sprint-2.md). O Sprint 3 acrescenta um gate de IA para revisão, com comparação de duas execuções, revisão humana em divergências e relatórios auditáveis; ver [docs/sprint-3.md](docs/sprint-3.md).

## Documentação

- [Sprint 1](docs/sprint-1.md) · [Sprint 2](docs/sprint-2.md) · [Sprint 3](docs/sprint-3.md)
- [Contrato de equipa](docs/contrato-equipa.md)
- [Backlog do Sprint 1](docs/sprint-1-backlog.csv)

## Observabilidade e entrega final

O resumo do workflow CI/CD apresenta as durações por etapa e identifica a última dependência do deploy. O artefacto `observabilidade` conserva os dados por tentativa.

- [Painel de uma execução real](docs/painel-referencia.md)
- [Guião de demonstração e evidências dos sprints](docs/entrega-final.md)
- [Relatório IEEE](docs/relatorio.pdf) e [fonte LaTeX](docs/relatorio.tex)
