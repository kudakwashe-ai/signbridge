# Production Dockerfile for SignBridge on Google Cloud Run
FROM node:22-bookworm-slim

# Prisma requires OpenSSL
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies and generate Prisma Client
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci && npx prisma generate

# Copy application source (excluding .env.local via .dockerignore)
COPY . .

# Build Next.js production bundle
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL="file:./dev.db"
RUN npm run build

# Cloud Run injects PORT (defaults to 8080)
ENV PORT=8080
EXPOSE 8080

# Ensure SQLite schema exists on startup, then launch Next.js on 0.0.0.0:$PORT
CMD ["sh", "-c", "npx prisma db push --skip-generate && npx next start -H 0.0.0.0 -p ${PORT:-8080}"]
