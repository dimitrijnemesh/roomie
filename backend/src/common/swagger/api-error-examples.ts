import { ApiResponse } from '@nestjs/swagger';
import { ApiErrorDto } from '../../auth/dto/responses.dto';

export interface ErrorExample {
  code: string;
  message: string;
  field?: string;
  /** Example name in Swagger when the same code and field have several messages. */
  name?: string;
}

export const err = (code: string, message: string, field?: string, name?: string): ErrorExample => ({ code, message, field, name });

/** Errors many protected endpoints share. */
export const COMMON_ERRORS = {
  unauthorized: err('UNAUTHORIZED', 'Потрібно увійти'),
  tokenInvalid: err('TOKEN_INVALID', 'Сесія закінчилась, увійди знову'),
  profileIncomplete: err('PROFILE_INCOMPLETE', 'Спершу заповни анкету'),
  /** From the HTTP rate limiter (ThrottlerGuard) via ApiExceptionFilter. */
  tooManyRequests: err('TOO_MANY_REQUESTS', 'Забагато запитів, спробуй пізніше'),
};

/** Swagger key of an example: the code, plus the field when one code has several examples. */
export const exampleKey = (e: ErrorExample) => e.name ?? (e.field ? `${e.code} (${e.field})` : e.code);

/**
 * One Swagger response with a ready example for every error it can return, in exactly the shape
 * the API sends: `{error: {code, message, field?}}`. A test compares these examples with real responses.
 */
export function ApiErrorExamples(status: number, ...errors: ErrorExample[]) {
  return ApiResponse({
    status,
    type: ApiErrorDto,
    description: errors.map(exampleKey).join(' · '),
    examples: Object.fromEntries(
      errors.map((e) => [
        exampleKey(e),
        {
          summary: e.message,
          value: { error: e.field ? { code: e.code, message: e.message, field: e.field } : { code: e.code, message: e.message } },
        },
      ]),
    ),
  });
}

/** 401 for every endpoint behind the JWT guard. */
export const ApiAuthErrors = () => ApiErrorExamples(401, COMMON_ERRORS.unauthorized, COMMON_ERRORS.tokenInvalid);
