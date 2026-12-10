import { err } from '../common/swagger/api-error-examples';

export const FEED_RESPONSE_EXAMPLES = {
  found: {
    summary: 'Є кандидати',
    value: {
      items: [
        {
          id: 'cmhx2b7k10003abcd9876wxyz',
          name: 'Олена',
          university: 'lnu',
          gender: 'female',
          age: 18,
          degree: 'bachelor',
          faculty: 'Біологічний факультет',
          specialty: 'Біологія',
          specialization: null,
          course: 1,
          bio: 'Люблю готувати й тишу після 23:00',
          habits: { sleep: 'early', clean: 4, smoking: false, guests: 'rarely' },
          looking: { roommateGender: 'female', housing: 'dorm', budget: [2000, 4000] },
          photos: [{ id: 'cmhx2b7k20004abcd1111aaaa', url: 'http://localhost:3000/uploads/3f1c2a9e.webp' }],
          compatibility: 75,
          matchedHabits: ['sleep', 'clean', 'smoking'],
          boosted: true,
        },
      ],
    },
  },
  empty: {
    summary: 'Нікого не знайшли',
    value: { items: [], message: 'Поки що нікого не знайшли — спробуй змінити фільтри' },
  },
};

export const FEED_ERRORS = {
  limit: err('VALIDATION_ERROR', 'limit — число від 1 до 50', 'limit'),
  budget: err('VALIDATION_ERROR', 'Бюджет «від» не може бути більшим за «до»', 'budgetFrom'),
  university: err('VALIDATION_ERROR', 'Такого вишу немає у списку', 'university'),
};
