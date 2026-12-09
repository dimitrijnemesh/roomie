import { err } from '../common/swagger/api-error-examples';
import { EMAIL_ERROR, NAME_ERROR, PASSWORD_ERROR } from './dto/register.dto';

export const AUTH_ERRORS = {
  emailNotStudent: err('EMAIL_NOT_STUDENT', EMAIL_ERROR, 'email'),
  weakPassword: err('WEAK_PASSWORD', PASSWORD_ERROR, 'password'),
  weakNewPassword: err('WEAK_PASSWORD', PASSWORD_ERROR, 'newPassword'),
  invalidName: err('INVALID_NAME', NAME_ERROR, 'name'),
  emailTaken: err('EMAIL_TAKEN', 'Ця пошта вже зареєстрована — спробуй увійти'),
  mailFailed: err('MAIL_SEND_FAILED', 'Не вдалося надіслати лист — спробуй ще раз'),
  codeFormat: err('CODE_INVALID', 'Код — 6 цифр', 'code', 'CODE_INVALID (не 6 цифр)'),
  codeWrong: err('CODE_INVALID', 'Код неправильний — перевір і спробуй ще раз', 'code', 'CODE_INVALID (неправильний)'),
  codeExpired: err('CODE_EXPIRED', 'Код прострочений — надішли новий', 'code'),
  tooManyAttempts: err('TOO_MANY_ATTEMPTS', 'Забагато спроб — надішли новий код', 'code'),
  alreadyVerified: err('ALREADY_VERIFIED', 'Пошта вже підтверджена — увійди'),
  emailUnknown: err('USER_NOT_FOUND', 'Такої пошти немає — зареєструйся'),
  resendTooSoon: err('RESEND_TOO_SOON', 'Зачекай хвилину перед повторною відправкою'),
  invalidCredentials: err('INVALID_CREDENTIALS', 'Невірна пошта або пароль'),
  emailNotVerified: err('EMAIL_NOT_VERIFIED', 'Спочатку підтверди пошту'),
  wrongCurrentPassword: err('WRONG_PASSWORD', 'Поточний пароль неправильний', 'currentPassword'),
  samePassword: err('SAME_PASSWORD', 'Новий пароль має відрізнятися від поточного', 'newPassword'),
  wrongPassword: err('WRONG_PASSWORD', 'Пароль неправильний', 'password'),
};
