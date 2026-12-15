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
