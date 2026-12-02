import { ScheduledNotificationService } from '../../services/scheduledNotificationService.js';
import { NotificationService } from '../../services/notificationService.js';

/**
 * Registro de jobs programados. Una sola fuente para el dispatcher, las corridas manuales y las demos.
 *
 * - `hour`: hora (0-23) de la zona del producto (ART) en que corre el job, una vez por día.
 * - `global`: el job no recorre usuarios; `run` se ejecuta una sola vez.
 * - `notificationType`: tipo de notificación que produce el job; el runner lo usa para empujar los push pendientes.
 *
 * `run` de los jobs por usuario recibe el contexto `{ userIds, localDate, now, deadline }`.
 */
export const JOB_REGISTRY = {
  'expire-notifications': {
    hour: 2,
    global: true,
    run: () => NotificationService.deleteExpired(),
  },
  'due-tasks': {
    hour: 10,
    notificationType: 'due_task',
    run: context => ScheduledNotificationService.checkDueTasks(context),
  },
  'due-goals': {
    hour: 11,
    notificationType: 'due_goal',
    run: context => ScheduledNotificationService.checkDueGoals(context),
  },
  'overdue-tasks': {
    hour: 12,
    notificationType: 'overdue_task',
    run: context => ScheduledNotificationService.checkOverdueTasks(context),
  },
  'overdue-goals': {
    hour: 13,
    notificationType: 'overdue_goal',
    run: context => ScheduledNotificationService.checkOverdueGoals(context),
  },
  'empty-goals': {
    hour: 14,
    notificationType: 'empty_goal',
    run: context => ScheduledNotificationService.checkEmptyGoals(context),
  },
  'stalled-goals': {
    hour: 14,
    notificationType: 'stalled_goal',
    run: context => ScheduledNotificationService.checkStalledGoals(context),
  },
  'high-priority': {
    hour: 15,
    notificationType: 'high_priority_upcoming',
    run: context => ScheduledNotificationService.checkUpcomingHighPriorityTasks(context),
  },
  'high-priority-goals': {
    hour: 15,
    notificationType: 'high_priority_upcoming_goal',
    run: context => ScheduledNotificationService.checkUpcomingHighPriorityGoals(context),
  },
  'pause-too-long': {
    hour: 16,
    notificationType: 'pause_too_long',
    run: context => ScheduledNotificationService.checkPausedTooLong(context),
  },
  inactivity: {
    hour: 17,
    notificationType: 'inactivity',
    run: context => ScheduledNotificationService.checkInactiveUsers(context),
  },
  'overdue-backlog': {
    hour: 18,
    notificationType: 'overdue_backlog',
    run: context => ScheduledNotificationService.checkOverdueBacklog(context),
  },
  'moodboard-nudge': {
    hour: 19,
    notificationType: 'moodboard_nudge',
    run: context => ScheduledNotificationService.checkMoodboardNudge(context),
  },
  'premium-nag': {
    hour: 19,
    notificationType: 'premium_nag',
    run: context => ScheduledNotificationService.checkPremiumNag(context),
  },
  'streak-risk': {
    hour: 20,
    notificationType: 'streak_risk',
    run: context => ScheduledNotificationService.checkStreaksAtRisk(context),
  },
  'day-recap': {
    hour: 21,
    notificationType: 'day_recap',
    run: context => ScheduledNotificationService.checkDayRecap(context),
  },
};
