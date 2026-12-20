import autocannon from 'autocannon';

const BASE = 'http://localhost:3000/api';
const ENDPOINT = [
  { nama: 'Blocking', path: '/uji/blocking' },
  { nama: 'Non-blocking', path: '/uji/nonblocking' },
];
const KONEKSI = [50, 100, 200];
const DURASI = 10;
const ULANG = 3;

const rata = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;

// Pengaman: pastikan server sudah menyala
try {
  await fetch(`${BASE}/ping`);
} catch {
  console.error('Server belum menyala. Jalankan "npm run dev" di terminal lain dulu.');
  process.exit(1);
}

// Tunggu sampai server benar-benar lega (sisa antrean pengujian sebelumnya habis)
async function tungguSiap() {
  let lancar = 0;
  const mulai = Date.now();
  while (lancar < 3 && Date.now() - mulai < 180000) {
    const t0 = performance.now();
    try {
      await fetch(`${BASE}/ping`);
    } catch {}
    lancar = performance.now() - t0 < 100 ? lancar + 1 : 0;
    await new Promise((r) => setTimeout(r, 500));
  }
}

// Pemanasan
for (const e of ENDPOINT) {
  await autocannon({ url: `${BASE}${e.path}`, connections: 10, duration: 3 });
}

const hasil = [];
for (const k of KONEKSI) {
  for (const e of ENDPOINT) {
    const avg = [], p99 = [], rps = [];
    let err = 0, to = 0, non = 0;
    for (let i = 0; i < ULANG; i++) {
      await tungguSiap();
      const r = await autocannon({
        url: `${BASE}${e.path}`,
        connections: k,
        duration: DURASI,
        timeout: 30,
      });
      avg.push(r.latency.average);
      p99.push(r.latency.p99);
      rps.push(r.requests.average);
      err += r.errors;
      to += r.timeouts;
      non += r.non2xx;
    }
    const rpsRata = rata(rps);
    console.log(`selesai: ${k} pengunjung, ${e.nama}`);
    hasil.push({
      pengunjung: k,
      versi: e.nama,
      'latency rata-rata (ms)': +rata(avg).toFixed(1),
      'p99 (ms)': +rata(p99).toFixed(1),
      'permintaan/detik': Math.round(rpsRata),
      'prediksi Little (ms)': +((k / rpsRata) * 1000).toFixed(1),
      'gagal (error/timeout/non2xx)': `${err}/${to}/${non}`,
    });
  }
}

console.table(hasil);
process.exit(0);