import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor, autoRefreshInterceptor } from './core/auth.interceptor';
import { apiBaseInterceptor } from './core/config/api-base.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(
      // apiBaseInterceptor first, so the others see the final URL
      withInterceptors([apiBaseInterceptor, authInterceptor, autoRefreshInterceptor])
    )
  ]
};
