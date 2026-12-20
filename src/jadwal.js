import { Router } from 'express';
import { pool } from './db.js';
import { redis } from './redis.js';

export const jadwalRouter = Router();

jadwalRouter.get('/stasiun', async (req, res) => {
  const [rows] = await pool.query('SELECT id, kode, nama FROM stasiun ORDER BY nama');
  res.json(rows);
});

async function cariJadwal(asal, tujuan, tanggal) {
  let sql = `
    SELECT j.id, k.nama AS kereta, k.kelas, a.kode AS asal, t.kode AS tujuan,
           j.berangkat, j.tiba, j.harga,
           (SELECT COUNT(*) FROM kursi WHERE kereta_id = j.kereta_id)
           - (SELECT COUNT(*) FROM pemesanan p WHERE p.jadwal_id = j.id) AS kursi_tersisa
    FROM jadwal j
    JOIN kereta k ON k.id = j.kereta_id
    JOIN stasiun a ON a.id = j.asal_id
    JOIN stasiun t ON t.id = j.tujuan_id
    WHERE a.kode = ? AND t.kode = ?`;
  const params = [asal, tujuan];

  if (tanggal) {
    sql += ' AND DATE(j.berangkat) = ?';
    params.push(tanggal);
  }
  sql += ' ORDER BY j.berangkat';

  const [rows] = await pool.query(sql, params);
  return rows;
}

// Versi TANPA cache: setiap permintaan langsung ke database
// Contoh: /api/jadwal?asal=MDN&tujuan=RAP
jadwalRouter.get('/jadwal', async (req, res) => {
  const { asal, tujuan, tanggal } = req.query;
  if (!asal || !tujuan) {
    return res.status(400).json({ pesan: 'asal dan tujuan wajib diisi (kode stasiun)' });
  }
  res.json(await cariJadwal(asal, tujuan, tanggal));
});

// Versi DENGAN cache Redis: hasil disimpan 10 detik
jadwalRouter.get('/jadwal-cache', async (req, res) => {
  const { asal, tujuan, tanggal } = req.query;
  if (!asal || !tujuan) {
    return res.status(400).json({ pesan: 'asal dan tujuan wajib diisi (kode stasiun)' });
  }

  const key = `cache:jadwal:${asal}:${tujuan}:${tanggal ?? 'semua'}`;
  const tersimpan = await redis.get(key);
  if (tersimpan) {
    res.set('X-Cache', 'HIT');
    return res.type('json').send(tersimpan);
  }

  const data = await cariJadwal(asal, tujuan, tanggal);
  await redis.set(key, JSON.stringify(data), 'EX', 10);
  res.set('X-Cache', 'MISS');
  res.json(data);
});

jadwalRouter.get('/jadwal/:id/kursi', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT ks.id, ks.nomor, (p.id IS NOT NULL) AS terisi
     FROM jadwal j
     JOIN kursi ks ON ks.kereta_id = j.kereta_id
     LEFT JOIN pemesanan p ON p.kursi_id = ks.id AND p.jadwal_id = j.id
     WHERE j.id = ?
     ORDER BY ks.id`,
    [req.params.id]
  );
  res.json(rows.map((r) => ({ id: r.id, nomor: r.nomor, terisi: Boolean(r.terisi) })));
});