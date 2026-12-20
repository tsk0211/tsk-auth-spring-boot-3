import { Routes } from '@angular/router';

/**
 * Pages of TSK Generic Auth. Each page is lazy loaded. The email links sent by the library
 * (reset password, verify email, accept invitation, unsubscribe) land on their own paths.
 */
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/home/home.component').then(m => m.HomeComponent)
  },
  { path: 'auth', pathMatch: 'full', redirectTo: 'auth/login' },
  {
    path: 'auth/login',
    loadComponent: () => import('./features/auth/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'auth/signup',
    loadComponent: () => import('./features/auth/signup/signup.component').then(m => m.SignupComponent)
  },
  {
    path: 'auth/sessions',
    loadComponent: () => import('./features/auth/sessions/sessions.component').then(m => m.SessionsComponent)
  },
  {
    path: 'auth/reset-password',
    data: { mode: 'reset' },
    loadComponent: () => import('./features/recovery/recovery.component').then(m => m.RecoveryComponent)
  },
  {
    path: 'auth/verify-email',
    data: { mode: 'verify' },
    loadComponent: () => import('./features/recovery/recovery.component').then(m => m.RecoveryComponent)
  },
  {
    path: 'auth/accept-invitation',
    loadComponent: () =>
      import('./features/invitations/accept-invitation.component').then(m => m.AcceptInvitationComponent)
  },
  { path: 'sessions', redirectTo: 'auth/sessions' },
  {
    path: 'account',
    loadComponent: () => import('./features/account/account.component').then(m => m.AccountComponent)
  },
  {
    path: 'factors',
    loadComponent: () => import('./features/factors/factors.component').then(m => m.FactorsComponent)
  },
  {
    path: 'recovery',
    loadComponent: () => import('./features/recovery/recovery.component').then(m => m.RecoveryComponent)
  },
  {
    path: 'notifications',
    loadComponent: () =>
      import('./features/notifications/notifications.component').then(m => m.NotificationsComponent)
  },
  {
    path: 'unsubscribe',
    loadComponent: () => import('./features/notifications/unsubscribe.component').then(m => m.UnsubscribeComponent)
  },
  {
    path: 'admin',
    loadComponent: () => import('./features/admin/admin.component').then(m => m.AdminComponent)
  },
  {
    path: 'limits',
    loadComponent: () => import('./features/limits/limits.component').then(m => m.LimitsComponent)
  },
  {
    path: 'quality',
    loadComponent: () => import('./features/quality/quality.component').then(m => m.QualityComponent)
  },
  {
    path: 'settings',
    loadComponent: () => import('./features/settings/settings.component').then(m => m.SettingsComponent)
  },
  {
    path: '**',
    redirectTo: ''
  }
];
