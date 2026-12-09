import { err } from '../common/swagger/api-error-examples';
import { MAX_MESSAGE_LENGTH } from './message-text';

export const CHAT_ERRORS = {
  badBefore: err('VALIDATION_ERROR', 'Такого повідомлення в цьому чаті немає', 'before'),
  empty: err('MESSAGE_EMPTY', 'Напиши щось', 'text'),
  tooLong: err('MESSAGE_TOO_LONG', `Повідомлення задовге — максимум ${MAX_MESSAGE_LENGTH} символів`, 'text'),
  notYours: err('NOT_YOUR_MATCH', 'Це не твій метч'),
  notFound: err('MATCH_NOT_FOUND', 'Такого метчу немає'),
};

export const SEND_MESSAGE_REQUEST_EXAMPLES = {
  text: { summary: 'Звичайне повідомлення', value: { text: 'Привіт! Ще шукаєш сусіда?' } },
};
