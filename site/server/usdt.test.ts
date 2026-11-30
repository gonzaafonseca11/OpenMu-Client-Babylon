import { describe, expect, it } from 'vitest';
import { formatUsdt, isTronAddress, matchOrders, parseTransfers, pickAmount, USDT_CONTRACT } from './usdt';

const ADDRESS = 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf';

describe('VIP paid in USDT (TRON)', () => {
  it('knows a TRON address by its shape', () => {
    expect(isTronAddress(ADDRESS)).toBe(true);
    expect(isTronAddress('0x52908400098527886E0F7030069857D2E4169EE7')).toBe(false);
    expect(isTronAddress('TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeB0')).toBe(false); // 0 is not base58
    expect(isTronAddress('')).toBe(false);
  });

  it('gives each order its own amount: the price plus 1 to 99 cents not taken', () => {
    const a = pickAmount(5, new Set(), () => 0);
    expect(a).toBe(5_010_000);
    expect(pickAmount(5, new Set([5_010_000]), () => 0)).toBe(5_020_000);
    const all = new Set(Array.from({ length: 99 }, (_, i) => 5_000_000 + (i + 1) * 10_000));
    expect(pickAmount(5, all, () => 0)).toBeNull();
    expect(formatUsdt(5_370_000)).toBe('5.37');
    expect(formatUsdt(12_000_000)).toBe('12.00');
  });

  it('reads TronGrid transfers, keeping only USDT', () => {
    const transfers = parseTransfers({
      data: [
        { transaction_id: 'aa', to: ADDRESS, value: '5370000', block_timestamp: 1000, token_info: { address: USDT_CONTRACT, decimals: 6 } },
        { transaction_id: 'bb', to: ADDRESS, value: '5370000', block_timestamp: 1000, token_info: { address: 'TFake', decimals: 6 } },
        { transaction_id: 'cc', to: ADDRESS, value: 'x', block_timestamp: 1000, token_info: { address: USDT_CONTRACT, decimals: 6 } },
      ],
    });
    expect(transfers).toEqual([{ txid: 'aa', to: ADDRESS, micro: 5_370_000, at: 1000 }]);
    expect(parseTransfers(null)).toEqual([]);
  });

  it('pays an order only with its exact amount, to this address, after it was made, once', () => {
    const orders = [
      { id: 1, micro: 5_370_000, createdAt: 10_000 },
      { id: 2, micro: 5_420_000, createdAt: 10_000 },
      { id: 3, micro: 5_990_000, createdAt: 500_000 },
    ];
    const transfers = [
      { txid: 'early', to: ADDRESS, micro: 5_990_000, at: 100_000 }, // before order 3 existed
      { txid: 'wrong-to', to: 'TOther', micro: 5_420_000, at: 20_000 },
      { txid: 'short', to: ADDRESS, micro: 5_410_000, at: 20_000 },
      { txid: 'ok', to: ADDRESS, micro: 5_370_000, at: 20_000 },
      { txid: 'ok-again', to: ADDRESS, micro: 5_370_000, at: 30_000 },
    ];
    expect(matchOrders(orders, transfers, ADDRESS, new Set())).toEqual([{ orderId: 1, txid: 'ok' }]);
    // A transaction already counted is not counted again.
    expect(matchOrders(orders, transfers, ADDRESS, new Set(['ok']))).toEqual([{ orderId: 1, txid: 'ok-again' }]);
  });
});
