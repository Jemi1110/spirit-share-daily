# The app built once, served by Caddy, which also gets the HTTPS certificate and passes /api to Django
FROM node:20-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Same address as the page: Caddy sends /api to the backend
ENV VITE_API_URL=/api
RUN npx vite build

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
