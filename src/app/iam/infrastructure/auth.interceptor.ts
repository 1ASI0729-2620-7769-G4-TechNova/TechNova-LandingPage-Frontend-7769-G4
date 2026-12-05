import {HttpErrorResponse, HttpInterceptorFn} from '@angular/common/http';
import {inject, Injector} from '@angular/core';
import {Router} from '@angular/router';
import {tap} from 'rxjs';
import {environment} from '../../../environments/environment';
import {IamStore, sessionToken} from '../application/iam.store';

/**
 * Sends the session's bearer token on every API call and ends the session when the API
 * rejects it (401: expired or invalid token).
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const token = sessionToken();
  if (!token || !request.url.startsWith(environment.apiBaseUrl) || request.headers.has('Authorization')) {
    return next(request);
  }
  const injector = inject(Injector);
  return next(request.clone({setHeaders: {Authorization: `Bearer ${token}`}})).pipe(
    tap({
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401) {
          injector.get(IamStore).signOut();
          injector.get(Router).navigate(['/sign-in']).then();
        }
      }
    })
  );
};
