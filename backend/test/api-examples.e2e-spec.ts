import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers';

/** Endpoints of KAN-52/53/54 whose Swagger examples must match what the API really returns. */
const PATHS = ['/feed', '/swipes', '/matches', '/matches/{id}', '/boost'];

type Method = 'get' | 'post' | 'delete';
type Responses = Record<string, { content?: Record<string, { examples?: Record<string, { value: unknown }> }> }>;

describe('Приклади у Swagger відповідають реальним відповідям (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: Awaited<ReturnType<typeof createApp>>['http'];
  let doc: OpenAPIObject;
  let me: string;
  let newbie: string;

  const habits = { sleep: 'early', clean: 4, smoking: false, guests: 'rarely' };
  const looking = { roommateGender: 'any', housing: 'any', budget: [2000, 5000] };

  async function user(id: string, onboarded = true) {
    await prisma.user.create({ data: { id, email: `${id}@lpnu.ua`, passwordHash: 'x', name: id, verified: true, onboarded } });
    await prisma.profile.create({
      data: { userId: id, university: 'lpnu', gender: 'male', birthDate: new Date('2007-05-14'), course: 1, habits, looking },
    });
    await prisma.photo.create({ data: { userId: id, file: `${id}.webp`, position: 0 } });
    return app.get(JwtService, { strict: false }).sign({ sub: id, ver: 0 });
  }

  const responses = (path: string, method: Method) => (doc.paths[path] as Record<Method, { responses: Responses }>)[method].responses;
  const examples = (path: string, method: Method, status: number) =>
    responses(path, method)[String(status)]?.content?.['application/json']?.examples ?? {};
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeEach(async () => {
    ({ app, prisma, http } = await createApp());
    doc = SwaggerModule.createDocument(app, new DocumentBuilder().addBearerAuth().build());
    me = await user('u_me');
    newbie = await user('u_newbie', false);
  });

  afterEach(async () => {
    await app.close();
  });

  it('кожен приклад помилки дослівно збігається з реальною відповіддю, і жоден не пропущено', async () => {
    await user('u_other');
    await http().post('/swipes').set(as(me)).send({ targetId: 'u_other', liked: true }).expect(201);
    const a = await user('u_a');
    const b = await user('u_b');
    await http().post('/swipes').set(as(a)).send({ targetId: 'u_b', liked: true }).expect(201);
    const othersMatch = (await http().post('/swipes').set(as(b)).send({ targetId: 'u_a', liked: true }).expect(201)).body.match.id;

    const cases: [string, Method, number, string, () => Promise<{ status: number; body: unknown }>][] = [
      ['/feed', 'get', 401, 'UNAUTHORIZED', () => http().get('/feed')],
      ['/feed', 'get', 401, 'TOKEN_INVALID', () => http().get('/feed').set(as('not.a.token'))],
      ['/feed', 'get', 403, 'PROFILE_INCOMPLETE', () => http().get('/feed').set(as(newbie))],
      ['/feed', 'get', 400, 'VALIDATION_ERROR (limit)', () => http().get('/feed?limit=0').set(as(me))],
      ['/feed', 'get', 400, 'VALIDATION_ERROR (budgetFrom)', () => http().get('/feed?budgetFrom=5000&budgetTo=1000').set(as(me))],
      ['/feed', 'get', 400, 'VALIDATION_ERROR (university)', () => http().get('/feed?university=harvard').set(as(me))],

      ['/swipes', 'post', 401, 'UNAUTHORIZED', () => http().post('/swipes').send({ targetId: 'u_other', liked: true })],
      ['/swipes', 'post', 401, 'TOKEN_INVALID', () => http().post('/swipes').set(as('not.a.token')).send({})],
      ['/swipes', 'post', 400, 'CANNOT_SWIPE_SELF (targetId)', () => http().post('/swipes').set(as(me)).send({ targetId: 'u_me', liked: true })],
      ['/swipes', 'post', 400, 'VALIDATION_ERROR (liked)', () => http().post('/swipes').set(as(me)).send({ targetId: 'u_other' })],
      ['/swipes', 'post', 403, 'PROFILE_INCOMPLETE', () => http().post('/swipes').set(as(newbie)).send({ targetId: 'u_other', liked: true })],
      ['/swipes', 'post', 404, 'USER_NOT_FOUND (targetId)', () => http().post('/swipes').set(as(me)).send({ targetId: 'nobody', liked: true })],
      ['/swipes', 'post', 409, 'ALREADY_SWIPED (targetId)', () => http().post('/swipes').set(as(me)).send({ targetId: 'u_other', liked: false })],

      ['/matches', 'get', 401, 'UNAUTHORIZED', () => http().get('/matches')],
      ['/matches', 'get', 401, 'TOKEN_INVALID', () => http().get('/matches').set(as('not.a.token'))],

      ['/matches/{id}', 'delete', 401, 'UNAUTHORIZED', () => http().delete(`/matches/${othersMatch}`)],
      ['/matches/{id}', 'delete', 401, 'TOKEN_INVALID', () => http().delete(`/matches/${othersMatch}`).set(as('not.a.token'))],
      ['/matches/{id}', 'delete', 403, 'NOT_YOUR_MATCH', () => http().delete(`/matches/${othersMatch}`).set(as(me))],
      ['/matches/{id}', 'delete', 404, 'MATCH_NOT_FOUND', () => http().delete('/matches/nope').set(as(me))],

      ['/boost', 'get', 401, 'UNAUTHORIZED', () => http().get('/boost')],
      ['/boost', 'get', 401, 'TOKEN_INVALID', () => http().get('/boost').set(as('not.a.token'))],
      ['/boost', 'post', 401, 'UNAUTHORIZED', () => http().post('/boost').send({ plan: 'week' })],
      ['/boost', 'post', 401, 'TOKEN_INVALID', () => http().post('/boost').set(as('not.a.token')).send({ plan: 'week' })],
      ['/boost', 'post', 400, 'VALIDATION_ERROR (plan)', () => http().post('/boost').set(as(me)).send({ plan: 'year' })],
      ['/boost', 'post', 403, 'PROFILE_INCOMPLETE', () => http().post('/boost').set(as(newbie)).send({ plan: 'week' })],
    ];

    for (const [path, method, status, key, call] of cases) {
      const res = await call();
      expect({ path, method, key, status: res.status }).toEqual({ path, method, key, status });
      expect({ path, method, key, body: res.body }).toEqual({ path, method, key, body: examples(path, method, status)[key]?.value });
    }

    const documented = PATHS.flatMap((path) =>
      (['get', 'post', 'delete'] as Method[])
        .filter((m) => (doc.paths[path] as Record<string, unknown>)?.[m])
        .flatMap((m) =>
          Object.keys(responses(path, m))
            .filter((s) => Number(s) >= 400)
            .flatMap((s) => Object.keys(examples(path, m, Number(s))).map((k) => `${m} ${path} ${s} ${k}`)),
        ),
    );
    const tested = cases.map(([path, m, s, k]) => `${m} ${path} ${s} ${k}`);
    expect(documented.sort()).toEqual(tested.sort());
  });

  it('приклади успішних відповідей мають ті самі поля, що й реальні', async () => {
    const other = await user('u_other');
    await http().post('/swipes').set(as(other)).send({ targetId: 'u_me', liked: true }).expect(201);

    const keys = (o: unknown) => Object.keys(o as object).sort();

    const feed = await http().get('/feed').set(as(me)).expect(200);
    const feedExample = examples('/feed', 'get', 200).found.value as { items: object[] };
    expect(keys(feed.body.items[0])).toEqual(keys(feedExample.items[0]));

    const swipe = await http().post('/swipes').set(as(me)).send({ targetId: 'u_other', liked: true }).expect(201);
    const swipeExample = examples('/swipes', 'post', 201).match.value as { match: { user: object } };
    expect(keys(swipe.body.match)).toEqual(keys(swipeExample.match));
    expect(keys(swipe.body.match.user)).toEqual(keys(swipeExample.match.user));

    const matches = await http().get('/matches').set(as(me)).expect(200);
    expect(keys(matches.body[0])).toEqual(keys((examples('/matches', 'get', 200).list.value as object[])[0]));

    const boost = await http().post('/boost').set(as(me)).send({ plan: 'week' }).expect(200);
    expect(keys(boost.body)).toEqual(keys(examples('/boost', 'post', 200).active.value));
    expect(keys(boost.body)).toEqual(keys(examples('/boost', 'get', 200).none.value));
  });

  it('у запитів є приклади: тіла POST /swipes, POST /boost і параметри GET /feed', () => {
    type Op = { requestBody?: { content: Record<string, { examples?: object }> }; parameters?: { name: string; example?: unknown; schema?: { example?: unknown } }[] };
    const op = (path: string, m: Method) => (doc.paths[path] as Record<Method, Op>)[m];

    expect(Object.keys(op('/swipes', 'post').requestBody!.content['application/json'].examples!)).toEqual(['like', 'dislike']);
    expect(Object.keys(op('/boost', 'post').requestBody!.content['application/json'].examples!)).toEqual(['week']);

    const feedParams = op('/feed', 'get').parameters!;
    for (const name of ['university', 'roommateGender', 'housing', 'budgetFrom', 'budgetTo', 'course']) {
      const p = feedParams.find((x) => x.name === name)!;
      expect({ name, example: p.example ?? p.schema?.example }).toEqual({ name, example: expect.anything() });
    }
  });
});
