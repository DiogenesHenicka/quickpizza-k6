# Testes de Performance — QuickPizza com k6

![CI](https://github.com/DiogenesHenicka/quickpizza-k6/actions/workflows/performance.yml/badge.svg)

Projeto de portfólio de **QA / testes de performance** contra o [QuickPizza](https://quickpizza.grafana.com),
loja de demonstração criada pela Grafana Labs para treinar testes de carga, usando **k6 + JavaScript**.

Os testes funcionais de UI do meu portfólio estão em:
- [saucedemo-playwright-pytest](https://github.com/DiogenesHenicka/saucedemo-playwright-pytest): Playwright + pytest
- [saucedemo-robot-framework](https://github.com/DiogenesHenicka/saucedemo-robot-framework): Robot Framework + SeleniumLibrary
- [saucedemo-cypress](https://github.com/DiogenesHenicka/saucedemo-cypress): Cypress + JavaScript
- [saucedemo-selenium-java](https://github.com/DiogenesHenicka/saucedemo-selenium-java): Selenium 4 + Java + JUnit 5

> Teste funcional responde **"funciona?"**. Teste de performance responde **"aguenta?"**.

## 🎯 Objetivo

- **5 tipos de teste de performance**: smoke, carga, estresse, pico e resistência
- **Jornada realista do cliente**: abrir a loja → pedir uma recomendação de pizza → avaliar, com pausas de "tempo de leitura" entre os passos
- **Metas de aprovação (thresholds)**: o teste reprova sozinho se a API ficar lenta ou errar demais
- **Validação de negócio sob carga**: cada resposta é conferida (ex.: pizza "vegetariana" não pode vir com pepperoni)
- **Data-driven**: perfis de restrição em `data/restricoes.json`, compartilhados entre os usuários virtuais (`SharedArray`)
- **Casos negativos no smoke**: sem token, token inválido, nota fora da faixa, permissão negada etc.
- **Métricas de negócio** além das HTTP: `pizzas_recomendadas` e `tempo_recomendacao`
- **Carga responsável**: testes pesados são **bloqueados** contra o site público e rodam numa cópia local (Docker / CI)
- **CI** com GitHub Actions: sobe o QuickPizza em container, roda o k6 e publica o relatório HTML

## 🧰 Tecnologias

| Ferramenta | Uso |
|---|---|
| k6 2.x | Motor dos testes de carga (scripts em JavaScript) |
| k6 Web Dashboard | Relatório HTML com gráficos de tempo de resposta e volume |
| Docker (`ghcr.io/grafana/quickpizza-local`) | Cópia local do QuickPizza para os testes pesados |
| GitHub Actions | Integração contínua |

## 🧪 Os testes

| Teste | Arquivo | Perfil de carga | Pergunta que responde | Onde roda |
|---|---|---|---|---|
| **Smoke** | `tests/smoke.js` | 1 usuário, 1 passada | A API está de pé e respondendo certo? | Público e local |
| **Carga** (load) | `tests/load.js` | 0 → 10 usuários, platô de 1 min | Aguenta o movimento normal? | Público e local |
| **Estresse** (stress) | `tests/stress.js` | Degraus de 20 → 50 → 100 usuários | Até onde aguenta antes de degradar? | Só local |
| **Pico** (spike) | `tests/spike.js` | 5 → 150 usuários em 10 s | Sobrevive a uma enxurrada repentina e se recupera? | Só local |
| **Resistência** (soak) | `tests/soak.js` | 20 usuários constantes por 10 min (configurável) | Continua rápido depois de muito tempo ligado? | Só local |

### Metas de aprovação (thresholds)

| Métrica | Meta |
|---|---|
| Requisições com erro (`http_req_failed`) | < 1% (estresse e pico: < 5%) |
| Tempo de resposta p95 (`http_req_duration`) | < 500 ms local · < 800 ms no site público |
| Recomendação de pizza p95 | até 1,5x a meta geral |
| Verificações (`checks`) | > 99% (smoke: 100%) |

*p95 = 95% das respostas foram mais rápidas que esse valor.*

## 🚀 Como rodar

Instale o k6 ([guia oficial](https://grafana.com/docs/k6/latest/set-up/install-k6/)). No Windows: `winget install GrafanaLabs.k6`.

```bash
# Contra o site público (só os testes leves)
k6 run tests/smoke.js
k6 run tests/load.js

# Com relatório HTML
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=relatorios/load.html k6 run tests/load.js
```

No PowerShell, as variáveis de ambiente ficam assim:

```powershell
$env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="relatorios/load.html"; k6 run tests/load.js
```

Testes pesados, contra a cópia local do QuickPizza:

```bash
docker run --rm -p 3333:3333 ghcr.io/grafana/quickpizza-local:latest

k6 run -e BASE_URL=http://localhost:3333 tests/stress.js
k6 run -e BASE_URL=http://localhost:3333 tests/spike.js
k6 run -e BASE_URL=http://localhost:3333 -e DURACAO=30m tests/soak.js
```

Variáveis aceitas: `BASE_URL` (alvo), `P95_MS` (meta de p95 em ms) e `DURACAO` (soak).

### No GitHub Actions

- **A cada push**: smoke + carga contra o QuickPizza em container.
- **Manual** (*Actions → Testes de performance → Run workflow*): escolha smoke, load, stress, spike ou soak.
- Os relatórios HTML e o resumo em JSON ficam em **Artifacts → relatorios-k6**.

## 📁 Estrutura do projeto

```
├── .github/workflows/performance.yml   # pipeline de CI (QuickPizza em container + k6)
├── data/
│   └── restricoes.json                 # perfis de pedido (vegetariano, sem pepperoni...)
├── lib/
│   ├── config.js                       # alvo, metas e trava contra carga no site público
│   ├── api.js                          # uma função por endpoint, já com as verificações
│   └── jornada.js                      # roteiro do cliente usado nos testes de carga
└── tests/
    ├── smoke.js                        # verificação funcional + casos negativos
    ├── load.js
    ├── stress.js
    ├── spike.js
    └── soak.js
```

## ✅ O que o smoke verifica

- **Loja**: página inicial, frases e nomes de pizza carregam
- **Usuário**: login válido devolve token; usuário inexistente é recusado; cadastro funciona; username duplicado é recusado
- **Segurança**: recomendação sem token → 401; token inválido → 401; usuário padrão não pode apagar avaliações → 403
- **Catálogo**: massas, ferramentas e ingredientes; tipo de ingrediente inexistente → 400
- **Recomendação** (um pedido por perfil de `restricoes.json`): pizza completa; respeita "só vegetariana", ingredientes e ferramentas excluídos
- **Avaliação**: nota fora de 1 a 5 → 400; na instância local, ciclo completo cadastrar → logar → avaliar → apagar

## 🐞 Achados durante os testes

**1. O usuário `default` faz login com qualquer senha.**
`POST /api/users/token/login` com `{"username":"default","password":"senha-errada"}` devolve **200** e um token válido.
Para outros usuários, senha errada é recusada (401). O smoke registra o defeito como *bug conhecido*: mostra um
aviso no log enquanto ele existir, sem reprovar a execução.

**2. A instância pública não compartilha dados entre os servidores.**
O site público roda em várias réplicas, cada uma com seu próprio banco. Fluxos que dependem de algo criado antes
falham de forma aleatória: cadastrar e logar em seguida dá 401, e avaliar uma pizza recém-criada dá
`pizza ID ... not found` em cerca de 1/3 das tentativas.
**Como tratei:** contra o site público, os testes usam só fluxos que não dependem de dado guardado. O ciclo completo
roda na instância local (CI), que tem um único banco. É o tipo de cuidado que evita um teste "flaky" que mascara
problemas reais.

## 📊 Resultado de referência (carga, site público, a partir do Brasil)

| Métrica | Resultado |
|---|---|
| Usuários simultâneos | até 10 |
| Requisições | 877 |
| Erros | 0% |
| Tempo de resposta p95 | 232 ms |
| Recomendação de pizza p95 | 251 ms |
| Verificações | 2.411 de 2.411 (100%) |

![Relatório HTML do k6 — teste de carga](docs/img/relatorio-carga.png)

*Relatório HTML gerado pelo k6 Web Dashboard: vazão e tempo de resposta (em cima), usuários simultâneos e tráfego (embaixo).*
