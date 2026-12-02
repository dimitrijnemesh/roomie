import { orderedPair, toMatchUser } from './match-user';

describe('orderedPair', () => {
  it('менший id завжди перший, незалежно від того, хто свайпнув', () => {
    expect(orderedPair('u_a', 'u_b')).toEqual(['u_a', 'u_b']);
    expect(orderedPair('u_b', 'u_a')).toEqual(['u_a', 'u_b']);
  });
});

describe('toMatchUser', () => {
  const today = new Date('2026-12-02T12:00:00Z');

  it('бере головне фото і рахує вік з дати народження, не віддаючи саму дату', () => {
    const card = toMatchUser(
      {
        id: 'u1',
        name: 'Олена',
        profile: { birthDate: new Date('2007-12-03'), university: 'lnu' },
        photos: [{ file: 'main.webp' }],
      },
      today,
    );

    expect(card).toEqual({ id: 'u1', name: 'Олена', age: 18, university: 'lnu', photo: expect.stringMatching(/\/uploads\/main\.webp$/) });
    expect(card).not.toHaveProperty('birthDate');
    expect(card).not.toHaveProperty('email');
  });

  it('у день народження вік уже збільшується', () => {
    const card = toMatchUser({ id: 'u1', name: 'Іван', profile: { birthDate: new Date('2007-12-02'), university: 'lpnu' }, photos: [] }, today);
    expect(card.age).toBe(19);
  });

  it('без фото й анкети — null, а не помилка', () => {
    expect(toMatchUser({ id: 'u2', name: 'Тарас', profile: null, photos: [] }, today)).toEqual({
      id: 'u2',
      name: 'Тарас',
      age: null,
      university: null,
      photo: null,
    });
  });
});
