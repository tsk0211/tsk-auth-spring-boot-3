// Local dev (ng serve). Where the API is comes from public/config.json at start-up, not from here (see
// app/core/config/runtime-config.ts), so the same build runs behind the dev proxy, nginx, or on its own host.
export const environment = {
  production: false,
  appBase: 'http://localhost:4200'
};
