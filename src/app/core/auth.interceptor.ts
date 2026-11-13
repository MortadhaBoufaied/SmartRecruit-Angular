import {HttpErrorResponse, HttpInterceptorFn} from '@angular/common/http';
import {inject} from '@angular/core';
import {Router} from '@angular/router';
import {catchError, retry, throwError, timer} from 'rxjs';
import {TokenStorageService} from './token-storage.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const tokens = inject(TokenStorageService), router = inject(Router);
  const sentToken = !!tokens.token && !tokens.expired;
  if (tokens.token && tokens.expired) tokens.clear();
  const request = sentToken ? req.clone({setHeaders: {Authorization: `Bearer ${tokens.token}`}}) : req;
  return next(request).pipe(
    // one quick retry for idempotent reads when a service is restarting
    retry({count: req.method === 'GET' ? 1 : 0, delay: error => error.status === 0 || error.status === 502 || error.status === 503 ? timer(600) : throwError(() => error)}),
    catchError((error: HttpErrorResponse) => {
      // Only end the session when the server rejected the token we sent; public pages must stay public.
      if (error.status === 401 && sentToken && !req.url.includes('/auth/login')) {
        tokens.clear();
        const current = router.url.split('?')[0];
        if (current !== '/login') void router.navigate(['/login'], {queryParams: {returnUrl: router.url, expired: 1}});
      }
      return throwError(() => error);
    })
  );
};
