# RoboForge 3D (inti)
Editor 3D web untuk aset Roblox: 7 primitive, preset R6 (tanpa rig), multi-seleksi, geser/putar/skala, undo/redo, grup, material dasar, animasi keyframe (48 frame, 30 fps) dengan preset jalan R6, autosave IndexedDB, simpan/buka proyek JSON, ekspor GLB/OBJ (1 unit = 1 stud).

Multi-seleksi: Geser berlaku untuk semua; Putar dan Skala hanya untuk objek terakhir dipilih.

## Jalankan
    npm install
    npm run dev

## Deploy dari HP ke GitHub Pages
1. Ekstrak ZIP, buat repo di GitHub, unggah semua isinya (termasuk folder `.github`) ke branch `main`.
2. Settings > Pages > Source: GitHub Actions.
3. Tab Actions > Deploy > Run workflow.

## Belum ada
Vertex/edge editing, bevel, dissolve, UV/tekstur, impor model, R15, rigging, animasi bone/IK, AI Builder, banyak server MCP, manajemen banyak proyek, tes otomatis.

## Mesh dan modifier
Edit face: extrude, inset, hapus; subdivide (tanpa penghalusan); modifier Mirror X, Array, Subdivisi.

## Server MCP
    cd server && npm install
    MCP_TOKEN=ganti-dengan-token-acak-panjang ALLOWED_ORIGINS=https://USERNAME.github.io npm start

`ALLOWED_ORIGINS` adalah asal aplikasi tanpa path. Di Codespaces, buat port 3001 Public, lalu isi URL `https://...app.github.dev/mcp` di panel MCP.
Tes (jalankan `npm install` di root dulu): `cd server && npm test`
