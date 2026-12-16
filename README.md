# ReservaStudy

Reservas de salas de estudo com pipeline CI/CD inteligente — projeto de Plataformas e Serviços X-Ops (UBI, 2026/27).
Equipa: José Baptista e Rafael Vicente.

O estudante cria conta, escolhe sala, data e intervalo, e o servidor garante que não há reservas sobrepostas. A administração gere todas as reservas, vê a ocupação das salas e exporta CSV.

## Executar

**Windows, sem instalar nada:** `ABRIR_DEMO.cmd` arranca a demonstração (usa o Node em `runtime/` ou, se não existir, o Node instalado).

**Com Node.js 22.13 ou mais recente:**

- `npm start` — servidor em http://127.0.0.1:3000 (base de dados em `data/reservastudy.sqlite`)
- `npm run demo` — demonstração com conta de administração criada no arranque
- `npm test` — testes; `npm run lint` — análise estática; `npm run build` — gera `dist/`
- `npm run bd` — mostra o conteúdo da base de dados
- `npm run admin -- <email>` — dá o perfil de administração a uma conta existente

**Com Docker:** `docker run -p 3000:3000 -v reservastudy:/data ghcr.io/zeze2004/reservastudy:latest`

## Arquitetura

Monólito modular cliente-servidor: interface no navegador (`index.html`, `src/`), API HTTP em Node.js (`server/app.js`) e base de dados SQLite (`server/store.js`). As regras de reserva (`src/booking-domain.js`) são partilhadas pelo cliente e pelo servidor. Justificação e alternativas em [docs/sprint-5.md](docs/sprint-5.md).

## Pipeline

Cada push corre ESLint, testes com cobertura, SAST (Semgrep e npm audit), build do site e da imagem Docker, DAST (OWASP ZAP contra a imagem), gate de IA com duas execuções comparadas e um relatório de code smells com IA. Na `main`, a imagem testada é publicada no GitHub Container Registry e verificada. No fim, o painel de observabilidade mede as etapas, deteta anomalias face ao histórico e pede à IA alertas com o insight de arquitetura.

## Documentação

- [Entrega final e guião de demonstração](docs/entrega-final.md)
- Sprints: [1](docs/sprint-1.md) · [2](docs/sprint-2.md) · [3](docs/sprint-3.md) · [4](docs/sprint-4.md) · [5](docs/sprint-5.md)
- [Contrato de equipa](docs/contrato-equipa.md) · [Backlog do Sprint 1](docs/sprint-1-backlog.csv)
- [Painel de uma execução de referência](docs/painel-referencia.md)
- [Relatório IEEE](docs/relatorio.pdf) e [fonte LaTeX](docs/relatorio.tex)
