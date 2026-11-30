/** English text of the `server_select` page. See src/i18n/readme.md. */

const en = {
  'servers.connectionLost': 'Connection to the server was lost.',
  'servers.queueTitle': 'The server is full',
  'servers.queueAhead': 'Players ahead of you: {ahead}',
  'servers.queueNext': 'You are next in line',
  'servers.queueEta': 'Estimated wait: {time}',
  'servers.queueCalculating': 'calculating...',
  'servers.queueUnderMinute': 'under a minute',
  'servers.queueMinutes': 'about {minutes} min',
  'servers.queueLeave': 'Leave the line',
};

export default en;

declare module '@/i18n' {
  interface TextOwners {
    'versions/shared/ui/pages/server_select': typeof en;
  }
}
