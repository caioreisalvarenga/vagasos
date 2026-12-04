# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY apps/web/package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install --no-audit --no-fund; fi
COPY apps/web/ ./
ARG VITE_API_URL=http://localhost:3001
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM nginx:1.27-alpine AS runtime
RUN addgroup -S app && adduser -S app -G app \
  && mkdir -p /var/cache/nginx /var/run /var/log/nginx \
  && chown -R app:app /var/cache/nginx /var/run /var/log/nginx /usr/share/nginx/html /etc/nginx/conf.d
COPY --chown=app:app apps/web/nginx.main.conf /etc/nginx/nginx.conf
COPY --chown=app:app apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build --chown=app:app /app/dist /usr/share/nginx/html
USER app
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
