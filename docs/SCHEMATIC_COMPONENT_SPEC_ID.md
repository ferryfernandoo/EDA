# Spesifikasi Komponen Schematic (Draft)

Bahasa: Bahasa Indonesia

## Tujuan
Dokumen ini menjelaskan model data, properti komponen, dan alur UI dasar untuk editor skematik — fokus fase pertama: menambahkan komponen daya, sumber tegangan, resistor, probe (volt/amp), dan kemampuan menambah pin pada blok/IC.

---

## 1) Model Data Komponen (JSON)
Setiap node disimpan sebagai objek:

{
  id: string, // e.g., "R-1673512345678"
  type: string, // 'R', 'VCC', 'GND', 'VS', 'VM', 'AM', 'IC', 'AND', dll
  position: { x: number, y: number },
  data: {
    label?: string,
    value?: string, // resistor: "1k" atau kapasitansi "10u"
    voltage?: number, // untuk sumber
    fixed?: boolean, // untuk rail (VCC/GND)
    mode?: 'voltage' | 'current', // untuk probe
    pins?: Array<{ name: string, x: number, y: number, direction?: 'in'|'out' }>, // untuk IC/blocks
    meta?: object // extensible
  }
}

Catatan: Node "IC" memiliki data.pins yang dapat dinamis ditambahkan/dihapus.

---

## 2) Netlist
Netlist dibangun dari nodes + edges (reactflow) dan menamai nets sebagai "net_{edge.id}". Netlist minimal harus menyediakan daftar node dengan pin → net mapping.

---

## 3) UI Workflows
- Palette kiri: komponen yang dapat di-drag ke canvas.
- Drag → Drop: menempatkan node; default data disisipkan (contoh: resistor value 1k, VSource 5V).
- Select node: buka properties di sidebar kanan; edit label/value/voltage/pins.
- IC/Block: mode "draw block" atau buat node tipe IC, dengan UI untuk menambah pin (beri nama dan arah) yang muncul pada sisi block.
- Probe (VM/AM): saat diletakkan pada net yang terhubung, akan membaca nilai saat run simulator.

---

## 4) Instrument & Simulasi (Fase A)
Acceptance criteria:
- Bisa menempatkan VCC/GND/VS/R/VM/AM pada canvas.
- Properties panel bekerja (ubah nilai resistor, ubah voltage source).
- Ketika tombol Run (sementara simulated by a simple solver) ditekan, probes menampilkan nilai (dummy values for now).
- Oscilloscope: UI panel yang menampilkan waveform (placeholder) untuk waktu singkat.

---

## 5) Langkah Implementasi (iteratif)
1. Tambah nodeTypes + SVG icon / shape untuk VCC, GND, VS, VM, AM. (sudah dikerjakan — prototype)
2. Tambah default data saat drop (sudah dikerjakan).
3. Tambah Node Properties UI untuk edit label/value/voltage (sudah dikerjakan basic).
4. Implement pin editor untuk IC (next).
5. Integrate simple netlist extraction + lightweight DC/transient solver (next).
6. Implement probes reading and oscilloscope plotting (next).
7. Add examples and tests.

---

## 6) Catatan
- Simulasi fisika electron transport adalah fase 2 (server-side/komputasi berat).
- Fokus awal pada kualitas UX: tooltips, accessible labels, keyboard support.

---

Dokumen ini adalah draft. Lanjutkan ke implementasi prototipe: menambahkan pin editor & simple solver selanjutnya.
