/**
 * DTO para el dashboard de métricas del usuario
 */
export class MetricsDashboardDto {
  /**
   * @param {Object} metrics - Documento de métricas con el usuario populado
   */
  constructor(metrics) {
    this.user = {
      name: metrics.userId.name,
      email: metrics.userId.email,
    };
    this.activity = {
      totalTasksCompleted: metrics.totalTasksCompleted,
      totalGoalsCompleted: metrics.totalGoalsCompleted,
      lastActivityDate: metrics.lastActivityDate,
    };
    this.streaks = {
      current: metrics.getEffectiveStreak(),
      best: metrics.bestStreak,
    };
    this.history = metrics.history.slice(-30);
  }

  static fromMetrics(metrics) {
    return new MetricsDashboardDto(metrics);
  }
}
