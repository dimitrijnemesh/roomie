import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { ApiException } from '../common/exceptions/api.exception';
import { MailService } from '../mail/mail.service';
import { removeFile } from '../profile/photos.storage';
import { PrismaService } from '../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { AuthResultDto, UserDto } from './dto/responses.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';

const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;
const BCRYPT_ROUNDS = 10;
const DUMMY_HASH = bcrypt.hashSync('roomie-timing-dummy', BCRYPT_ROUNDS);

/** verify — sign-up code; reset — forgotten-password code. */
type CodePurpose = 'verify' | 'reset';
const codeKey = (email: string, purpose: CodePurpose) => ({ email_purpose: { email, purpose } });

/**
 * Accounts of Roomie: sign-up with a university email, the 6-digit email code, login,
 * password change and reset, profile name and account deletion.
 *
 * Shared rules:
 * - passwords and email codes are stored only as bcrypt hashes;
 * - a code lives 10 minutes and allows 5 wrong attempts, a new one can be sent once a minute;
 * - every token carries the user's `tokenVersion`; changing or resetting the password bumps it,
 *   which logs the user out on all other devices.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
  ) {}

  /**
   * Creates an unconfirmed account and emails a 6-digit code.
   *
   * Signing up again with an email that was never confirmed is allowed: it replaces the name and
   * password and sends a new code, so a typo in the first attempt doesn't lock the email forever.
   *
   * @param dto - email (already checked against the list of Lviv university domains), password, name
   * @returns `{ sent: true }` once the code is saved and the email is sent
   * @throws ApiException 409 `EMAIL_TAKEN` — the email already has a confirmed account
   * @throws ApiException 429 `RESEND_TOO_SOON` — repeated sign-up less than a minute after the last code
   * @throws ApiException 503 `MAIL_SEND_FAILED` — the email could not be sent; the user can retry right away
   */
  async register(dto: RegisterDto): Promise<{ sent: true }> {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing?.verified) {
      throw new ApiException(409, 'EMAIL_TAKEN', 'Ця пошта вже зареєстрована — спробуй увійти');
    }

    // Re-registering an unconfirmed email re-sends the code — same 60 s cooldown as resend-code,
    // otherwise anyone could flood someone's inbox.
    if (existing) await this.assertResendAllowed(existing.email, 'verify');

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const user = existing
      ? await this.prisma.user.update({ where: { id: existing.id }, data: { passwordHash, name: dto.name } })
      : await this.prisma.user.create({ data: { email: dto.email, passwordHash, name: dto.name } });

    await this.issueCode(user, 'verify');
    return { sent: true };
  }

  /**
   * Confirms the email with the code from the letter and logs the user in.
   *
   * The account is marked verified and the code is deleted in one transaction, so a used code
   * can never be entered a second time.
   *
   * @param dto - email and the 6-digit code
   * @returns a JWT and the user
   * @throws ApiException 400 `CODE_INVALID` — wrong code, or no code was sent to this email
   * @throws ApiException 400 `CODE_EXPIRED` — the code is older than 10 minutes
   * @throws ApiException 429 `TOO_MANY_ATTEMPTS` — 5 wrong attempts; a new code is needed
   */
  async verifyEmail(dto: VerifyEmailDto): Promise<AuthResultDto> {
    await this.checkCode(dto.email, 'verify', dto.code);

    const [user] = await this.prisma.$transaction([
      this.prisma.user.update({ where: { email: dto.email }, data: { verified: true } }),
      this.prisma.emailCode.delete({ where: codeKey(dto.email, 'verify') }),
    ]);

    return this.authResult(user);
  }

  /**
   * Sends a new sign-up code; the previous one stops working and the attempt counter starts over.
   *
   * @param email - email of an account that is not confirmed yet
   * @returns `{ sent: true }`
   * @throws ApiException 404 `USER_NOT_FOUND` — nobody signed up with this email
   * @throws ApiException 400 `ALREADY_VERIFIED` — the email is confirmed, the user should log in
   * @throws ApiException 429 `RESEND_TOO_SOON` — less than a minute since the last code
   * @throws ApiException 503 `MAIL_SEND_FAILED` — the email could not be sent; the user can retry right away
   */
  async resendCode(email: string): Promise<{ sent: true }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new ApiException(404, 'USER_NOT_FOUND', 'Такої пошти немає — зареєструйся');
    if (user.verified) throw new ApiException(400, 'ALREADY_VERIFIED', 'Пошта вже підтверджена — увійди');

    await this.assertResendAllowed(email, 'verify');
    await this.issueCode(user, 'verify');
    return { sent: true };
  }

  /**
   * Logs in with email and password.
   *
   * A wrong password and an unknown email give the same error, and bcrypt runs in both cases
   * (against a dummy hash when there is no user). Otherwise the message or the response time
   * would tell anyone which students use Roomie.
   *
   * @param dto - email and password
   * @returns a JWT and the user
   * @throws ApiException 401 `INVALID_CREDENTIALS` — no such account or wrong password (one message for both)
   * @throws ApiException 403 `EMAIL_NOT_VERIFIED` — password is right but the email isn't confirmed;
   *   the frontend sends the user to `/verify`
   */
  async login(dto: LoginDto): Promise<AuthResultDto> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    // One answer for "no such account" and "wrong password", and a bcrypt check in both cases,
    // so neither the message nor the response time tells whether an email is registered.
    const ok = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new ApiException(401, 'INVALID_CREDENTIALS', 'Невірна пошта або пароль');
    if (!user.verified) throw new ApiException(403, 'EMAIL_NOT_VERIFIED', 'Спочатку підтверди пошту');

    return this.authResult(user);
  }

  /**
   * Changes the password of a logged-in user and logs them out everywhere else.
   *
   * The current password is asked again so a phone left unlocked can't be used to take over
   * the account. `tokenVersion` goes up, so every older token stops working; the caller gets
   * a fresh token in the response and stays logged in.
   *
   * @param user - the user from the JWT guard
   * @param dto - current password and the new one (same rules as at sign-up)
   * @returns a new JWT and the user
   * @throws ApiException 400 `WRONG_PASSWORD` (field `currentPassword`) — current password doesn't match
   * @throws ApiException 400 `SAME_PASSWORD` (field `newPassword`) — new password equals the current one
   * @throws ApiException 401 `TOKEN_INVALID` — the password was changed in parallel from another device
   */
  async changePassword(user: User, dto: ChangePasswordDto): Promise<AuthResultDto> {
    const ok = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!ok) throw new ApiException(400, 'WRONG_PASSWORD', 'Поточний пароль неправильний', 'currentPassword');
    if (await bcrypt.compare(dto.newPassword, user.passwordHash)) {
      throw new ApiException(400, 'SAME_PASSWORD', 'Новий пароль має відрізнятися від поточного', 'newPassword');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    // Conditional on the version the guard saw, so two parallel changes can't both succeed.
    const { count } = await this.prisma.user.updateMany({
      where: { id: user.id, tokenVersion: user.tokenVersion },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });
    if (count === 0) throw new ApiException(401, 'TOKEN_INVALID', 'Сесія закінчилась, увійди знову');

    const updated = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    return this.authResult(updated);
  }

  /**
   * Always the same answer, whether the email is registered or not, so nobody can check
   * who uses Roomie. The email is sent in the background so the response time doesn't tell either.
   */
  async forgotPassword(dto: ForgotPasswordDto): Promise<{ sent: true }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user?.verified) return { sent: true };

    const last = await this.prisma.emailCode.findUnique({ where: codeKey(user.email, 'reset') });
    if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) return { sent: true };

    this.issueCode(user, 'reset').catch((e) => this.logger.error(`Лист відновлення не надіслано: ${e}`));
    return { sent: true };
  }

  /**
   * Sets a new password with the code from the "forgot password" email and logs the user in.
   *
   * A reset code is a separate kind of code: a sign-up code can't reset a password and the other
   * way round. Whoever reset the password may not be the only one who knew the old one, so all
   * other sessions are ended (`tokenVersion` goes up).
   *
   * @param dto - email, the 6-digit reset code and the new password
   * @returns a JWT and the user
   * @throws ApiException 400 `CODE_INVALID` / `CODE_EXPIRED`, 429 `TOO_MANY_ATTEMPTS` — same code rules as at sign-up
   */
  async resetPassword(dto: ResetPasswordDto): Promise<AuthResultDto> {
    await this.checkCode(dto.email, 'reset', dto.code);

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    // New password and a new token version: every device that was logged in gets logged out.
    const [user] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { email: dto.email },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      }),
      this.prisma.emailCode.delete({ where: codeKey(dto.email, 'reset') }),
    ]);

    return this.authResult(user);
  }

  async updateMe(user: User, dto: UpdateMeDto): Promise<UserDto> {
    const updated = await this.prisma.user.update({ where: { id: user.id }, data: { name: dto.name } });
    return this.toUserDto(updated);
  }

  /** Deletes the user and everything about them: profile and photos (rows and files), codes. */
  async deleteAccount(user: User, dto: DeleteAccountDto): Promise<{ deleted: true }> {
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new ApiException(400, 'WRONG_PASSWORD', 'Пароль неправильний', 'password');

    const photos = await this.prisma.photo.findMany({ where: { userId: user.id }, select: { file: true } });
    await this.prisma.$transaction([
      this.prisma.emailCode.deleteMany({ where: { email: user.email } }),
      // Profile and photo rows go with the user (onDelete: Cascade).
      this.prisma.user.delete({ where: { id: user.id } }),
    ]);
    await Promise.all(photos.map((p) => removeFile(p.file)));

    return { deleted: true };
  }

  /** Same rules for every code: 10 minutes, 5 attempts, only the hash is stored. */
  private async checkCode(email: string, purpose: CodePurpose, code: string) {
    const record = await this.prisma.emailCode.findUnique({ where: codeKey(email, purpose) });
    if (!record) throw new ApiException(400, 'CODE_INVALID', 'Код неправильний — перевір і спробуй ще раз', 'code');
    if (record.expiresAt < new Date()) {
      throw new ApiException(400, 'CODE_EXPIRED', 'Код прострочений — надішли новий', 'code');
    }
    if (record.attempts >= CODE_MAX_ATTEMPTS) {
      throw new ApiException(429, 'TOO_MANY_ATTEMPTS', 'Забагато спроб — надішли новий код', 'code');
    }

    if (!(await bcrypt.compare(code, record.codeHash))) {
      await this.prisma.emailCode.update({ where: codeKey(email, purpose), data: { attempts: { increment: 1 } } });
      throw new ApiException(400, 'CODE_INVALID', 'Код неправильний — перевір і спробуй ще раз', 'code');
    }
  }

  private async assertResendAllowed(email: string, purpose: CodePurpose) {
    const last = await this.prisma.emailCode.findUnique({ where: codeKey(email, purpose) });
    if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) {
      throw new ApiException(429, 'RESEND_TOO_SOON', 'Зачекай хвилину перед повторною відправкою');
    }
  }

  toUserDto(user: User): UserDto {
    const { id, email, name, verified, onboarded } = user;
    return { id, email, name, verified, onboarded };
  }

  private async issueCode(user: User, purpose: CodePurpose) {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const codeHash = await bcrypt.hash(code, BCRYPT_ROUNDS);
    const data = { codeHash, expiresAt: new Date(Date.now() + CODE_TTL_MS), attempts: 0, createdAt: new Date() };

    await this.prisma.emailCode.upsert({
      where: codeKey(user.email, purpose),
      create: { email: user.email, purpose, ...data },
      update: data,
    });

    try {
      if (purpose === 'reset') await this.mail.sendPasswordResetCode(user.email, user.name, code);
      else await this.mail.sendVerificationCode(user.email, user.name, code);
    } catch (e) {
      // The code never reached the user: drop it, so the one-minute resend limit doesn't block a retry.
      await this.prisma.emailCode.deleteMany({ where: { email: user.email, purpose } });
      this.logger.error(`Лист із кодом не надіслано (${purpose} → ${user.email}): ${e}`);
      throw new ApiException(503, 'MAIL_SEND_FAILED', 'Не вдалося надіслати лист — спробуй ще раз');
    }
  }

  private async authResult(user: User): Promise<AuthResultDto> {
    const accessToken = await this.jwt.signAsync({ sub: user.id, ver: user.tokenVersion });
    return { accessToken, user: this.toUserDto(user) };
  }
}

