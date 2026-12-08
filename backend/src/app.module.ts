import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { BoostModule } from './boost/boost.module';
import { ChatModule } from './chat/chat.module';
import { HttpThrottlerGuard } from './common/guards/http-throttler.guard';
import { FeedModule } from './feed/feed.module';
import { MailModule } from './mail/mail.module';
import { ModerationModule } from './moderation/moderation.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProfileModule } from './profile/profile.module';
import { SwipesModule } from './swipes/swipes.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Default limit per IP; auth routes set stricter ones with @Throttle.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    PrismaModule,
    MailModule,
    SwipesModule,
    AuthModule,
    ProfileModule,
    FeedModule,
    BoostModule,
    ChatModule,
    ModerationModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: HttpThrottlerGuard }],
})
export class AppModule {}
