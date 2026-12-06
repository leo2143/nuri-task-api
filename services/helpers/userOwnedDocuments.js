import Todo from '../../models/todoModel.js';
import Goal from '../../models/goalsModel.js';
import Moodboard from '../../models/moodboardModel.js';
import Notification from '../../models/notificationModel.js';
import Metrics from '../../models/metricsModel.js';
import PushSubscription from '../../models/pushSubscriptionModel.js';
import UserAchievement from '../../models/userAchievementModel.js';
import PendingCloudinaryImage from '../../models/pendingCloudinaryImageModel.js';

/**
 * URLs de imágenes del usuario: foto de perfil, moodboard y subidas pendientes.
 * Se leen antes de borrar los documentos.
 */
export async function findUserImageUrls(user) {
  const [moodboard, pendingImages] = await Promise.all([
    Moodboard.findOne({ userId: user._id }).select('images.imageUrl').lean(),
    PendingCloudinaryImage.find({ userId: user._id }).select('imageUrl').lean(),
  ]);

  const urls = [
    user.profileImageUrl,
    ...(moodboard?.images ?? []).map(image => image.imageUrl),
    ...pendingImages.map(image => image.imageUrl),
  ];

  return [...new Set(urls.filter(Boolean))];
}

/**
 * Borra documentos hijos del usuario. Idempotente: se puede reintentar.
 * El User (padre) se borra aparte, al final.
 */
export async function deleteUserOwnedDocuments(userId) {
  await Promise.all([
    Todo.deleteMany({ userId }),
    Goal.deleteMany({ userId }),
    Moodboard.deleteMany({ userId }),
    Notification.deleteMany({ userId }),
    Metrics.deleteMany({ userId }),
    PushSubscription.deleteMany({ userId }),
    UserAchievement.deleteMany({ user: userId }),
    PendingCloudinaryImage.deleteMany({ userId }),
  ]);
}
