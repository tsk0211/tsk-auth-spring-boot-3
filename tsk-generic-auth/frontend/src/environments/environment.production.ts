// Production build. Where the API is comes from config.json, written by the container at start-up from API_BASE_URL
// (see app/core/config/runtime-config.ts and docker/40-runtime-config.sh), so one image serves any domain.
export const environment = {
  production: true,
  appBase: 'http://localhost:4200'
};
