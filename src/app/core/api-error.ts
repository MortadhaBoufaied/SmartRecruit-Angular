import {HttpErrorResponse} from '@angular/common/http';

const GENERIC = /^(internal server error|bad gateway|service unavailable|gateway timeout|error)$/i;

/** Turns any HTTP failure into a sentence a person can act on. */
export function apiError(error: unknown, fallback = 'The request could not be completed.'): string {
  const e = error as HttpErrorResponse;
  const body = e?.error;
  const text = typeof body === 'string' ? body.trim() : (body?.message || body?.detail || '');
  if (text && !GENERIC.test(text) && text.length < 300 && !text.startsWith('<')) return text;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 'You appear to be offline. Check your connection and try again.';
  switch (e?.status) {
    case 0: return 'SmartRecruit cannot be reached right now. Make sure the API gateway is running, then try again.';
    case 400: return fallback;
    case 401: return 'Your session has ended. Please sign in again.';
    case 403: return 'Your account does not have access to this action.';
    case 404: return 'This record no longer exists or was moved.';
    case 409: return text || 'This change conflicts with the current state. Refresh and try again.';
    case 413: return 'The file is too large.';
    case 500: case 502: case 503: case 504:
      return `${fallback} This SmartRecruit service is temporarily unavailable — please try again in a moment.`;
    default: return fallback;
  }
}
