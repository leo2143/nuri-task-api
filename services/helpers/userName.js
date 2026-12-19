export const USER_NAME_MAX_LENGTH = 14;

/**
 * Nombre de pila de una cuenta de Google; si supera el máximo, solo la primera palabra.
 * @param {{given_name?: string, name?: string}} payload - Payload del ID token de Google
 * @returns {string|undefined}
 */
export function getGoogleFirstName({ given_name: givenName, name }) {
  const firstName = (givenName || name)?.trim();
  if (!firstName || firstName.length <= USER_NAME_MAX_LENGTH) return firstName;
  return firstName.split(/\s+/)[0];
}
