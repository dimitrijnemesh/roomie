import { ApiException } from '../common/exceptions/api.exception';
import { MAX_MESSAGE_LENGTH, messageText } from './message-text';

/** The error code messageText threw, or null if it didn't throw. */
function errorCode(raw: unknown): string | null {
  try {
    messageText(raw);
    return null;
  } catch (e) {
    return e instanceof ApiException ? e.code : 'OTHER';
  }
}

describe('messageText', () => {
  it('прибирає пробіли по краях, але не всередині', () => {
    expect(messageText('  Привіт,   як ти?  \n')).toBe('Привіт,   як ти?');
  });

  it('порожній текст, самі пробіли або не рядок — MESSAGE_EMPTY', () => {
    expect(errorCode('')).toBe('MESSAGE_EMPTY');
    expect(errorCode('   \n\t ')).toBe('MESSAGE_EMPTY');
    expect(errorCode(undefined)).toBe('MESSAGE_EMPTY');
    expect(errorCode(42)).toBe('MESSAGE_EMPTY');
  });

  it('рівно 2000 символів можна, 2001 — MESSAGE_TOO_LONG', () => {
    expect(messageText('а'.repeat(MAX_MESSAGE_LENGTH))).toHaveLength(MAX_MESSAGE_LENGTH);
    expect(errorCode('а'.repeat(MAX_MESSAGE_LENGTH + 1))).toBe('MESSAGE_TOO_LONG');
  });

  it('емодзі рахується як один символ, як у базі', () => {
    const emojis = '😀'.repeat(MAX_MESSAGE_LENGTH);
    expect(emojis.length).toBe(MAX_MESSAGE_LENGTH * 2);
    expect(errorCode(emojis)).toBeNull();
    expect(errorCode(emojis + '😀')).toBe('MESSAGE_TOO_LONG');
  });
});
