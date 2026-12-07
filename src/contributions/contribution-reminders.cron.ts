import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ContributionStatus, NotificationType, Prisma } from '@prisma/client';
import { EmailService } from '../email/email.service.js';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

function dayStartUtc(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

function plusDaysUtc(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86_400_000);
}

function daysBetweenUtc(from: Date, to: Date): number {
  return Math.round(
    (dayStartUtc(to).getTime() - dayStartUtc(from).getTime()) / 86_400_000,
  );
}

function dec(v: Prisma.Decimal | null | undefined): number {
  return v == null ? 0 : v.toNumber();
}

@Injectable()
export class ContributionRemindersCron {
  private readonly logger = new Logger(ContributionRemindersCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly email: EmailService,
  ) {}

  /**
   * Daily reminder window:
   * - 5 and 4 days before due: in-app + email
   * - 3, 2, 1 days before due: in-app only
   */
  @Cron('0 8 * * *', { timeZone: 'Africa/Kigali' })
  async runDailyContributionReminders() {
    const now = new Date();
    const todayStart = dayStartUtc(now);
    const tomorrowStart = plusDaysUtc(todayStart, 1);
    const day6Start = plusDaysUtc(todayStart, 6); // exclusive upper bound for +5 window
    const reminderDateIso = todayStart.toISOString().slice(0, 10);

    const dueRows = await this.prisma.contribution.findMany({
      where: {
        status: ContributionStatus.PENDING,
        dueDate: { gte: tomorrowStart, lt: day6Start },
        group: { isVerified: true },
      },
      include: {
        user: {
          select: { id: true, fullName: true, email: true, isActive: true },
        },
        group: {
          select: {
            id: true,
            name: true,
            contributionConfig: { select: { currency: true } },
          },
        },
      },
      orderBy: { dueDate: 'asc' },
    });

    if (dueRows.length === 0) return;

    const existingToday = await this.prisma.userNotification.findMany({
      where: {
        type: NotificationType.CONTRIBUTION_DUE_REMINDER,
        createdAt: {
          gte: todayStart,
          lt: plusDaysUtc(todayStart, 1),
        },
      },
      select: { userId: true, metadata: true },
    });

    const alreadySent = new Set<string>();
    for (const row of existingToday) {
      const meta = row.metadata as Record<string, unknown> | null;
      const contributionId =
        meta && typeof meta.contributionId === 'string'
          ? meta.contributionId
          : null;
      const sentDate =
        meta && typeof meta.reminderDateIso === 'string'
          ? meta.reminderDateIso
          : null;
      if (contributionId && sentDate === reminderDateIso) {
        alreadySent.add(`${row.userId}:${contributionId}:${sentDate}`);
      }
    }

    for (const c of dueRows) {
      if (!c.user.isActive) continue;
      const daysUntilDue = daysBetweenUtc(now, c.dueDate);
      if (daysUntilDue < 1 || daysUntilDue > 5) continue;

      const dedupeKey = `${c.userId}:${c.id}:${reminderDateIso}`;
      if (alreadySent.has(dedupeKey)) continue;

      const currency = c.group.contributionConfig?.currency ?? 'RWF';
      const amount = dec(c.amount).toFixed(0);
      await this.notifications.notifyContributionDueReminder({
        userId: c.userId,
        contributionId: c.id,
        groupId: c.groupId,
        groupName: c.group.name,
        amount,
        currency,
        dueDateIso: c.dueDate.toISOString(),
        daysUntilDue,
        reminderDateIso,
      });

      // Day 5 and day 4: email + in-app
      if (daysUntilDue >= 4) {
        try {
          await this.email.sendContributionDueReminderEmail(c.user.email, {
            memberName: c.user.fullName,
            groupName: c.group.name,
            amount,
            currency,
            dueDateIso: c.dueDate.toISOString(),
            daysUntilDue,
          });
        } catch (e) {
          this.logger.error(
            `Failed due-reminder email to ${c.user.email}: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }
    }
  }
}
