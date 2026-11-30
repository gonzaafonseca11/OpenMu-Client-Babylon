import { observer } from 'mobx-react-lite';
import { t } from '@/i18n';
import { Session } from '@/modules/session';
import { MuButton } from '@/controllers/interface/components/mu_button';
import { queueWait } from './queueWait';

/** Mu Bardo: the chosen game server is full; the place in line, the wait, and a way out (`proxy/queue`). */
export const QueueNotice = observer(() => {
  const queue = Session.serverQueue;
  if (!queue) return null;
  const wait = queueWait(queue.etaSeconds);
  const time =
    wait.kind === 'unknown'
      ? t('servers.queueCalculating')
      : wait.kind === 'underMinute'
        ? t('servers.queueUnderMinute')
        : t('servers.queueMinutes', { minutes: wait.minutes });
  return (
    <div className="servers-queue">
      <div className="servers-queue-title">{t('servers.queueTitle')}</div>
      <div>{queue.ahead === 0 ? t('servers.queueNext') : t('servers.queueAhead', { ahead: queue.ahead })}</div>
      <div>{t('servers.queueEta', { time })}</div>
      <div className="servers-queue-leave">
        <span>{t('servers.queueLeave')}</span>
        <MuButton file="loding_cancel_b_all.OZT" width={54} height={30} frames={{ up: 0, active: 1, down: 2 }} onClick={() => Session.leaveServerQueue()} />
      </div>
    </div>
  );
});
