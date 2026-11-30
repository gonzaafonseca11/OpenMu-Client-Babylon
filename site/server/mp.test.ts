import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { paymentApproved, paymentPending, shopOrderOf, shopPaymentFor, signatureValid } from './mp';

describe('Mercado Pago', () => {
  it('accepts only notifications signed with the webhook secret', () => {
    const v1 = createHmac('sha256', 's3cret').update('id:123;request-id:req-1;ts:1700;').digest('hex');
    expect(signatureValid('s3cret', `ts=1700,v1=${v1}`, 'req-1', '123')).toBe(true);
    expect(signatureValid('other', `ts=1700,v1=${v1}`, 'req-1', '123')).toBe(false);
    expect(signatureValid('s3cret', `ts=1700,v1=${v1}`, 'req-1', '124')).toBe(false);
    expect(signatureValid('s3cret', null, 'req-1', '123')).toBe(false);
    expect(signatureValid('', `ts=1700,v1=${v1}`, 'req-1', '123')).toBe(false);
  });

  it('counts a charge only when it went through', () => {
    expect(paymentApproved({ id: 1, preapproval_id: 'p', status: 'processed', payment: { status: 'approved' } })).toBe(true);
    expect(paymentApproved({ id: 1, preapproval_id: 'p', status: 'processed', payment: { status: 'rejected' } })).toBe(false);
    expect(paymentApproved({ id: 1, preapproval_id: 'p', status: 'scheduled' })).toBe(false);
  });

  // mipz1k paid and got no VIP: both notices came while the charge was still going through, and were answered as done.
  it('asks for the notice again while the charge is still going through', () => {
    expect(paymentPending({ id: 1, preapproval_id: 'p', status: 'scheduled' })).toBe(true);
    expect(paymentPending({ id: 1, preapproval_id: 'p', status: 'processed', payment: { status: 'in_process' } })).toBe(true);
    expect(paymentPending({ id: 1, preapproval_id: 'p', status: 'processed', payment: { status: 'approved' } })).toBe(false);
    expect(paymentPending({ id: 1, preapproval_id: 'p', status: 'processed', payment: { status: 'rejected' } })).toBe(false);
    expect(paymentPending({ id: 1, preapproval_id: 'p', status: 'cancelled' })).toBe(false);
  });

  it('a shop payment pays its order only when approved, for that order and at least its price', () => {
    const pay = { id: 9, status: 'approved', external_reference: 'shop-12', transaction_amount: 5000 };
    expect(shopPaymentFor(pay, 5000)).toBe(12);
    expect(shopPaymentFor({ ...pay, status: 'pending' }, 5000)).toBeNull();
    expect(shopPaymentFor({ ...pay, transaction_amount: 4999 }, 5000)).toBeNull();
    expect(shopPaymentFor({ ...pay, external_reference: 'acc-uuid' }, 5000)).toBeNull();
    expect(shopOrderOf('shop-12')).toBe(12);
    expect(shopOrderOf('shop-x')).toBeNull();
  });
});
