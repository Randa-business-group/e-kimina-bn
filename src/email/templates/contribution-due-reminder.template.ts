import { getEmailConfig } from '../email.config.js';
import { renderTemplate } from './base.template.js';

export function renderContributionDueReminderEmail(args: {
  memberName: string;
  groupName: string;
  amount: string;
  currency: string;
  dueDateIso: string;
  daysUntilDue: number;
}): string {
  const { frontendUrl, appName } = getEmailConfig();
  const depositsUrl = `${frontendUrl}/dashboard/deposits`;
  const dueDate = args.dueDateIso.slice(0, 10);
  const dayLabel =
    args.daysUntilDue === 1 ? '1 day' : `${args.daysUntilDue} days`;

  const bodyHtml = `
    <h2 style="color: #0E7A4D; margin-bottom: 20px;">Contribution reminder</h2>
    <p>Hello ${escapeHtml(args.memberName)},</p>
    <p>Your contribution in <strong>${escapeHtml(args.groupName)}</strong> is due in <strong>${escapeHtml(dayLabel)}</strong>.</p>
    <p><strong>Amount:</strong> ${escapeHtml(args.amount)} ${escapeHtml(args.currency)}<br />
    <strong>Due date:</strong> ${escapeHtml(dueDate)}</p>
    <div style="text-align: center; margin: 30px 0;">
      <a href="${depositsUrl}" style="background-color: #0E7A4D; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold;">Pay now</a>
    </div>
    <p style="color: #666; font-size: 14px;">Open ${escapeHtml(appName)} to pay from your deposits page and avoid late penalties.</p>
  `;

  return renderTemplate(bodyHtml);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

