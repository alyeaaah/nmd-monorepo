# syntax=docker/dockerfile:1
FROM node:24.24.0-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --global --ignore-scripts pnpm@9.9.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/backend-api/package.json apps/backend-api/package.json
COPY apps/internal-dashboard/package.json apps/internal-dashboard/package.json
COPY apps/public-site/package.json apps/public-site/package.json
COPY packages/shared-schema/package.json packages/shared-schema/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN pnpm install --frozen-lockfile
COPY packages/shared-schema packages/shared-schema
COPY apps/backend-api apps/backend-api
RUN pnpm --filter @repo/shared-schema build && pnpm --filter backend-api build
# Explicit database-free checks. Full integration suite remains in Validation checks.
RUN NODE_ENV=test DATABASE_URL=postgresql://test:test@127.0.0.1:1/test \
    JWT_SECRET=staging-image-test-only-secret-32chars CLOUDINARY_URL=cloudinary://test:test@test \
    CAPTCHA_ENABLED=false RBAC_TEST_DATABASE=0 pnpm --filter backend-api exec node --import tsx --test --test-concurrency=1 \
    tests/captcha.test.ts tests/dosage-forms.test.ts tests/draft-generator.test.ts \
    tests/media-direct-upload.test.ts tests/migration-release-gate.test.ts tests/news-category-slug.test.ts \
    tests/news-slug.test.ts tests/nmd-profile.test.ts tests/openai-draft-provider.test.ts \
    tests/product-categories.test.ts tests/product-image-receipt.test.ts tests/public-cache-refresh.test.ts \
    tests/rate-limit.test.ts tests/rich-text.test.ts tests/staff-invitation-email.test.ts
RUN pnpm --filter backend-api deploy --prod --offline /runtime \
    && cp -a apps/backend-api/dist /runtime/ \
    && test -f /runtime/node_modules/@repo/shared-schema/dist/index.js \
    && ln -sfn ../../.. /runtime/node_modules/.pnpm/node_modules/backend-api \
    && node -e "const f=require('node:fs');const c=require('node:crypto');const p='apps/backend-api/prisma/migrations';const m=f.readdirSync(p).filter(n=>f.existsSync(p+'/'+n+'/migration.sql')).sort().map(n=>({migration_name:n,checksum:c.createHash('sha256').update(f.readFileSync(p+'/'+n+'/migration.sql')).digest('hex')}));if(!m.length)process.exit(1);f.writeFileSync('/runtime/migrations-manifest.json',JSON.stringify(m))"

FROM node:24.24.0-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS runtime
ARG REVISION
LABEL org.opencontainers.image.revision=${REVISION} org.opencontainers.image.title="NMDC Feed backend"
WORKDIR /app
COPY --from=build --chown=node:node /runtime/dist ./dist
COPY --from=build --chown=node:node /runtime/node_modules ./node_modules
COPY --from=build --chown=node:node /runtime/package.json ./package.json
COPY --from=build --chown=node:node /runtime/public ./public
COPY --from=build --chown=node:node /runtime/migrations-manifest.json ./migrations-manifest.json
USER node
EXPOSE 4000
ENV NODE_ENV=production PORT=4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:4000/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node","dist/server.js"]
