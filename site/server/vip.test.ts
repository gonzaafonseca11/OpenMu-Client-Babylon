import { describe, expect, test } from 'bun:test';
import { vipLookupAnswer, vipReminderMail } from './vip';

describe('vipReminderMail', () => {
  test('names the account, the end date in Argentina and links to Mi cuenta', () => {
    const mail = vipReminderMail('https://mu.test', 'Mu Bardo', 'fonse<11>', new Date('2026-12-12T02:00:00Z'));
    expect(mail.subject).toBe('Mu Bardo: tu VIP termina el 11/12/2026');
    expect(mail.text).toContain('https://mu.test/#cuenta');
    expect(mail.html).toContain('fonse&#60;11&#62;');
  });
});

describe('vipLookupAnswer', () => {
  const until = new Date('2026-12-12T02:00:00Z');

  test('says who has VIP and until when, naming the account behind a character', () => {
    expect(vipLookupAnswer('fonseca', { login: 'fonse11', character: 'fonseca', until, autoRenew: false }))
      .toBe('fonseca (cuenta fonse11) tiene VIP hasta el 11/12/2026.');
    expect(vipLookupAnswer('FONSE11', { login: 'fonse11', character: null, until, autoRenew: true }))
      .toBe('La cuenta fonse11 tiene VIP hasta el 11/12/2026 y se renueva sola.');
  });

  test('says when the name has no VIP, or does not exist', () => {
    expect(vipLookupAnswer('Abyss', { login: 'abyss1', character: 'Abyss', until: null, autoRenew: false }))
      .toBe('Abyss (cuenta abyss1) no tiene VIP.');
    expect(vipLookupAnswer('nadie', null)).toBe('No hay ninguna cuenta ni personaje llamado "nadie".');
  });
});
