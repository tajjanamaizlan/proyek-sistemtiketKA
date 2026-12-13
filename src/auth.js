import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from './db.js';

export const authRouter = Router();

authRouter.post('/register', async (req, res) => {
  const { nama, email, password } = req.body;
  if (!nama || !email || !password) {
    return res.status(400).json({ pesan: 'nama, email, dan password wajib diisi' });
  }
  if (password.length < 6) {
    return res.status(400).json({ pesan: 'password minimal 6 karakter' });
  }

  const hash = await bcrypt.hash(password, 10);
  try {
    const [hasil] = await pool.query(
      'INSERT INTO users (nama, email, password_hash) VALUES (?, ?, ?)',
      [nama, email, hash]
    );
    res.status(201).json({ pesan: 'Registrasi berhasil', id: hasil.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ pesan: 'Email sudah terdaftar' });
    }
    throw err;
  }
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
  const user = rows[0];

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ pesan: 'Email atau password salah' });
  }

  const token = jwt.sign(
    { id: user.id, nama: user.nama },
    process.env.JWT_SECRET,
    { expiresIn: '2h' }
  );
  res.json({ token });
});

// Penjaga: endpoint yang memakai ini hanya bisa diakses setelah login
export function wajibLogin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ pesan: 'Token tidak ada, silakan login' });
  }
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ pesan: 'Token tidak valid atau sudah kedaluwarsa' });
  }
}