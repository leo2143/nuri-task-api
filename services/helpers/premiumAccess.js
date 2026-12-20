/**
 * Acceso Premium de un usuario: es premium quien es admin o tiene la suscripción vigente.
 * Una suscripción cancelada sigue vigente hasta `endDate`; sin `cancelledAt`, `endDate` no se aplica.
 */

/** Campos del usuario que hacen falta para decidir el acceso Premium. */
export const PREMIUM_ACCESS_USER_SELECT = 'subscription isAdmin';

/** true si la suscripción está vigente: activa y, si fue cancelada, dentro del período pagado. */
export function isSubscriptionActive(subscription) {
  if (!subscription?.isActive) return false;
  if (!subscription.cancelledAt) return true;
  return new Date(subscription.endDate) > new Date();
}

/** true si el usuario es admin o tiene la suscripción vigente. */
export function hasPremiumAccess(user) {
  return Boolean(user?.isAdmin || isSubscriptionActive(user?.subscription));
}

/** Condición de Mongo equivalente a `isSubscriptionActive`. */
export function activeSubscriptionQuery() {
  return {
    'subscription.isActive': true,
    $or: [{ 'subscription.cancelledAt': null }, { 'subscription.endDate': { $gt: new Date() } }],
  };
}

/** Copia plana de la suscripción con `isActive` calculado; acepta objetos de Mongoose, lean o undefined. */
export function toSubscriptionView(subscription) {
  if (!subscription) return subscription;
  const plain = typeof subscription.toObject === 'function' ? subscription.toObject() : { ...subscription };
  return { ...plain, isActive: isSubscriptionActive(plain) };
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
