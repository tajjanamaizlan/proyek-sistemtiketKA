import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { pool } from '../src/db.js';
import { redis } from '../src/redis.js';

const BASE = 'http://localhost:3000/api';
const JUMLAH = 100;
const JADWAL = 2;
const KURSI = 5;

try {
  await fetch(`${BASE}/ping`);
} catch {
  console.error('Server belum menyala. Jalankan "npm run dev" di terminal lain dulu.');
  process.exit(1);
}

// 1) Siapkan 100 user uji
const ids = [];
for (let i = 1; i <= JUMLAH; i++) {
  const email = `uji${i}@uji.local`;
  await pool.query(
    'INSERT IGNORE INTO users (nama, email, password_hash) VALUES (?, ?, ?)',
    [`Uji ${i}`, email, 'tidak-dipakai']
  );
  const [rows] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  ids.push(rows[0].id);
}

// 2) Bersihkan sisa percobaan sebelumnya
await pool.query('TRUNCATE TABLE pemesanan_naive');
await pool.query('DELETE FROM pemesanan WHERE jadwal_id = ? AND kursi_id = ?', [JADWAL, KURSI]);
await redis.del(`kunci:jadwal:${JADWAL}:kursi:${KURSI}`);

// 3) Uji versi biasa
let t0 = performance.now();
const hasilNaive = await Promise.all(
  ids.map((id) =>
    fetch(`${BASE}/naive/pesan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: id, jadwalId: JADWAL, kursiId: KURSI }),
    }).then((r) => r.status)
  )
);
const msNaive = Math.round(performance.now() - t0);
const [rowsNaive] = await pool.query(
  'SELECT COUNT(*) AS total FROM pemesanan_naive WHERE jadwal_id = ? AND kursi_id = ?',
  [JADWAL, KURSI]
);

// 4) Uji versi Redis + kunci
t0 = performance.now();
const hasilRedis = await Promise.all(
  ids.map(async (id) => {
    const token = jwt.sign({ id, nama: `Uji ${id}` }, process.env.JWT_SECRET, { expiresIn: '10m' });
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    const body = JSON.stringify({ jadwalId: JADWAL, kursiId: KURSI });

    const kunci = await fetch(`${BASE}/kursi/kunci`, { method: 'POST', headers, body });
    if (kunci.status !== 200) return kunci.status;
    const pesan = await fetch(`${BASE}/pesan`, { method: 'POST', headers, body });
    return pesan.status;
  })
);
const msRedis = Math.round(performance.now() - t0);
const [rowsRedis] = await pool.query(
  'SELECT COUNT(*) AS total FROM pemesanan WHERE jadwal_id = ? AND kursi_id = ?',
  [JADWAL, KURSI]
);

// 5) Laporan
const hitung201 = (arr) => arr.filter((s) => s === 201).length;
console.log(`\n${JUMLAH} pengunjung berebut 1 kursi yang sama\n`);
console.log(`Versi biasa : ${hitung201(hasilNaive)} orang "berhasil", baris di database = ${rowsNaive[0].total}, waktu ${msNaive} ms`);
console.log(`Versi Redis : ${hitung201(hasilRedis)} orang "berhasil", baris di database = ${rowsRedis[0].total}, waktu ${msRedis} ms\n`);
process.exit(0);