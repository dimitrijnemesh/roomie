import { SlidingWindowLimit } from './send-rate-limit';

describe('SlidingWindowLimit', () => {
  it('пропускає 20 повідомлень за 10 с, 21-ше — ні', () => {
    const limit = new SlidingWindowLimit(20, 10_000);
    for (let i = 0; i < 20; i++) expect(limit.allow('u1', 1000 + i)).toBe(true);
    expect(limit.allow('u1', 1100)).toBe(false);
  });

  it('коли старі повідомлення виходять за 10 с, можна писати знову', () => {
    const limit = new SlidingWindowLimit(2, 10_000);
    expect(limit.allow('u1', 0)).toBe(true);
    expect(limit.allow('u1', 5_000)).toBe(true);
    expect(limit.allow('u1', 9_999)).toBe(false);
    expect(limit.allow('u1', 10_000)).toBe(true);
  });

  it('відмова не рахується, а в кожного користувача свій ліміт', () => {
    const limit = new SlidingWindowLimit(1, 10_000);
    expect(limit.allow('u1', 0)).toBe(true);
    for (let i = 0; i < 5; i++) expect(limit.allow('u1', 1000)).toBe(false);
    expect(limit.allow('u1', 10_000)).toBe(true);
    expect(limit.allow('u2', 1000)).toBe(true);
  });
});
