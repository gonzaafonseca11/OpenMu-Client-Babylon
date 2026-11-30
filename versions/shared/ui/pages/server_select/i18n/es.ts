/** Spanish text of the `server_select` page. */

import type en from './en';

export default {
  'servers.connectionLost': 'Se perdió la conexión con el servidor.',
  'servers.queueTitle': 'El servidor está lleno',
  'servers.queueAhead': 'Personas adelante tuyo: {ahead}',
  'servers.queueNext': 'Sos el próximo en entrar',
  'servers.queueEta': 'Tiempo estimado: {time}',
  'servers.queueCalculating': 'calculando...',
  'servers.queueUnderMinute': 'menos de 1 minuto',
  'servers.queueMinutes': 'unos {minutes} min',
  'servers.queueLeave': 'Salir de la fila',
} satisfies Partial<Record<keyof typeof en, string>>;
