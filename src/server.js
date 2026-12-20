import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { pool } from './db.js';
import { authRouter, wajibLogin } from './auth.js';
import { jadwalRouter } from './jadwal.js';
import { pesanRouter } from './pesan.js';
import { naiveRouter } from './naive.js';
import { eksperimenRouter } from './eksperimen.js';

const app = express();
app.use(cors());
app.use(express.json());
app.use('/api', pesanRouter);
app.use('/api', naiveRouter);
app.use('/api', eksperimenRouter);

app.get('/api/ping', async (req, res) => {
  const [rows] = await pool.query('SELECT COUNT(*) AS total FROM stasiun');
  res.json({ ok: true, jumlahStasiun: rows[0].total });
});

app.use('/api/auth', authRouter);
app.use('/api', jadwalRouter);

// Endpoint uji: hanya bisa diakses setelah login
app.get('/api/saya', wajibLogin, (req, res) => res.json(req.user));

// Penangkap error supaya server tidak mati
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ pesan: 'Terjadi kesalahan di server' });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Server jalan di http://localhost:${port}`));