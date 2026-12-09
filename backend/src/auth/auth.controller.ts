import { Body, Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { ApiAuthErrors, ApiErrorExamples, COMMON_ERRORS } from '../common/swagger/api-error-examples';
import { AUTH_ERRORS as E } from './auth.examples';
import { AuthService } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResendCodeDto } from './dto/resend-code.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { AuthResultDto, DeletedDto, SentDto, UserDto } from './dto/responses.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post('register')
  @ApiOperation({ summary: 'Реєстрація', description: 'Створює користувача і надсилає 6-значний код на пошту.' })
  @ApiResponse({ status: 201, type: SentDto })
  @ApiErrorExamples(400, E.emailNotStudent, E.weakPassword, E.invalidName)
  @ApiErrorExamples(409, E.emailTaken)
  @ApiErrorExamples(429, E.resendTooSoon, COMMON_ERRORS.tooManyRequests)
  @ApiErrorExamples(503, E.mailFailed)
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('verify-email')
  @HttpCode(200)
  @ApiOperation({ summary: 'Підтвердження пошти', description: 'Перевіряє код і повертає JWT.' })
  @ApiResponse({ status: 200, type: AuthResultDto })
  @ApiErrorExamples(400, E.codeFormat, E.codeWrong, E.codeExpired, E.emailNotStudent)
  @ApiErrorExamples(429, E.tooManyAttempts, COMMON_ERRORS.tooManyRequests)
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.auth.verifyEmail(dto);
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post('resend-code')
  @HttpCode(200)
  @ApiOperation({ summary: 'Надіслати код ще раз', description: 'Не частіше ніж раз на 60 секунд.' })
  @ApiResponse({ status: 200, type: SentDto })
  @ApiErrorExamples(400, E.alreadyVerified, E.emailNotStudent)
  @ApiErrorExamples(404, E.emailUnknown)
  @ApiErrorExamples(429, E.resendTooSoon, COMMON_ERRORS.tooManyRequests)
  @ApiErrorExamples(503, E.mailFailed)
  resendCode(@Body() dto: ResendCodeDto) {
    return this.auth.resendCode(dto.email);
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Вхід' })
  @ApiResponse({ status: 200, type: AuthResultDto })
  @ApiErrorExamples(401, E.invalidCredentials)
  @ApiErrorExamples(403, E.emailNotVerified)
  @ApiErrorExamples(429, COMMON_ERRORS.tooManyRequests)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('change-password')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Змінити пароль',
    description:
      'Лише для залогінених. Після зміни всі старі токени стають недійсними — на інших пристроях користувача викидає з акаунта. ' +
      'Фронт має зберегти новий `accessToken` з відповіді.',
  })
  @ApiResponse({ status: 200, type: AuthResultDto, description: 'Новий токен' })
  @ApiErrorExamples(400, E.wrongCurrentPassword, E.weakNewPassword, E.samePassword)
  @ApiAuthErrors()
  @ApiErrorExamples(429, COMMON_ERRORS.tooManyRequests)
  changePassword(@CurrentUser() user: User, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user, dto);
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post('forgot-password')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Забули пароль — надіслати код',
    description:
      'Завжди відповідає `{ sent: true }`, навіть якщо такої пошти немає, — так не можна перевірити, хто зареєстрований. ' +
      'Якщо пошта є й підтверджена — приходить лист «Відновлення пароля» з 6-значним кодом (не частіше ніж раз на 60 с).',
  })
  @ApiResponse({ status: 200, type: SentDto })
  @ApiErrorExamples(400, E.emailNotStudent)
  @ApiErrorExamples(429, COMMON_ERRORS.tooManyRequests)
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto);
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('reset-password')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Новий пароль за кодом з листа',
    description:
      'Код діє 10 хвилин, 5 спроб. Після зміни всі старі токени недійсні; у відповіді — новий токен (користувач одразу залогінений).',
  })
  @ApiResponse({ status: 200, type: AuthResultDto })
  @ApiErrorExamples(400, E.codeFormat, E.codeWrong, E.codeExpired, E.weakNewPassword)
  @ApiErrorExamples(429, E.tooManyAttempts, COMMON_ERRORS.tooManyRequests)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Patch('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Змінити ім’я' })
  @ApiResponse({ status: 200, type: UserDto })
  @ApiErrorExamples(400, E.invalidName)
  @ApiAuthErrors()
  updateMe(@CurrentUser() user: User, @Body() dto: UpdateMeDto) {
    return this.auth.updateMe(user, dto);
  }

  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Delete('me')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Видалити акаунт',
    description:
      'Назавжди: користувач, анкета, фото (і файли), коди. Потрібен поточний пароль. Після цього на ту саму пошту можна зареєструватися знову.',
  })
  @ApiResponse({ status: 200, type: DeletedDto })
  @ApiErrorExamples(400, E.wrongPassword)
  @ApiAuthErrors()
  deleteMe(@CurrentUser() user: User, @Body() dto: DeleteAccountDto) {
    return this.auth.deleteAccount(user, dto);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Поточний користувач' })
  @ApiResponse({ status: 200, type: UserDto })
  @ApiAuthErrors()
  me(@CurrentUser() user: User) {
    return this.auth.toUserDto(user);
  }
}
