import { ApiException } from '../common/exceptions/api.exception';

/** Longest message in characters. The messages table has the same CHECK. */
export const MAX_MESSAGE_LENGTH = 2000;

/** How many messages one history page returns. */
export const MESSAGES_PAGE_SIZE = 30;

/**
 * Trims the text and checks its length; returns the text to save.
 * Messages also come through the WebSocket, where DTO validation doesn't run, so the service
 * calls this every time. Length is counted in characters like Postgres `char_length`:
 * an emoji is one character, not two.
 */
export function messageText(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) throw new ApiException(400, 'MESSAGE_EMPTY', 'Напиши щось', 'text');
  if ([...text].length > MAX_MESSAGE_LENGTH) {
    throw new ApiException(400, 'MESSAGE_TOO_LONG', `Повідомлення задовге — максимум ${MAX_MESSAGE_LENGTH} символів`, 'text');
  }
  return text;
}
