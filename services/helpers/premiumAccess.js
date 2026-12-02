/**
 * Acceso Premium de un usuario: es premium quien es admin o tiene la suscripción activa.
 */

/** Campos del usuario que hacen falta para decidir el acceso Premium. */
export const PREMIUM_ACCESS_USER_SELECT = 'subscription isAdmin';

/** true si el usuario es admin o tiene la suscripción activa. */
export function hasPremiumAccess(user) {
  return Boolean(user?.isAdmin || user?.subscription?.isActive);
}

/** Logros visibles según el acceso: un usuario free solo ve los básicos; `premiumLocked` cuenta los ocultos. */
export function partitionByPremiumVisibility(activeAchievements, isPremium) {
  if (isPremium) return { visibleAchievements: activeAchievements, premiumLocked: 0 };

  const visibleAchievements = activeAchievements.filter(achievement => achievement.tier === 'basic');
  return { visibleAchievements, premiumLocked: activeAchievements.length - visibleAchievements.length };
}

/** Vista mínima (lista blanca) de un logro premium bloqueado para un usuario free. */
export function toLockedAchievementView(achievement) {
  const { _id, tier, title, imageUrl, isActive } = achievement;
  return { _id, tier, title, imageUrl, isActive };
}
