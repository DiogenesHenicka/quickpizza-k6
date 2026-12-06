// ESTRESSE (stress) — vai aumentando a carga em degraus bem acima do normal.
// Pergunta: até onde a loja aguenta antes de ficar lenta ou começar a errar?
// Só roda contra instância local (Docker/CI):
//   k6 run -e BASE_URL=http://localhost:3333 tests/stress.js

import { metasPadrao, exigirAlvoLocal } from '../lib/config.js';
import { prepararSessao, jornadaCliente } from '../lib/jornada.js';

exigirAlvoLocal('stress');

export const options = {
  scenarios: {
    estresse: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 20 }, //  degrau 1: 2x o normal
        { duration: '1m', target: 20 },
        { duration: '30s', target: 50 }, //  degrau 2: 5x o normal
        { duration: '1m', target: 50 },
        { duration: '30s', target: 100 }, // degrau 3: 10x o normal
        { duration: '1m', target: 100 },
        { duration: '30s', target: 0 }, //   recuperação
      ],
      gracefulRampDown: '15s',
    },
  },
  // Em estresse aceitamos um pouco mais de lentidão, mas erro continua limitado.
  thresholds: metasPadrao({ http_req_failed: ['rate<0.05'] }),
};

export const setup = prepararSessao;
export default jornadaCliente;
