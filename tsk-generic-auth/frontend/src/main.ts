import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { loadRuntimeConfig } from './app/core/config/runtime-config.loader';
import { setRuntimeConfig } from './app/core/config/runtime-config';

// config.json first (where the API is), then Angular: every service sees the final settings from its first call.
loadRuntimeConfig()
  .then(config => {
    setRuntimeConfig(config);
    return bootstrapApplication(App, appConfig);
  })
  .catch((err) => console.error(err));
