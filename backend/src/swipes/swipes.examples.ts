import { err } from '../common/swagger/api-error-examples';

const olena = {
  id: 'cmhx2b7k10003abcd9876wxyz',
  name: 'Олена',
  age: 18,
  university: 'lnu',
  photo: 'http://localhost:3000/uploads/3f1c2a9e.webp',
};

export const SWIPE_REQUEST_EXAMPLES = {
  like: { summary: '«Так»', value: { targetId: olena.id, liked: true } },
  dislike: { summary: '«Ні»', value: { targetId: olena.id, liked: false } },
};

export const SWIPE_RESPONSE_EXAMPLES = {
  noMatch: { summary: 'Метчу немає (поки що)', value: { match: null } },
  match: { summary: 'Лайк взаємний — «Це метч!»', value: { match: { id: 'cmhx9z1k30000abcd5678ijkl', user: olena } } },
};

export const MATCHES_RESPONSE_EXAMPLES = {
  list: {
    summary: 'Один метч, ще без переписки',
    value: [
      {
        id: 'cmhx9z1k30000abcd5678ijkl',
        user: olena,
        createdAt: '2026-12-02T15:20:00.000Z',
        lastActivityAt: '2026-12-02T15:20:00.000Z',
        lastMessage: null,
        unread: 0,
      },
    ],
  },
  empty: { summary: 'Метчів ще немає', value: [] },
};

export const SWIPE_ERRORS = {
  self: err('CANNOT_SWIPE_SELF', 'Себе свайпнути не можна', 'targetId'),
  noLiked: err('VALIDATION_ERROR', 'liked — true або false', 'liked'),
  notFound: err('USER_NOT_FOUND', 'Такого користувача немає', 'targetId'),
  already: err('ALREADY_SWIPED', 'Ти вже свайпнув цю людину', 'targetId'),
};

export const MATCH_ERRORS = {
  notYours: err('NOT_YOUR_MATCH', 'Це не твій метч'),
  notFound: err('MATCH_NOT_FOUND', 'Такого метчу немає'),
};
