// Jornada do cliente usada pelos testes de carga: cada usuário virtual (VU) repete este roteiro
// em loop, com pausas de "tempo de leitura" entre os passos, como uma pessoa de verdade.

import { group, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Counter, Trend } from 'k6/metrics';
import { ALVO_PUBLICO } from './config.js';
import { abrirLoja, login, pedirRecomendacao, avaliarPizza } from './api.js';

// Massa de dados carregada uma única vez e compartilhada entre todos os VUs (economiza memória).
export const restricoes = new SharedArray('restricoes', () =>
  JSON.parse(open('../data/restricoes.json')),
);

// Métricas de negócio, além das métricas HTTP que o k6 já mede sozinho.
const pizzasRecomendadas = new Counter('pizzas_recomendadas');
const tempoRecomendacao = new Trend('tempo_recomendacao', true);

const pausa = (min, max) => sleep(min + Math.random() * (max - min));
const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];

// Executado uma vez antes do teste: faz login e entrega o token para todos os VUs.
export function prepararSessao() {
  const token = login();
  if (!token) throw new Error('Não foi possível fazer login com o usuário padrão do QuickPizza.');
  return { token };
}

export function jornadaCliente({ token }) {
  group('1. Abrir a loja', () => {
    abrirLoja();
  });
  pausa(1, 2);

  let pizza = null;
  group('2. Pedir uma recomendação', () => {
    const inicio = Date.now();
    pizza = pedirRecomendacao(token, sortear(restricoes));
    tempoRecomendacao.add(Date.now() - inicio);
    if (pizza) pizzasRecomendadas.add(1);
  });
  pausa(1, 3);

  // Na instância pública os dados não são compartilhados entre servidores (ver README),
  // então avaliar a pizza recém-criada só é confiável na instância local.
  if (pizza && !ALVO_PUBLICO) {
    group('3. Avaliar a pizza', () => {
      avaliarPizza(token, pizza.id, 1 + Math.floor(Math.random() * 5));
    });
    pausa(1, 2);
  }
}
