import { ApiError } from './api';
import { t } from './i18n';

/** Traduce un fallo técnico a un mensaje que se entienda. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return t('errorGeneric');
  if (error.status === 0) return t('errorNetwork');
  if (error.status === 401) return t('loginNeeded');
  if (error.status === 404) return t('errorNotFound');
  if (error.status === 422) return t('errorInvalid');
  if (error.status === 429) return t('errorLimit');
  return t('errorGeneric');
}
