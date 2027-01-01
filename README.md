# NMDC Feed

NMDC Feed adalah portal berita dan CMS dengan monorepo yang memisahkan **Public Site** (Next.js —
SSR/SEO) dan **Internal Dashboard** (Vite — CSR/SPA), tanpa Micro Frontend /
Module Federation. Kedua app berbagi frontend UI/session helpers lewat
`packages/ui` dan kontrak API lewat `packages/shared-schema`.

## Struktur

```
apps/
  public-site/        Next.js App Router (SSR/SEO)
  internal-dashboard/  Vite + React SPA (CSR)
  backend-api/         Node.js + TypeScript + Prisma, DB: Supabase Postgres
packages/
  ui/                  Frontend shared UI, Ant Design theme, session helpers
  shared-schema/       Shared Zod/Zodios API schemas and DTO types
```

## Branding

See [NMDC Feed branding and publication checklist](docs/branding.md) for launch checks.

## Product/API planning contracts

- Dashboard CMS Staff, Product Category, and Product Management decisions live
  in [`docs/dashboard-module-contracts.md`](docs/dashboard-module-contracts.md).
  Use this before implementing the follow-up staff/category/product issues so
  pagination, lifecycle, draft/publish, MFA, and compatibility rules stay
  consistent.

## API documentation

- [Open product list](docs/open-product-list.md): authenticated published product collection, filters, pagination, full response fields, and errors.

## Boundary rules (WAJIB dipatuhi)

1. **`packages/ui`** berisi shared frontend-only code: presentational
   components, Ant Design theme config, dan browser session/cookie helpers.
   **Dilarang** ada app-specific routing imports (`next/link`,
   `react-router-dom`), API endpoint hardcoding, atau env vars di package ini.
   Contoh: `TopNavbar` menerima `renderLink`, `user`, `onSignIn`/`onSignOut`
   sebagai props — app yang menyuntikkan router dan data session-nya sendiri.
2. **`apps/*`** menangani routing, data fetching (`@tanstack/react-query`),
   state management (`zustand`/query cache), dan sesi/otentikasi konkret
   (memanggil endpoint `/me`, menyimpan token). `@repo/ui` hanya menyediakan
   _shape_ hook (`useSession`) dan util cookie generik — app yang mengisi
   `fetchCurrentUser`.
3. Seluruh inter-package dependency memakai `"workspace:*"` di
   `package.json` (lihat `apps/*/package.json` dan `packages/*/package.json`).
4. **`apps/backend-api`** tidak mengonsumsi `@repo/ui` karena package itu
   frontend-only. Backend boleh mengonsumsi `@repo/shared-schema` untuk schema
   dan DTO contract. Kontrak sesi antara backend dan frontend tetap lewat REST
   API biasa (`Authorization: Bearer <token>`).
5. **`packages/shared-schema`** adalah sumber kebenaran untuk request schema,
   response DTO, dan Zodios endpoint contract. Backend memakai schema ini untuk
   validasi request dan mapping response DTO; frontend memakai package yang
   sama untuk client typing/validasi.

## `apps/backend-api` — Node.js + TypeScript + Prisma + Supabase

REST API sederhana pakai Express + Prisma, terhubung ke Postgres Supabase.

```
apps/backend-api/
  src/
    config/prisma.ts        # PrismaClient (adapter pg, baca DATABASE_URL dari .env)
    generated/prisma/       # Prisma client yang di-generate (jangan edit manual)
    modules/v1/users/       # router -> service, versioned per module
    middlewares/error-handler.ts
    app.ts                  # Express app assembly (routes, cors, helmet)
    server.ts               # Bootstrap: connect DB lalu listen()
  prisma/
    schema.prisma           # Single source of truth schema
    migrations/             # Prisma migrations (schema-first, migration-only)
    seed.ts                 # Seed data
    preflight.ts            # Pre-deploy schema/table checks
```

### Setup

1. Buat project di [supabase.com](https://supabase.com), ambil connection
   string di **Project Settings → Database**.
2. `cp apps/backend-api/.env.example apps/backend-api/.env`, isi
   `DATABASE_URL` dengan connection string Supabase kamu (pakai koneksi
   **direct**, port `5432`, untuk migrations & dev; lihat komentar di
   `.env.example` untuk opsi **pooler**/pgbouncer di production).
3. Jalankan migration awal (bikin tabel `users`):
   ```bash
   pnpm migration:run
   ```
4. Jalankan server:
   ```bash
   pnpm dev:backend        # http://localhost:4000
   ```
5. Test: `curl http://localhost:4000/health`,
   `curl http://localhost:4000/api/v1/users`.

### Backend module conventions

- Semua route backend dipasang dengan prefix versi API, saat ini `/api/v1`.
- Setiap module menyimpan implementasi di dalam folder versi, contoh
  `src/modules/v1/auth/auth.router.ts`.
- Setiap route yang dibuat wajib punya file request `.http` di folder versi
  module yang sama, contoh `src/modules/v1/auth/auth.http`.
- Setiap route backend wajib punya request schema dan response DTO di
  `packages/shared-schema` supaya contract bisa dipakai ulang frontend.

### Menambah schema/migration baru

```bash
# 1. Edit prisma/schema.prisma, lalu format & validate:
pnpm --filter backend-api prisma:format
pnpm --filter backend-api prisma:validate
# 2. Generate migration dari diff schema <-> database:
pnpm --filter backend-api prisma:migrate:dev -- --name NamaMigrasi
# 3. Review file migration yang dihasilkan, lalu jalankan:
pnpm migration:run
```

Semua perubahan schema wajib lewat file migration Prisma (`prisma migrate`),
tidak ada auto-sync ke database Supabase yang dipakai bersama.

### Rollback window: tabel `typeorm_migrations`

Tabel `typeorm_migrations` (peninggalan migrasi TypeORM sebelumnya) sengaja
dipertahankan untuk audit/rollback terbatas dan **tidak** di-drop saat cutover
ke Prisma. Kriteria drop-nya: setelah seluruh environment produksi berjalan
stabil memakai Prisma dan tidak ada lagi kebutuhan revert ke skema TypeORM
(batas yang disepakati: satu siklus rilis penuh). Sebelum drop, pastikan backup
database tersedia dan tidak ada kode/runtime yang masih membaca tabel tersebut.

### Menyambungkan ke frontend

`apps/public-site` (`NEXT_PUBLIC_API_URL`) dan `apps/internal-dashboard`
(`VITE_API_URL`) sudah di-set default ke `https://api.example.com` di
`.env.example` masing-masing — ganti ke `http://localhost:4000` saat dev
lokal. `CORS_ORIGINS` di `apps/backend-api/.env.example` sudah mengizinkan
origin dev tersebut (`5173`).

### Deploy backend ke Vercel Functions

Backend berjalan sebagai Vercel Function (serverless) dan tetap punya
entrypoint lokal `src/server.ts` untuk development.

- Entrypoint Vercel: `apps/backend-api/api/index.ts` — mengexport Express app
  (`createApp()`) sebagai default export, tanpa `app.listen()`, tanpa koneksi
  DB, dan tanpa migrasi/seed saat cold start. Koneksi Prisma dibuat malas
  (lazy) dan dipakai ulang antar warm invocation.
- `apps/backend-api/vercel.json` — preset `Other` (`framework: null`), routing
  semua request (termasuk `/api/v1/*` dan `/health`) ke `api/index.ts`,
  memory 1024MB, `maxDuration` 30s, dan region
  `sin1` (Singapura, dekat Supabase `ap-southeast-1`).
- Root Directory project Vercel: `apps/backend-api`. Aktifkan akses file di
  luar Root Directory agar package workspace `@repo/shared-schema` tersedia.
  Output Directory di-pin ke `public` lewat `vercel.json`.
  `apps/backend-api/public/.gitkeep` memastikan direktori tersedia setelah
  checkout dan lolos validasi output statis Vercel. Handler API tetap dibangun
  dari `api/index.ts`; `dist` adalah hasil kompilasi server untuk penggunaan
  lokal, bukan output statis yang dipublikasikan.
- Build command Vercel: `pnpm vercel-build` (build `@repo/shared-schema`,
  `prisma generate`, lalu `tsc`). `packageManager: pnpm@9.9.0` di root
  `package.json` dan `engines.node: 24.x` sudah di-pin. Versi Node ditentukan
  oleh `engines.node`, bukan `functions.*.runtime` di `vercel.json`; field
  `runtime` tersebut untuk package runtime beserta versinya.
  `pnpm vercel-build` hanya menjalankan build aplikasi, bukan validasi
  konfigurasi dan packaging function oleh Vercel CLI.
- Env vars per environment (Development/Preview/Production) dikonfigurasi di
  Vercel project settings — lihat `.env.example` bagian "Vercel deployment".
  Preview wajib memakai resource non-production.
- Migrasi schema **tidak** dijalankan dari Vercel. Migrasi dijalankan lewat
  GitHub Actions (lihat issue #54) memakai `DIRECT_URL`.
- Smoke test deployment:
  ```bash
  BASE_URL=https://<preview>.vercel.app \
  SMOKE_ADMIN_TOKEN=<jwt> \
  pnpm --filter backend-api smoke
  ```

## Menjalankan

```bash
pnpm install

pnpm dev              # jalankan semua app via Turborepo
pnpm dev:public       # public-site di http://localhost:5173
pnpm dev:dashboard    # dashboard dev server internal di http://localhost:5173/dashboard

pnpm build            # build semua app (artifact terpisah: .next/ dan dist/)
pnpm type-check
pnpm lint
```

Salin `.env.example` -> `.env` / `.env.local` di masing-masing `apps/*`
sebelum menjalankan dev server.

## Unit tests

Use Node 24 and pnpm 9.9.0 in a clean checkout without local service credentials.
From the repository root, run:

```sh
pnpm install --frozen-lockfile
pnpm --filter @repo/shared-schema build
pnpm --filter backend-api prisma:generate

(
  unset DIRECT_URL
  export DATABASE_URL=postgresql://test:test@127.0.0.1:1/test
  export JWT_SECRET=unit-test-only-secret
  export CLOUDINARY_URL=cloudinary://test:test@test
  export RBAC_TEST_DATABASE=0
  pnpm --filter backend-api test
)
pnpm --filter internal-dashboard test
```

The backend tests use synthetic configuration. Storage operations in the upload
tests are mocked, the invitation test checks rendered email, and tests that
exercise HTTP use local servers or stub responses. The five PostgreSQL suites
(authorization cache, catalog parity, Google sign-in, RBAC and session cookies)
are skipped by default. Run them only with an explicitly opted-in, migrated
disposable localhost database and `RBAC_TEST_DATABASE=1`.

Both package scripts use Node's test runner with tsx loaded as a module. This
works in environments that prevent the tsx CLI from opening its IPC socket.

For the two-run isolated editorial acceptance flow, see the [reporter-to-reader rehearsal](docs/reporter-reader-acceptance.md), including scratch PostgreSQL setup, actual CMS/public browser checks and cleanup.

## Kenapa bukan Module Federation?

Kedua app di-_build_ dan di-_deploy_ sebagai artifact terpisah sepenuhnya
(`.next/` vs `dist/`) — tidak ada runtime sharing/remote loading. Konsistensi
visual & kode dicapai lewat package kecil yang benar-benar dipakai bersama
(`ui` dan `shared-schema`), bukan lewat federated runtime module. Ini
menghindari kompleksitas versi runtime, shared dependency mismatch, dan
orchestration tambahan yang datang dengan Module Federation.

## Menambah UI component baru yang dipakai kedua app

1. Tambahkan di `packages/ui/src/components/`, export dari
   `packages/ui/src/index.ts`.
2. Komponen harus fully controlled (props in, callbacks out) — tidak boleh
   `fetch`, tidak boleh import `next/*` atau `react-router-dom`.
3. Import di app lewat `@repo/ui`, sambungkan ke router/state app tersebut
   (lihat `SiteNavbar.tsx` vs `DashboardLayout.tsx` sebagai contoh pola yang
   sama persis untuk dua router berbeda).
