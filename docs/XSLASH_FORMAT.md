# XSLASH — spesifikasi ringkas untuk format proyek

**Ringkasan**
- XSLASH adalah format teks ringan untuk menyimpan/melakukan pertukaran desain schematic dan (opsional) PCB layout di aplikasi ini.
- Utama: mudah dibaca & diedit, mendukung serangkaian metadata, nodes, edges, serta keadaan tampilan (pan/zoom).

---

## Versi dan pengenal
- Header DSL wajib: `#XSLASH v1`
- File extension yang disarankan: `.xslash`

> Catatan: aplikasi juga menerima beberapa file `.xslash` yang berisi objek JSON (legacy/PCB example). Dokumen ini menjelaskan kedua varian: DSL baris‑per‑baris dan JSON metadata.

---

## Struktur umum (DSL baris‑per‑baris)
Urutan umum:
1. Header (`#XSLASH v1`) dan baris metadata (`@key value`)
2. Bagian `NODES:` — satu node per baris
3. Bagian `EDGES:` — satu edge per baris
4. Baris `PAN` dan `ZOOM` (opsional)

Contoh singkat (DSL):
```
#XSLASH v1
@name Example
@description Minimal example

NODES:
node1 AND 100 120 0 0 0 {}
node2 OR  300 120 0 0 1 {}

EDGES:
edge1 node1 node2 "net_1"

PAN 0 0
ZOOM 1
```

### Aturan parsing (DSL)
- Baris kosong dan komentar (baris yang diawali `#`, `//`, atau `;`) diabaikan.
- Metadata: baris diawali `@key `; nilai dapat berupa string sederhana atau JSON (contoh: `@tags ["cpu","io"]`).
- Bagian ditandai dengan `META:`, `NODES:`, `EDGES:` (pencarian case‑insensitive).
- `PAN x y` dan `ZOOM value` mengatur viewport saat impor.

### Format baris Node
Format: `id label x y selected locked zIndex properties(json)`
- id: string (unik)
- label: teks singkat tipe/label node (mis. AND, OR, R)
- x, y: koordinat numerik (unit canvas)
- selected: `1|0` atau `true|false`
- locked: `1|0` atau `true|false`
- zIndex: integer (opsional, gunakan `0` bila tidak ada)
- properties: JSON object (gunakan `{}` bila kosong)

Contoh:
```
U1 AND 120 240 0 0 2 {"instanceName":"U1","value":"4bit"}
```

### Format baris Edge
Format: `id source target [label]`
- label opsional; bila mengandung spasi gunakan tanda kutip JSON (`"label with spaces"`).

Contoh:
```
e1 U1 U2 "net_clk"
```

---

## Varian JSON (top‑level object)
Selain DSL baris‑per‑baris, aplikasi menerima beberapa .xslash yang berisi objek JSON lengkap.
- Gunakan bila Anda ingin menyimpan `metadata` yang kompleks (mis. `shapes`, `layersMeta`, `groups`).
- Struktur yang umum diterima oleh app (contoh minimal):
```json
{
  "name": "chip-layout",
  "shapes": [ /* PCB shapes (rect, via) */ ],
  "layersMeta": [ /* layer metadata */ ],
  "groups": [],
  "createdAt": 1234567890,
  "updatedAt": 1234567890
}
```
- Jika file JSON berisi `nodes` / `edges` pada root, importer akan memuat schematic secara langsung.
- Jika file JSON memiliki `metadata.shapes` atau top‑level `shapes`, PCBDesigner akan memuatnya sebagai layout; SchematicEditor akan mengonversi `shapes` → node (posisi pusat shape → node.position).

**Contoh nyata (.xslash JSON)** — (potongan dari `chip-layout.xslash`):
```json
{
  "name": "chip-layout",
  "shapes": [
    {
      "id": "r-1771447312416",
      "type": "rect",
      "x": 280,
      "y": 280,
      "w": 480,
      "h": 300,
      "layer": "1",
      "thicknessMeters": 1e-7,
      "stateId": "1-s0",
      "fill": "#ef4444"
    }
  ],
  "layersMeta": [ /* ... */ ],
  "groups": [],
  "createdAt": 1771447313823,
  "updatedAt": 1771447313823
}
```

---

## Keys / fields yang didukung (ringkasan)
- Top-level (JSON): `name`, `description`, `author`, `version`, `createdAt`, `updatedAt`, `nodes`, `edges`, `pan`, `zoom`, `metadata` (objek), `shapes`, `layersMeta`, `groups`.
- DSL: `@key` → di-mapping ke metadata.
- PCB shapes (di `metadata.shapes` atau `shapes`): objek dengan `type: "rect" | "via"`, posisi dan ukuran (`x,y,w,h`) serta `layer`, `stateId`, dsb.

---

## Konversi antara Schematic ↔ PCB
- Jika file mengandung **schematic nodes/edges**, SchematicEditor memuatnya langsung.
- Jika file mengandung **metadata.shapes** (PCB), maka:
  - PCBDesigner akan memuat shapes langsung sebagai layout.
  - SchematicEditor akan mengonversi setiap shape menjadi sebuah node (posisi = pusat bounding box, properties berisi data shape).
- Saat mengekspor dari PCBDesigner, shapes ditempatkan di `metadata.shapes` sehingga file `.xslash` menyimpan layout PCB.

---

## Tips & troubleshooting ⚠️
- Jika impor `.xslash` tidak menampilkan apa‑apa: periksa apakah file berisi `nodes`/`edges` (schematic) atau `shapes` (PCB). Gunakan editor yang sesuai (SchematicEditor / PCBDesigner).
- Setelah impor, gunakan `Fit view` jika objek tidak terlihat (impor biasanya mengatur `pan`/`zoom` bila tersedia).
- Komentar boleh ditambahkan di DSL menggunakan `#`, `//` atau `;`.

---

## API implementasi (untuk pengembang)
- Parser/serializer: `PersistenceManager.exportToXSLASH(state)` / `PersistenceManager.importFromXSLASH(text)`
- Export di UI menghasilkan file `.xslash` secara default.

---

## Contoh singkat — ringkasan cepat
- DSL untuk schematic: gunakan `NODES:` / `EDGES:` + `PAN`/`ZOOM`.
- JSON untuk PCB layout: simpan `shapes` + `layersMeta` di root atau `metadata`.

---

Butuh contoh tambahan (grammar BNF), tes round‑trip, atau halaman dokumentasi yang menampilkan rendering contoh `.xslash`? Beri tahu saya mana yang ingin Anda tambahkan selanjutnya. ✨
