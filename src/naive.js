import { Router } from 'express';
import { pool } from './db.js';

export const naiveRouter = Router();

// Versi PEMBANDING: tanpa kunci Redis dan tanpa login. Hanya untuk eksperimen.
naiveRouter.post('/naive/pesan', async (req, res) => {
  const { userId, jadwalId, kursiId } = req.body ?? {};

  const [ada] = await pool.query(
    'SELECT 1 FROM pemesanan_naive WHERE jadwal_id = ? AND kursi_id = ?',
    [jadwalId, kursiId]
  );
  if (ada.length > 0) {
    return res.status(409).json({ pesan: 'Kursi sudah terjual' });
  }

  await pool.query(
    'INSERT INTO pemesanan_naive (user_id, jadwal_id, kursi_id) VALUES (?, ?, ?)',
    [userId, jadwalId, kursiId]
  );
  res.status(201).json({ pesan: 'Berhasil' });
});