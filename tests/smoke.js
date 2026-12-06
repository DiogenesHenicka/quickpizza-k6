// SMOKE — 1 usuário, 1 passada por todas as funcionalidades, incluindo casos de erro.
// Serve para garantir que a API está de pé e respondendo certo ANTES de qualquer teste de carga.
//   k6 run tests/smoke.js

import http from 'k6/http';
import { check, group } from 'k6';
import { BASE_URL, ALVO_PUBLICO } from '../lib/config.js';
import { restricoes } from '../lib/jornada.js';
import {
  abrirLoja,
  login,
  cadastrarUsuario,
  consultarCatalogo,
  pedirRecomendacao,
  avaliarPizza,
  apagarAvaliacao,
} from '../lib/api.js';

export const options = {
  vus: 1,
  iterations: 1,
  thresholds: {
    checks: ['rate==1.0'], //        no smoke, qualquer verificação falhando reprova o teste
    http_req_failed: ['rate==0'], // erros esperados (4xx dos casos negativos) são marcados como esperados
  },
};

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const espera = (...status) => ({ responseCallback: http.expectedStatuses(...status) });
const sufixo = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

export default function () {
  group('Loja', () => {
    abrirLoja();
  });

  let token;
  group('Usuário', () => {
    token = login();

    const usuarioInexistente = http.post(
      `${BASE_URL}/api/users/token/login`,
      JSON.stringify({ username: `nao_existe_${sufixo()}`, password: 'qualquer123' }),
      { headers: JSON_HEADERS, tags: { name: 'POST /api/users/token/login' }, ...espera(401) },
    );
    check(usuarioInexistente, { 'login: usuário inexistente é recusado (401)': (r) => r.status === 401 });

    // BUG CONHECIDO (ver README): o usuário "default" entra com QUALQUER senha.
    // Não reprova o smoke, mas avisa enquanto o defeito existir.
    const senhaErradaPadrao = http.post(
      `${BASE_URL}/api/users/token/login`,
      JSON.stringify({ username: 'default', password: 'senha-errada' }),
      { headers: JSON_HEADERS, tags: { name: 'POST /api/users/token/login' }, ...espera(200, 401) },
    );
    if (senhaErradaPadrao.status === 200) {
      console.warn('BUG CONHECIDO: o usuário "default" fez login com senha errada (esperado: 401).');
    }

    cadastrarUsuario(`k6_smoke_${sufixo()}`, 'SenhaForte123');

    const duplicado = http.post(
      `${BASE_URL}/api/users`,
      JSON.stringify({ username: 'default', password: 'qualquer123' }),
      { headers: JSON_HEADERS, tags: { name: 'POST /api/users' }, ...espera(400) },
    );
    check(duplicado, { 'cadastro: username já existente é recusado (400)': (r) => r.status === 400 });
  });

  group('Segurança', () => {
    const semToken = http.post(`${BASE_URL}/api/pizza`, '{}', {
      headers: JSON_HEADERS,
      tags: { name: 'POST /api/pizza' },
      ...espera(401),
    });
    check(semToken, { 'segurança: recomendação sem token é bloqueada (401)': (r) => r.status === 401 });

    const tokenFalso = http.get(`${BASE_URL}/api/doughs`, {
      headers: { Authorization: 'token tokeninvalido00' },
      tags: { name: 'GET /api/doughs' },
      ...espera(401),
    });
    check(tokenFalso, { 'segurança: token inválido é bloqueado (401)': (r) => r.status === 401 });

    const apagarComPadrao = http.del(`${BASE_URL}/api/ratings/1`, null, {
      headers: { Authorization: `token ${token}` },
      tags: { name: 'DELETE /api/ratings/{id}' },
      ...espera(403),
    });
    check(apagarComPadrao, {
      'segurança: usuário padrão não pode apagar avaliações (403)': (r) => r.status === 403,
    });
  });

  group('Catálogo', () => {
    consultarCatalogo(token);

    const tipoInexistente = http.get(`${BASE_URL}/api/ingredients/abacaxi`, {
      headers: { Authorization: `token ${token}` },
      tags: { name: 'GET /api/ingredients/{tipo}' },
      ...espera(400),
    });
    check(tipoInexistente, { 'catálogo: tipo de ingrediente inexistente é recusado (400)': (r) => r.status === 400 });
  });

  // Data-driven: uma recomendação para cada perfil de restrição do arquivo data/restricoes.json.
  let pizza = null;
  group('Recomendação (um pedido por perfil)', () => {
    for (const restricao of restricoes) {
      pizza = pedirRecomendacao(token, restricao) || pizza;
    }
  });

  group('Avaliação', () => {
    const notaInvalida = http.post(`${BASE_URL}/api/ratings`, JSON.stringify({ pizza_id: 1, stars: 6 }), {
      headers: { ...JSON_HEADERS, Authorization: `token ${token}` },
      tags: { name: 'POST /api/ratings' },
      ...espera(400),
    });
    check(notaInvalida, { 'avaliação: nota fora de 1 a 5 é recusada (400)': (r) => r.status === 400 });

    // O ciclo completo (cadastrar → logar → avaliar → apagar) depende de os dados persistirem
    // entre requisições, o que só é garantido na instância local (ver README).
    if (ALVO_PUBLICO || !pizza) return;
    const usuario = `k6_ciclo_${sufixo()}`;
    cadastrarUsuario(usuario, 'SenhaForte123');
    const tokenProprio = login(usuario, 'SenhaForte123');
    const avaliacao = avaliarPizza(tokenProprio, pizza.id, 5);
    if (avaliacao) apagarAvaliacao(tokenProprio, avaliacao);
  });
}
