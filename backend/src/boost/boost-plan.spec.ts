import { extendUntil, parsePrice } from './boost-plan';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-02T12:00:00Z');

describe('extendUntil', () => {
  it('без Бусту — 7 днів від зараз', () => {
    expect(extendUntil(null, 'week', now)).toEqual(new Date(now.getTime() + 7 * DAY));
  });

  it('активний Буст продовжується від свого кінця, а не від зараз', () => {
    const until = new Date(now.getTime() + 2 * DAY);
    expect(extendUntil(until, 'week', now)).toEqual(new Date(until.getTime() + 7 * DAY));
  });

  it('прострочений Буст починається заново від зараз', () => {
    const expired = new Date(now.getTime() - 3 * DAY);
    expect(extendUntil(expired, 'week', now)).toEqual(new Date(now.getTime() + 7 * DAY));
  });
});

describe('parsePrice', () => {
  it('ціле додатне число з конфігу', () => {
    expect(parsePrice('99')).toBe(99);
    expect(parsePrice(' 149 ')).toBe(149);
  });

  it('порожньо, нуль, від’ємне чи текст — ціна ще не визначена', () => {
    for (const raw of [undefined, '', '0', '-5', '9.99', 'abc', '[__]']) expect(parsePrice(raw)).toBeNull();
  });
});
