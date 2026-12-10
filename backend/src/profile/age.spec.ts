import { MAX_AGE, MIN_AGE, ageFrom, isAllowedAge, parseBirthDate } from './age';

const day = (value: string) => new Date(`${value}T00:00:00Z`);

describe('ageFrom', () => {
  it('день народження сьогодні — вже повний рік, завтра — ще ні', () => {
    const birth = day('2008-12-02');
    expect(ageFrom(birth, day('2026-12-02'))).toBe(18);
    expect(ageFrom(birth, day('2026-12-01'))).toBe(17);
    expect(ageFrom(day('2008-12-03'), day('2026-12-02'))).toBe(17);
  });

  it('народжені 29 лютого у невисокосний рік стають старшими 1 березня', () => {
    const birth = day('2008-02-29');
    expect(ageFrom(birth, day('2026-02-28'))).toBe(17);
    expect(ageFrom(birth, day('2026-03-01'))).toBe(18);
    expect(ageFrom(birth, day('2028-02-29'))).toBe(20);
  });
});

describe('parseBirthDate', () => {
  it('29 лютого існує лише у високосний рік', () => {
    expect(parseBirthDate('2008-02-29')).toEqual(day('2008-02-29'));
    expect(parseBirthDate('2007-02-29')).toBeNull();
  });

  it('неіснуюча дата або неправильний формат дають null', () => {
    expect(parseBirthDate('2007-02-30')).toBeNull();
    expect(parseBirthDate('2007-13-01')).toBeNull();
    expect(parseBirthDate('2007-04-31')).toBeNull();
    expect(parseBirthDate('30.02.2007')).toBeNull();
    expect(parseBirthDate('2007-2-3')).toBeNull();
    expect(parseBirthDate('2007-02-28')).toEqual(day('2007-02-28'));
  });
});

describe('межі віку', () => {
  // The real rule from age.ts (ProfileService uses it too), not a copy of the condition.
  const allowed = isAllowedAge;
  const today = day('2026-12-02');

  it('рівно 16 і рівно 60 проходять, 15 і 61 — ні', () => {
    expect(MIN_AGE).toBe(16);
    expect(MAX_AGE).toBe(60);
    expect(allowed(ageFrom(day('2010-12-02'), today))).toBe(true);
    expect(allowed(ageFrom(day('2010-12-03'), today))).toBe(false);
    expect(allowed(ageFrom(day('1966-12-02'), today))).toBe(true);
    expect(allowed(ageFrom(day('1965-12-03'), today))).toBe(true);
    expect(allowed(ageFrom(day('1965-12-02'), today))).toBe(false);
  });
});
