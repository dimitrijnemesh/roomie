import type { HabitsDto, LookingDto } from '../profile/dto/update-profile.dto';
import { budgetsOverlap, byFeedOrder, canBeRoommates, compatibility, hasAllHabits, matchedHabits } from './compatibility';

const me: Required<HabitsDto> = { sleep: 'early', clean: 4, smoking: false, guests: 'rarely' };
const opposite: Required<HabitsDto> = { sleep: 'late', clean: 1, smoking: true, guests: 'often' };

describe('compatibility', () => {
  it('однакові анкети дають 100 %, повністю різні — 0 %', () => {
    expect(compatibility(me, { ...me })).toBe(100);
    expect(compatibility(me, opposite)).toBe(0);
  });

  it('демо: 4, 3 і 2 збіги дають 100, 75 і 50 %', () => {
    expect(compatibility(me, { ...me })).toBe(100);
    expect(compatibility(me, { ...me, guests: 'often' })).toBe(75);
    expect(compatibility(me, { ...me, guests: 'often', smoking: true })).toBe(50);
  });

  it('«flexible» сон підходить будь-кому, чистота збігається з різницею до 1', () => {
    expect(matchedHabits(me, { ...opposite, sleep: 'flexible' })).toEqual(['sleep']);
    expect(matchedHabits(me, { ...opposite, clean: 5 })).toEqual(['clean']);
    expect(matchedHabits(me, { ...opposite, clean: 2 })).toEqual([]);
  });

  it('неповна анкета не рахується', () => {
    expect(hasAllHabits({ sleep: 'early', clean: 3, smoking: false })).toBe(false);
    expect(hasAllHabits(null)).toBe(false);
    expect(hasAllHabits(me)).toBe(true);
  });
});

describe('budgetsOverlap', () => {
  it('бюджет рівно на межі проходить, а без перетину — відсіюється', () => {
    expect(budgetsOverlap([2000, 4000], [4000, 6000])).toBe(true);
    expect(budgetsOverlap([2000, 4000], [4001, 6000])).toBe(false);
    expect(budgetsOverlap([3000, 3500], [2000, 4000])).toBe(true);
  });
});

describe('canBeRoommates', () => {
  const looking = (l: LookingDto) => l;
  const ivan = { gender: 'male', looking: looking({ roommateGender: 'male', housing: 'dorm', budget: [2000, 4000] }) };

  it('стать має підходити в обидва боки', () => {
    const petro = { gender: 'male', looking: looking({ roommateGender: 'any' }) };
    const olena = { gender: 'female', looking: looking({ roommateGender: 'any' }) };
    const taras = { gender: 'male', looking: looking({ roommateGender: 'female' }) };

    expect(canBeRoommates(ivan, petro, {})).toBe(true);
    expect(canBeRoommates(ivan, olena, {})).toBe(false);
    expect(canBeRoommates(ivan, taras, {})).toBe(false);
  });

  it('житло «any» підходить до всього, бюджет і житло з фільтра замінюють анкету', () => {
    const flat = { gender: 'male', looking: looking({ housing: 'flat', budget: [5000, 7000] }) };
    const anyHousing = { gender: 'male', looking: looking({ housing: 'any', budget: [3000, 5000] }) };

    expect(canBeRoommates(ivan, anyHousing, {})).toBe(true);
    expect(canBeRoommates(ivan, flat, {})).toBe(false);
    expect(canBeRoommates(ivan, flat, { housing: 'any', budget: [5000, 6000] })).toBe(true);
  });
});

describe('byFeedOrder', () => {
  it('спершу Буст, далі вища сумісність, при рівності — за id (стабільно)', () => {
    const list = [
      { id: 'c', compatibility: 75, boosted: false },
      { id: 'a', compatibility: 100, boosted: false },
      { id: 'd', compatibility: 25, boosted: true },
      { id: 'b', compatibility: 75, boosted: false },
    ];
    expect([...list].sort(byFeedOrder).map((x) => x.id)).toEqual(['d', 'a', 'b', 'c']);
    expect([...list].reverse().sort(byFeedOrder).map((x) => x.id)).toEqual(['d', 'a', 'b', 'c']);
  });
});
