import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { GroupsModule } from '../groups/groups.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ContributionsController } from './contributions.controller';
import { ContributionRemindersCron } from './contribution-reminders.cron';
import { ContributionsService } from './contributions.service';

@Module({
  imports: [PrismaModule, GroupsModule, NotificationsModule],
  controllers: [ContributionsController],
  providers: [ContributionsService, ContributionRemindersCron],
  exports: [ContributionsService],
})
export class ContributionsModule {}
