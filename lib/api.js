// Camada de acesso à API do QuickPizza: cada função faz uma chamada e já valida a resposta.
// Os testes (tests/*.js) só combinam essas funções; assim, se a API mudar, muda-se em um lugar só.

import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL, USUARIO_PADRAO } from './config.js';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function autenticado(token) {
  return { ...JSON_HEADERS, Authorization: `token ${token}` };
}

function corpo(res) {
  try {
    return res.json();
  } catch (_) {
    return null;
  }
}

// ---------- Loja (páginas e textos públicos) ----------

export function abrirLoja() {
  const respostas = http.batch([
    ['GET', `${BASE_URL}/`, null, { tags: { name: 'GET /', grupo: 'loja' } }],
    ['GET', `${BASE_URL}/api/quotes`, null, { tags: { name: 'GET /api/quotes', grupo: 'loja' } }],
    ['GET', `${BASE_URL}/api/names`, null, { tags: { name: 'GET /api/names', grupo: 'loja' } }],
  ]);
  const [home, frases, nomes] = respostas;
  check(home, {
    'loja: página inicial abre (200)': (r) => r.status === 200,
    'loja: página inicial é o QuickPizza': (r) => String(r.body).includes('QuickPizza'),
  });
  check(frases, {
    'loja: frases carregam (200)': (r) => r.status === 200,
    'loja: há pelo menos 1 frase': (r) => (corpo(r)?.quotes || []).length > 0,
  });
  check(nomes, {
    'loja: nomes de pizza carregam (200)': (r) => r.status === 200,
    'loja: lista de nomes inclui Margherita': (r) => (corpo(r)?.names || []).includes('Margherita'),
  });
  return respostas;
}

// ---------- Usuários ----------

export function cadastrarUsuario(username, password) {
  const res = http.post(`${BASE_URL}/api/users`, JSON.stringify({ username, password }), {
    headers: JSON_HEADERS,
    tags: { name: 'POST /api/users', grupo: 'usuario' },
  });
  check(res, {
    'cadastro: usuário criado (201)': (r) => r.status === 201,
    'cadastro: devolve o mesmo username': (r) => corpo(r)?.username === username,
  });
  return res;
}

// Faz login e devolve o token (ou null). esperado=false é usado nos testes negativos.
export function login(username = USUARIO_PADRAO.username, password = USUARIO_PADRAO.password) {
  const res = http.post(`${BASE_URL}/api/users/token/login`, JSON.stringify({ username, password }), {
    headers: JSON_HEADERS,
    tags: { name: 'POST /api/users/token/login', grupo: 'usuario' },
  });
  check(res, {
    'login: aceito (200)': (r) => r.status === 200,
    'login: devolve token de 16 caracteres': (r) => (corpo(r)?.token || '').length === 16,
  });
  return corpo(res)?.token || null;
}

// ---------- Catálogo (exige token) ----------

export function consultarCatalogo(token) {
  const req = (caminho) => [
    'GET',
    `${BASE_URL}${caminho}`,
    null,
    { headers: autenticado(token), tags: { name: `GET ${caminho}`, grupo: 'catalogo' } },
  ];
  const [massas, ferramentas, molhos] = http.batch([
    req('/api/doughs'),
    req('/api/tools'),
    req('/api/ingredients/tomato'),
  ]);
  check(massas, {
    'catálogo: 3 tipos de massa': (r) => r.status === 200 && (corpo(r)?.doughs || []).length === 3,
  });
  check(ferramentas, {
    'catálogo: ferramentas incluem cortador de pizza': (r) =>
      r.status === 200 && (corpo(r)?.tools || []).includes('Pizza cutter'),
  });
  check(molhos, {
    'catálogo: há molhos de tomate': (r) => r.status === 200 && (corpo(r)?.ingredients || []).length > 0,
  });
}

// ---------- Recomendação de pizza (coração da loja) ----------

// Pede uma recomendação respeitando as restrições e confere se a pizza devolvida as obedece.
// Devolve o objeto "pizza" (ou null se falhou).
export function pedirRecomendacao(token, restricao) {
  const { perfil, ...filtros } = restricao;
  const res = http.post(`${BASE_URL}/api/pizza`, JSON.stringify(filtros), {
    headers: autenticado(token),
    tags: { name: 'POST /api/pizza', grupo: 'recomendacao' },
  });
  const dados = corpo(res);
  const pizza = dados?.pizza;
  const ingredientes = pizza?.ingredients || [];

  check(res, {
    'recomendação: respondeu (200)': (r) => r.status === 200,
    'recomendação: pizza tem nome, massa e ingredientes': () =>
      Boolean(pizza?.name && pizza?.dough?.name && ingredientes.length > 0),
    'recomendação: respeita "somente vegetariana"': () =>
      !filtros.mustBeVegetarian || (dados.vegetarian === true && ingredientes.every((i) => i.vegetarian)),
    'recomendação: não usa ingredientes excluídos': () =>
      ingredientes.every((i) => !filtros.excludedIngredients.includes(i.name)),
    'recomendação: não usa ferramenta excluída': () => !filtros.excludedTools.includes(pizza?.tool),
  });
  return res.status === 200 ? pizza : null;
}

// ---------- Avaliações ----------

export function avaliarPizza(token, pizzaId, estrelas) {
  const res = http.post(`${BASE_URL}/api/ratings`, JSON.stringify({ pizza_id: pizzaId, stars: estrelas }), {
    headers: autenticado(token),
    tags: { name: 'POST /api/ratings', grupo: 'avaliacao' },
  });
  check(res, {
    'avaliação: registrada (201)': (r) => r.status === 201,
    'avaliação: guarda a nota enviada': (r) => corpo(r)?.stars === estrelas,
  });
  return corpo(res)?.id || null;
}

export function apagarAvaliacao(token, avaliacaoId) {
  const res = http.del(`${BASE_URL}/api/ratings/${avaliacaoId}`, null, {
    headers: autenticado(token),
    tags: { name: 'DELETE /api/ratings/{id}', grupo: 'avaliacao' },
  });
  check(res, { 'avaliação: apagada pelo próprio autor': (r) => r.status === 200 || r.status === 204 });
  return res;
}
