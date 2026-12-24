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
Migrasi mempertahankan pin yang ada dan menambah batas empat pin di database.

## Proteksi spam chat

Jalankan `supabase/migrations/20261215074000_message_flood_protection.sql` di
Supabase SQL Editor. Migrasi menambah batas kirim per akun, batas pengulangan
teks dan spam tautan lintas akun, serta menolak kiriman dari akun yang diban atau
dihapus. Aksi moderasi menghapus pesan tetap bisa dilakukan.

Untuk menghentikan pendaftaran selama spam masih berlangsung, nonaktifkan
**Allow new users to sign up** di **Authentication → Configuration**. Saat
pendaftaran dibuka lagi, Turnstile perlu disiapkan di form dan di Supabase Auth
agar token diverifikasi oleh Supabase.

## Panel VIP khusus owner

Untuk proyek yang sudah berjalan, jalankan
`supabase/migrations/20261215081000_owner_vip_access.sql` di Supabase SQL Editor.
Migrasi mencabut jalur VIP dengan key lama dan mempertahankan data member VIP.
Owner membuka panel dari **Akun → Kelola VIP** setelah masuk ke chat. Sesi panel
berlaku lima menit. Buka lagi dari menu akun untuk memperbaruinya.

## Frame avatar (avatar decorations)

Jalankan `supabase/migrations/20261224000000_avatar_decorations.sql` sekali di
Supabase SQL Editor untuk mengaktifkan koleksi frame bagi semua akun. Pengguna
memilih lewat **Edit Profil → Frame avatar → Simpan frame**. Pilihan tersimpan
per akun; pilih **Tanpa frame** untuk melepasnya. Data kosmetik bisa dibaca oleh
akun yang masuk, tetapi hanya pemilik akun dapat memperbarui pilihannya.

Katalog dikendalikan bersama oleh `avatar-frames.js`, `avatar-frames.css`,
aset SVG di `avatar-frames/`, dan allowlist SQL. Jika menambah desain, sinkronkan
keempatnya dan buat migrasi constraint baru. Frame tidak memengaruhi VIP,
centang biru, admin, atau status online. Saat migrasi belum diterapkan, chat
tetap dapat digunakan dengan avatar standar.

Frame versi animasi menggunakan dua layer SVG dengan rotasi CSS; animasi chat
berhenti di luar viewport dan pada pengaturan reduced motion. Untuk koleksi
Purple Black Hole, jalankan juga `supabase/migrations/20261224110000_avatar_decorations_blackhole.sql`.

Setiap dekorasi sekarang memiliki siluet khusus dan gerakan aksen tersendiri,
bukan ring seragam. ID frame tetap sama, sehingga pilihan lama otomatis
mendapatkan desain baru tanpa migrasi tambahan.

Koleksi tambahan (Crimson Dragon, Neon Ronin, Seraph Ascendant, Void Reaper,
dan Abyssal Tide) menggunakan ID baru. Jalankan juga `supabase/migrations/20261224120000_avatar_decorations_legendary_collection.sql`
pada database yang telah menjalankan migrasi frame sebelumnya.
