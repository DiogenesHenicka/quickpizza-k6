// RESISTÊNCIA (soak) — carga moderada e constante por bastante tempo.
// Pergunta: depois de muito tempo ligada, a loja continua rápida? (pega vazamento de memória,
// conexões que não fecham, filas que vão crescendo...)
// Só roda contra instância local (Docker/CI). Duração padrão 10 min; em produção seriam horas:
//   k6 run -e BASE_URL=http://localhost:3333 -e DURACAO=30m tests/soak.js

import { metasPadrao, exigirAlvoLocal } from '../lib/config.js';
import { prepararSessao, jornadaCliente } from '../lib/jornada.js';

exigirAlvoLocal('soak');

export const options = {
  scenarios: {
    resistencia: {
      executor: 'constant-vus',
      vus: 20,
      duration: __ENV.DURACAO || '10m',
    },
  },
  thresholds: metasPadrao(),
};

export const setup = prepararSessao;
export default jornadaCliente;
