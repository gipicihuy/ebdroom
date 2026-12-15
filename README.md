# ebdroom
## Komponen UI

Halaman chat tetap memakai HTML dan JavaScript. Konfirmasi keluar akun dan
bottom sheet memakai komponen React + TypeScript di `components/ui`.
Folder ini adalah tujuan alias `@/components/ui` dan tempat shadcn memasang
komponen bersama. `components/overlays.css` adalah entry Tailwind 4 khusus
komponen ini. Token tema chat berasal dari `styles.css`.

```sh
npm ci
npm run typecheck
npm run build:ui
```

`npm run build:ui` membuat CSS dan JavaScript di `ui-assets/`.
Untuk build Vercel, `npm run build` juga membuat `env-config.js`.
Untuk deploy lewat Wrangler, jalankan `npm ci` dulu. Wrangler menjalankan build
UI sebelum mengemas aset.

Konfigurasi shadcn dan alias TypeScript sudah ada. Untuk inisialisasi di proyek
React lain, pasang `typescript`, `@types/react`, `@types/react-dom`,
`tailwindcss` dan plugin Tailwind untuk bundler proyek tersebut. Atur alias
`@/*` ke direktori sumber, lalu jalankan `npx shadcn@latest init` dan pilih
`components/ui` untuk komponen serta entry CSS Tailwind saat diminta.

## Izin centang biru

Untuk database Supabase yang sudah menjalankan skema sebelumnya, jalankan
perubahan berikut sekali di SQL Editor. Trigger akan memeriksa peran pemanggil
sambil mempertahankan ID pengelola centang yang ditetapkan di skema.

```sql
alter function public.enforce_profile_verified_permission() security invoker;
```

## Tiga pesan tersemat

Untuk database Supabase yang sudah aktif, jalankan
`supabase/migrations/20261215072500_three_message_pins.sql` sekali di SQL Editor.
Migrasi mempertahankan pin yang ada dan menambah batas tiga pin di database.
