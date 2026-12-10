import { err } from '../common/swagger/api-error-examples';

export const MODERATION_ERRORS = {
  reportSelf: err('CANNOT_REPORT_SELF', 'Поскаржитись на себе не можна', 'userId'),
  reason: err('VALIDATION_ERROR', 'Вибери причину: spam, fake, rude або other', 'reason'),
  blockSelf: err('CANNOT_BLOCK_SELF', 'Заблокувати себе не можна', 'userId'),
  userNotFound: err('USER_NOT_FOUND', 'Такого користувача немає', 'userId'),
};

export const REPORT_REQUEST_EXAMPLES = {
  fake: { summary: 'Фейкова анкета', value: { userId: 'cmhx2b7k10003abcd9876wxyz', reason: 'fake' } },
};

export const BLOCK_REQUEST_EXAMPLES = {
  block: { summary: 'Заблокувати', value: { userId: 'cmhx2b7k10003abcd9876wxyz' } },
};
