import { ArgumentsHost, BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { ApiException } from '../exceptions/api.exception';
import { ApiExceptionFilter } from './api-exception.filter';

/** Runs the filter on an exception and returns what the client would get. */
function respond(exception: unknown) {
  const out: { status?: number; body?: unknown } = {};
  const res = {
    status(code: number) {
      out.status = code;
      return this;
    },
    json(body: unknown) {
      out.body = body;
      return this;
    },
  };
  const host = { switchToHttp: () => ({ getResponse: () => res }) } as unknown as ArgumentsHost;
  new ApiExceptionFilter().catch(exception, host);
  return out;
}

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('db error', { code, clientVersion: 'test' });

describe('ApiExceptionFilter — одна форма {error:{code,message}} для всього', () => {
  beforeAll(() => jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined));
  afterAll(() => jest.restoreAllMocks());

  it('ApiException віддається як є, разом із field', () => {
    expect(respond(new ApiException(409, 'ALREADY_SWIPED', 'Ти вже свайпнув цю людину', 'targetId'))).toEqual({
      status: 409,
      body: { error: { code: 'ALREADY_SWIPED', message: 'Ти вже свайпнув цю людину', field: 'targetId' } },
    });
  });

  it('стандартні помилки Nest — український текст замість англійського', () => {
    expect(respond(new NotFoundException('Cannot GET /nope'))).toEqual({
      status: 404,
      body: { error: { code: 'NOT_FOUND', message: 'Не знайдено' } },
    });
    expect(respond(new ThrottlerException())).toEqual({
      status: 429,
      body: { error: { code: 'TOO_MANY_REQUESTS', message: 'Забагато запитів, спробуй пізніше' } },
    });
  });

  it('текст внутрішньої помилки ніколи не потрапляє клієнту', () => {
    const res = respond(new BadRequestException('Unexpected token } in JSON at position 12'));
    expect(res).toEqual({ status: 400, body: { error: { code: 'BAD_REQUEST', message: 'Невірний формат запиту' } } });
    expect(JSON.stringify(respond(new Error('connect ECONNREFUSED 127.0.0.1:5432')))).not.toContain('ECONNREFUSED');
  });

  it('гонки запитів у базі: P2025 → 404, P2002 → 409, решта → 500', () => {
    expect(respond(prismaError('P2025'))).toEqual({ status: 404, body: { error: { code: 'NOT_FOUND', message: 'Не знайдено' } } });
    expect(respond(prismaError('P2002')).status).toBe(409);
    expect(respond(prismaError('P2002')).body).toMatchObject({ error: { code: 'CONFLICT' } });
    expect(respond(prismaError('P1001'))).toEqual({
      status: 500,
      body: { error: { code: 'INTERNAL_ERROR', message: 'Щось пішло не так, спробуй ще раз' } },
    });
  });

  it('завеликий запит від body-parser — 413', () => {
    expect(respond({ type: 'entity.too.large', status: 413 })).toEqual({
      status: 413,
      body: { error: { code: 'PAYLOAD_TOO_LARGE', message: 'Забагато даних у запиті' } },
    });
  });
});
