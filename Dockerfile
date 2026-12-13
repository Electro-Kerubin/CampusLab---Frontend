# Etapa 1: compila Angular (configuración production: environment.prod.ts)
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Etapa 2: nginx sirve los estáticos por HTTPS (el certificado se monta en /etc/nginx/certs)
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/campuslab/browser /usr/share/nginx/html
EXPOSE 80 443
