// Configuração central: para onde os testes apontam e quais metas precisam ser cumpridas.

export const URL_PUBLICA = 'https://quickpizza.grafana.com';

// BASE_URL permite trocar o alvo sem mexer no código:
//   k6 run -e BASE_URL=http://localhost:3333 tests/load.js
export const BASE_URL = (__ENV.BASE_URL || URL_PUBLICA).replace(/\/+$/, '');

export const ALVO_PUBLICO = BASE_URL === URL_PUBLICA;

// Meta de tempo de resposta (percentil 95). O servidor público fica fora do Brasil
// (~140 ms só de ida e volta), então a meta é mais folgada; no CI o alvo é local.
export const P95_MS = Number(__ENV.P95_MS || (ALVO_PUBLICO ? 800 : 500));

// Usuário padrão que o QuickPizza já traz cadastrado (documentado pelo próprio projeto).
export const USUARIO_PADRAO = { username: 'default', password: '12345678' };

// Metas comuns a todos os testes de carga. Se alguma não for cumprida, o k6 termina
// com código de erro e o CI fica vermelho.
export function metasPadrao(extra = {}) {
  return {
    http_req_failed: ['rate<0.01'], //            menos de 1% de requisições com erro
    http_req_duration: [`p(95)<${P95_MS}`], //    95% das respostas abaixo da meta
    'http_req_duration{grupo:recomendacao}': [`p(95)<${P95_MS * 1.5}`],
    checks: ['rate>0.99'], //                     mais de 99% das verificações OK
    ...extra,
  };
}

// Proteção: testes pesados (estresse, pico, resistência) não rodam contra o site
// público, que é compartilhado com o mundo inteiro. Use a instância local (Docker/CI).
export function exigirAlvoLocal(nomeDoTeste) {
  if (ALVO_PUBLICO && __ENV.PERMITIR_PUBLICO !== 'sim') {
    throw new Error(
      `O teste "${nomeDoTeste}" gera carga alta e só roda contra uma instância local do QuickPizza.\n` +
        '  docker run --rm -p 3333:3333 ghcr.io/grafana/quickpizza-local:latest\n' +
        `  k6 run -e BASE_URL=http://localhost:3333 tests/${nomeDoTeste}.js`,
    );
  }
}
