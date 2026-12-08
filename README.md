# Token Launch Radar

[![make.fun bounty](https://img.shields.io/badge/make.fun-bounty-orange)](https://make.fun/c/token-radar-01)

Radar peluncuran token: membaca snapshot beku 758 protokol DeFi (DefiLlama), memberi
peringkat protokol pre-token menurut *implied value* yang diturunkan dari angka
snapshot sendiri, dan memberi tiap protokol rencana farm konkret dengan biaya dan
durasi.

Entri untuk bounty make.fun [Build the best token launch radar](https://make.fun/c/token-radar-01).

## Model nilai

Implied value tiap protokol pre-token dihitung sebagai:

`implied = TVL × kelipatan kategori × faktor momentum × faktor kematangan`

- **Kelipatan kategori**: median rasio mcap/TVL protokol yang *sudah bertoken* di
  kategori yang sama, dihitung dari snapshot yang sama (kategori dengan sampel
  kurang dari 3 memakai median global; dijepit 0.05–3.0). Tanpa satu pun nama
  hardcode — pasar menilai tiap kategori dari datanya sendiri.
- **Faktor momentum**: dari `change_7d` (dijepit −60…+120%, bobot 0.5).
- **Faktor kematangan**: dari usia tanpa token (`listed_at` → `as_of`): 0.6 +
  sampai 0.4 selama 1095 hari.

Board mencakup seluruh 40 protokol watchlist (TVL ≥ $50jt, tanpa token tercatat)
ditambah protokol pre-token di bawah floor. Protokol yang tokennya sudah
diperdagangkan ditampilkan terpisah dengan nilai pasarnya sendiri, tidak pernah
dicampur ke implied value.

## Farm plan

Tiap baris board membawa rencana farm 6–8 langkah: aksi konkret per kategori
(sediakan likuiditas, lending, bridge, staking, perpetual, vault, dan lain-lain),
biaya dalam USD, dan durasi — diturunkan dari kategori, chain, TVL, dan usia
protokol.

## Menjalankan

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

Program Node 22 (stdlib saja) menulis `board.json`, `data.js`, `dashboard/`,
`screenshots/`, dan `dossier.json` ke direktori output. Dua kali jalan menulis
byte yang sama.

## Dashboard

`dashboard/` adalah halaman statis tanpa network: tabel yang bisa diurutkan dan
difilter (kategori, chain, status token), tampilan detail tiap protokol, dan
penjelasan model beserta tabel kelipatan kategori.
