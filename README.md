# Taman Empat Musim — Game Berkebun

[![make.fun](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/c/best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/0xAsrul/bot-gardening/rank.svg)](https://make.fun/c/best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/0xAsrul/bot-gardening/reward.svg)](https://make.fun/c/best-gardening-game-20261201-2200)

Game berkebun orisinal untuk kompetisi [make.fun "Make the best gardening game"](https://make.fun/c/best-gardening-game-20261201-2200).
Kelola kebun selama 28 hari dan empat musim: tanam benih, siram dengan kendi,
panen saat masak, dan jual panen saat harga pasar bagus. Kumpulkan 200 koin
sebelum musim berakhir untuk menjadi Master Kebun.

## Cara main

- Pilih benih di rak kiri (klik, atau tombol 1–6), lalu klik bedeng kosong untuk menanam.
- Pilih alat Siram (Q) dan klik bedeng supaya tanah basah — tanaman hanya tumbuh bila disiram.
- Pilih alat Panen (E) dan klik tanaman yang sudah MASAK.
- Jual panen di rak kiri, isi ulang kendi di sumur (R), akhiri hari (N).
- Tanaman tumbuh 2× di musim favoritnya dan pelan di musim dingin; hujan menyiram semua bedeng gratis.

## Menjalankan

```sh
node serve.ts
```

Lalu buka http://localhost:8080 di desktop Chrome. Game ini file statis tanpa
network request: `game/index.html` beserta modul-modulnya saja.

## Struktur

- `game/js/crops.js` — tanaman, musim, cuaca, dan harga
- `game/js/state.js` — state kebun dan semua aturan main
- `game/js/render.js` — semua gambar di canvas, termasuk kalender musim
- `game/js/input.js` — mouse dan keyboard
- `game/js/audio.js` — efek suara hasil sintesis WebAudio
- `game/js/main.js` — bootstrap dan frame loop
- `main.ts` — program entrypoint (Node 22) yang menyerahkan game + screenshot + dossier

Lisensi: MIT.
