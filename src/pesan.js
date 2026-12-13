import { Router } from 'express';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { pool } from './db.js';
import { redis } from './redis.js';
import { wajibLogin } from './auth.js';

export const pesanRouter = Router();

const TTL_KUNCI = 600; // kunci berlaku 10 menit (detik)
const kunciKey = (jadwalId, kursiId) => `kunci:jadwal:${jadwalId}:kursi:${kursiId}`;

// Pastikan kursi memang milik kereta yang dipakai jadwal tersebut
async function kursiValid(jadwalId, kursiId) {
  const [rows] = await pool.query(
    `SELECT 1 FROM jadwal j
     JOIN kursi k ON k.kereta_id = j.kereta_id
     WHERE j.id = ? AND k.id = ?`,
    [jadwalId, kursiId]
  );
  return rows.length > 0;
}

// 1) Kunci kursi sementara
pesanRouter.post('/kursi/kunci', wajibLogin, async (req, res) => {
  const { jadwalId, kursiId } = req.body ?? {};
  if (!jadwalId || !kursiId) {
    return res.status(400).json({ pesan: 'jadwalId dan kursiId wajib diisi' });
  }
  if (!(await kursiValid(jadwalId, kursiId))) {
    return res.status(404).json({ pesan: 'Jadwal atau kursi tidak ditemukan' });
  }

  const [terjual] = await pool.query(
    'SELECT 1 FROM pemesanan WHERE jadwal_id = ? AND kursi_id = ?',
    [jadwalId, kursiId]
  );
  if (terjual.length > 0) {
    return res.status(409).json({ pesan: 'Kursi sudah terjual' });
  }

  const key = kunciKey(jadwalId, kursiId);
  // NX = hanya tulis kalau belum ada, EX = hapus otomatis setelah TTL.
  // Cek + tulis terjadi dalam SATU perintah, inilah yang mencegah rebutan.
  const berhasil = await redis.set(key, String(req.user.id), 'EX', TTL_KUNCI, 'NX');
  if (berhasil === 'OK') {
    return res.json({ pesan: 'Kursi berhasil dikunci', berlakuDetik: TTL_KUNCI });
  }

  const pemilik = await redis.get(key);
  if (pemilik === String(req.user.id)) {
    const sisa = await redis.ttl(key);
    return res.json({ pesan: 'Kursi ini sudah kamu kunci', berlakuDetik: sisa });
  }
  res.status(409).json({ pesan: 'Kursi sedang dipesan orang lain' });
});

// 2) Lepas kunci (batal memilih)
pesanRouter.post('/kursi/lepas', wajibLogin, async (req, res) => {
  const { jadwalId, kursiId } = req.body ?? {};
  const key = kunciKey(jadwalId, kursiId);
  const pemilik = await redis.get(key);
  if (pemilik !== String(req.user.id)) {
    return res.status(403).json({ pesan: 'Kamu tidak memegang kunci kursi ini' });
  }
  await redis.del(key);
  res.json({ pesan: 'Kunci dilepas' });
});

// 3) Konfirmasi pemesanan, hanya boleh kalau kursi sedang dikunci olehmu
pesanRouter.post('/pesan', wajibLogin, async (req, res) => {
  const { jadwalId, kursiId } = req.body ?? {};
  if (!jadwalId || !kursiId) {
    return res.status(400).json({ pesan: 'jadwalId dan kursiId wajib diisi' });
  }

  const key = kunciKey(jadwalId, kursiId);
  const pemilik = await redis.get(key);
  if (pemilik !== String(req.user.id)) {
    return res
      .status(409)
      .json({ pesan: 'Kursi belum kamu kunci, atau kuncinya sudah kedaluwarsa' });
  }

  const kodeBooking = 'KA-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  try {
    await pool.query(
      'INSERT INTO pemesanan (kode_booking, user_id, jadwal_id, kursi_id) VALUES (?, ?, ?, ?)',
      [kodeBooking, req.user.id, jadwalId, kursiId]
    );
  } catch (err) {
    // Pengaman lapis kedua: UNIQUE (jadwal_id, kursi_id) di database
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ pesan: 'Kursi sudah terjual' });
    }
    throw err;
  }

  await redis.del(key);
  const qr = await QRCode.toDataURL(kodeBooking);
  res.status(201).json({ pesan: 'Pemesanan berhasil', kodeBooking, qr });
});

// 4) Lihat e-tiket milik sendiri
pesanRouter.get('/tiket/:kode', wajibLogin, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT p.kode_booking, p.status, u.nama AS penumpang, k.nama AS kereta,
            a.nama AS asal, t.nama AS tujuan, j.berangkat, j.tiba, ks.nomor AS kursi
     FROM pemesanan p
     JOIN users u ON u.id = p.user_id
     JOIN jadwal j ON j.id = p.jadwal_id
     JOIN kereta k ON k.id = j.kereta_id
     JOIN stasiun a ON a.id = j.asal_id
     JOIN stasiun t ON t.id = j.tujuan_id
     JOIN kursi ks ON ks.id = p.kursi_id
     WHERE p.kode_booking = ? AND p.user_id = ?`,
    [req.params.kode, req.user.id]
  );
  if (!rows[0]) return res.status(404).json({ pesan: 'Tiket tidak ditemukan' });

  const qr = await QRCode.toDataURL(rows[0].kode_booking);
  res.json({ ...rows[0], qr });
});