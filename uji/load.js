import autocannon from 'autocannon';

const BASE = 'http://localhost:3000/api';
const QUERY = 'asal=MDN&tujuan=RAP';
const ENDPOINT = [
  { nama: 'Tanpa cache', path: '/jadwal' },
  { nama: 'Cache Redis', path: '/jadwal-cache' },
];
const KONEKSI = [50, 100, 200]; // jumlah pengunjung bersamaan
const DURASI = 10;              // detik per pengujian
const ULANG = 3;                // tiap pengujian diulang, lalu dirata-rata

const rata = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
try {
  await fetch(`${BASE}/ping`);
} catch {
  console.error('Server belum menyala. Jalankan "npm run dev" di terminal lain dulu.');
  process.exit(1);
}

// Pemanasan supaya hasil pertama tidak timpang
for (const e of ENDPOINT) {
  await autocannon({ url: `${BASE}${e.path}?${QUERY}`, connections: 10, duration: 3 });
}

const hasil = [];
for (const k of KONEKSI) {
  for (const e of ENDPOINT) {
    const avg = [], p99 = [], rps = [];
    let gagal = 0;
    for (let i = 0; i < ULANG; i++) {
      const r = await autocannon({
        url: `${BASE}${e.path}?${QUERY}`,
        connections: k,
        duration: DURASI,
      });
      avg.push(r.latency.average);
      p99.push(r.latency.p99);
      rps.push(r.requests.average);
      gagal += r.errors + r.timeouts + r.non2xx;
    }
    console.log(`selesai: ${k} pengunjung, ${e.nama}`);
    hasil.push({
      pengunjung: k,
      versi: e.nama,
      'latency rata-rata (ms)': +rata(avg).toFixed(1),
      'p99 (ms)': +rata(p99).toFixed(1),
      'permintaan/detik': Math.round(rata(rps)),
      gagal,
    });
  }
}

console.table(hasil);
process.exit(0);