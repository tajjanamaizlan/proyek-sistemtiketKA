import { pool } from './db.js';

const [cek] = await pool.query('SELECT COUNT(*) AS total FROM stasiun');
if (cek[0].total > 0) {
  console.log('Data sudah ada, seed dibatalkan.');
  process.exit(0);
}

await pool.query(
  "INSERT INTO stasiun (kode, nama) VALUES ('MDN','Medan'),('TBT','Tebing Tinggi'),('KIS','Kisaran'),('RAP','Rantau Prapat')"
);
await pool.query("INSERT INTO kereta (nama, kelas) VALUES ('KA Demo Ekonomi','Ekonomi')");

for (let baris = 1; baris <= 10; baris++) {
  for (const huruf of ['A', 'B', 'C', 'D']) {
    await pool.query('INSERT INTO kursi (kereta_id, nomor) VALUES (1, ?)', [`${baris}${huruf}`]);
  }
}

function besokJam(jam) {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(jam, 0, 0, 0);
  return d;
}

const jadwal = [
  [1, 1, 4, besokJam(8), besokJam(13), 85000],
  [1, 1, 3, besokJam(14), besokJam(17), 60000],
  [1, 4, 1, besokJam(9), besokJam(14), 85000],
];
for (const j of jadwal) {
  await pool.query(
    'INSERT INTO jadwal (kereta_id, asal_id, tujuan_id, berangkat, tiba, harga) VALUES (?,?,?,?,?,?)',
    j
  );
}

console.log('Seed selesai: 4 stasiun, 1 kereta, 40 kursi, 3 jadwal.');
process.exit(0);