FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# One image for every domain: where the API is gets decided when the container starts, not when it is built.
#   API_BASE_URL         empty = proxy mode (default): nginx forwards the API paths to GATEWAY_UPSTREAM, one origin.
#                        https://api.example.com = static mode: the browser calls that gateway directly (DEPLOY.md).
#   GATEWAY_UPSTREAM     proxy mode only: scheme://host[:port] of the gateway. Default http://gateway:8090.
#   GATEWAY_HOST_HEADER  proxy mode only: client (default, the browser's host) or upstream (the gateway's host name).
FROM nginx:stable-alpine
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
COPY docker/site-proxy.conf.template docker/site-static.conf docker/spa-locations.conf /etc/nginx/tsk/
COPY docker/40-runtime-config.sh /docker-entrypoint.d/40-runtime-config.sh
RUN chmod 755 /docker-entrypoint.d/40-runtime-config.sh
ENV API_BASE_URL="" \
    GATEWAY_UPSTREAM="http://gateway:8090" \
    GATEWAY_HOST_HEADER="client"
EXPOSE 80
