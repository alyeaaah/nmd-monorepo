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
# Use the original frozen workspace lockfile in a NEW runtime workspace.
# pnpm 9 deploy re-resolves workspace peers and requires registry metadata even
# with all tarballs present. A clean filtered frozen production install does not.
RUN mkdir -p /runtime \
    && cp --parents package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc \
       apps/backend-api/package.json apps/internal-dashboard/package.json apps/public-site/package.json \
       packages/shared-schema/package.json packages/ui/package.json /runtime/ \
    && pnpm --dir /runtime --filter backend-api... install --prod --frozen-lockfile --offline --ignore-scripts \
    && cmp pnpm-lock.yaml /runtime/pnpm-lock.yaml \
    && cp -a apps/backend-api/dist apps/backend-api/public /runtime/apps/backend-api/ \
    && cp -a packages/shared-schema/dist /runtime/packages/shared-schema/ \
    && test -f /runtime/apps/backend-api/node_modules/@repo/shared-schema/dist/index.js \
    && node -e "const f=require('node:fs');const c=require('node:crypto');const p='apps/backend-api/prisma/migrations';const m=f.readdirSync(p).filter(n=>f.existsSync(p+'/'+n+'/migration.sql')).sort().map(n=>({migration_name:n,checksum:c.createHash('sha256').update(f.readFileSync(p+'/'+n+'/migration.sql')).digest('hex')}));if(!m.length)process.exit(1);f.writeFileSync('/runtime/migrations-manifest.json',JSON.stringify(m))"

FROM node:24.24.0-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS runtime
ARG REVISION
LABEL org.opencontainers.image.revision=${REVISION} org.opencontainers.image.title="NMDC Feed backend"
COPY --from=build --chown=node:node /runtime/ /app/
WORKDIR /app/apps/backend-api
USER node
EXPOSE 4000
ENV NODE_ENV=production PORT=4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:4000/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node","dist/server.js"]
