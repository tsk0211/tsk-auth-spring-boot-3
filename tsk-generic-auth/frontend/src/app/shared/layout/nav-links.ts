/** One entry in the main navigation bar. */
export interface NavLink {
  path: string;
  label: string;
  /** Match the path exactly (used for the home link only). */
  exact?: boolean;
}

/** Main navigation of TSK Generic Auth, in display order. */
export const NAV_LINKS: readonly NavLink[] = [
  { path: '/', label: 'Home', exact: true },
  { path: '/auth/sessions', label: 'Sessions' },
  { path: '/account', label: 'Account' },
  { path: '/factors', label: 'Factors' },
  { path: '/recovery', label: 'Recovery' },
  { path: '/notifications', label: 'Notifications' },
  { path: '/admin', label: 'Admin' },
  { path: '/limits', label: 'Limits' },
  { path: '/quality', label: 'Code quality' },
  { path: '/settings', label: 'Settings' }
];
