// PICO (spike) — de poucos usuários para muitos de uma vez, como numa promoção relâmpago.
// Pergunta: a loja sobrevive a uma enxurrada repentina e volta ao normal depois?
// Só roda contra instância local (Docker/CI):
//   k6 run -e BASE_URL=http://localhost:3333 tests/spike.js

import { metasPadrao, exigirAlvoLocal } from '../lib/config.js';
import { prepararSessao, jornadaCliente } from '../lib/jornada.js';

exigirAlvoLocal('spike');

export const options = {
  scenarios: {
    pico: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '20s', target: 5 }, //   movimento baixo
        { duration: '10s', target: 150 }, // PICO: 5 → 150 usuários em 10 segundos
        { duration: '40s', target: 150 }, // pico sustentado
        { duration: '10s', target: 5 }, //   o movimento cai de repente
        { duration: '30s', target: 5 }, //   a loja se recupera?
        { duration: '5s', target: 0 },
      ],
      gracefulRampDown: '15s',
    },
  },
  thresholds: metasPadrao({ http_req_failed: ['rate<0.05'] }),
};

export const setup = prepararSessao;
export default jornadaCliente;
