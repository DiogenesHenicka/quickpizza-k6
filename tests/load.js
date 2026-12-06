// CARGA (load) — o volume "normal" esperado: sobe até 10 usuários simultâneos, mantém e desce.
// Pergunta: com o movimento de um dia comum, a loja responde rápido e sem erros?
//   k6 run tests/load.js
// Leve o bastante para rodar contra o site público (≈ 3 requisições por segundo).

import { metasPadrao } from '../lib/config.js';
import { prepararSessao, jornadaCliente } from '../lib/jornada.js';

export const options = {
  scenarios: {
    carga: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 10 }, // aquecimento: 0 → 10 usuários
        { duration: '1m', target: 10 }, //  platô: 10 usuários por 1 minuto
        { duration: '15s', target: 0 }, //  desaceleração
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: metasPadrao(),
};

export const setup = prepararSessao;
export default jornadaCliente;
