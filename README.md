# my-monorepo

Monorepo frontend terintegrasi yang memisahkan **Public Site** (Next.js —
SSR/SEO) dan **Internal Dashboard** (Vite — CSR/SPA), tanpa Micro Frontend /
Module Federation. Kedua app berbagi Design System, Ant Design theme tokens,
Tailwind config, dan UI components lewat pnpm workspaces + Turborepo.

## Struktur

```
apps/
  public-site/        Next.js App Router (SSR/SEO)
  internal-dashboard/  Vite + React SPA (CSR)
  backend-api/         Node.js + TypeScript + TypeORM, DB: Supabase Postgres
packages/
  ui/                  Presentational components + Ant Design theme tokens
  auth/                Framework-agnostic (browser) session/cookie helpers
  config-tailwind/     Shared Tailwind preset
  tsconfig/            Shared TypeScript configs
```

## Boundary rules (WAJIB dipatuhi)

1. **`packages/ui`** hanya berisi Presentational Components (stateless /
   fully controlled via props) dan Ant Design theme config
   (`src/theme/antdTheme.ts`). **Dilarang** ada business logic, API calls,
   routing library imports (`next/link`, `react-router-dom`), atau env vars
   di package ini. Contoh: `TopNavbar` menerima `renderLink`, `user`,
   `onSignIn`/`onSignOut` sebagai props — app yang menyuntikkan router dan
   data session-nya sendiri.
2. **`apps/*`** menangani routing, data fetching (`@tanstack/react-query`),
   state management (`zustand`/query cache), dan sesi/otentikasi konkret
   (memanggil endpoint `/me`, menyimpan token). `@repo/auth` hanya
   menyediakan *shape* hook (`useSession`) dan util cookie generik — app
   yang mengisi `fetchCurrentUser`.
3. Seluruh inter-package dependency memakai `"workspace:*"` di
   `package.json` (lihat `apps/*/package.json` dan `packages/*/package.json`).
4. **`apps/backend-api`** tidak mengonsumsi `@repo/ui` (tidak ada UI di
   backend) dan tidak mengonsumsi `@repo/auth` (helper di sana pakai
   `document.cookie`, khusus browser). Backend hanya pakai `@repo/tsconfig`
   untuk konsistensi compiler options. Kontrak sesi antara backend dan
   frontend cukup lewat REST API biasa (`Authorization: Bearer <token>`),
   bukan lewat shared package.

## `apps/backend-api` — Node.js + TypeScript + TypeORM + Supabase

REST API sederhana pakai Express + TypeORM, terhubung ke Postgres Supabase.

```
apps/backend-api/
  src/
    config/data-source.ts   # TypeORM DataSource (baca DATABASE_URL dari .env)
    entities/User.ts        # Contoh entity
    migrations/             # Migration files (schema-first, synchronize: false)
    modules/users/          # router -> service -> repository, per-modul
    middlewares/error-handler.ts
    app.ts                  # Express app assembly (routes, cors, helmet)
    server.ts                # Bootstrap: connect DB lalu listen()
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
   `curl http://localhost:4000/api/users`.

### Menambah entity/migration baru

```bash
# 1. Tambah/edit entity di src/entities/, daftarkan di data-source.ts (entities: [...])
# 2. Generate migration dari diff schema <-> entity:
pnpm --filter backend-api migration:generate src/migrations/NamaMigrasi
# 3. Review file migration yang dihasilkan, lalu jalankan:
pnpm migration:run
```

`synchronize` sengaja `false` di `data-source.ts` — semua perubahan schema
wajib lewat file migration, tidak ada auto-sync ke database Supabase yang
dipakai bersama.

### Menyambungkan ke frontend

`apps/public-site` (`NEXT_PUBLIC_API_URL`) dan `apps/internal-dashboard`
(`VITE_API_URL`) sudah di-set default ke `https://api.example.com` di
`.env.example` masing-masing — ganti ke `http://localhost:4000` saat dev
lokal. `CORS_ORIGINS` di `apps/backend-api/.env.example` sudah mengizinkan
origin dev tersebut (`5174`).

## Menjalankan

```bash
pnpm install

pnpm dev              # jalankan semua app via Turborepo
pnpm dev:public       # public-site di http://localhost:5174
pnpm dev:dashboard    # dashboard dev server internal di http://localhost:5175/dashboard

pnpm build            # build semua app (artifact terpisah: .next/ dan dist/)
pnpm type-check
pnpm lint
```

Salin `.env.example` -> `.env` / `.env.local` di masing-masing `apps/*`
sebelum menjalankan dev server.

## Kenapa bukan Module Federation?

Kedua app di-*build* dan di-*deploy* sebagai artifact terpisah sepenuhnya
(`.next/` vs `dist/`) — tidak ada runtime sharing/remote loading. Konsistensi
visual & kode dicapai lewat **shared source packages** yang di-*bundle* ulang
oleh masing-masing build tool (Next.js `transpilePackages`, Vite resolve),
bukan lewat federated runtime module. Ini menghindari kompleksitas versi
runtime, shared dependency mismatch, dan orchestration tambahan yang datang
dengan Module Federation — cocok untuk 2 app yang tidak perlu saling
compose di satu halaman yang sama.

## Menambah UI component baru yang dipakai kedua app

1. Tambahkan di `packages/ui/src/components/`, export dari
   `packages/ui/src/index.ts`.
2. Komponen harus fully controlled (props in, callbacks out) — tidak boleh
   `fetch`, tidak boleh import `next/*` atau `react-router-dom`.
3. Import di app lewat `@repo/ui`, sambungkan ke router/state app tersebut
   (lihat `SiteNavbar.tsx` vs `DashboardLayout.tsx` sebagai contoh pola yang
   sama persis untuk dua router berbeda).
