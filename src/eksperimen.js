import { Router } from 'express';

export const eksperimenRouter = Router();
const WAKTU_TUNGGU_MS = 20; // meniru waktu menunggu database

// BLOCKING: menahan seluruh server selama menunggu (meniru kode sinkron)
eksperimenRouter.get('/uji/blocking', (req, res) => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, WAKTU_TUNGGU_MS);
  res.json({ ok: true });
});

// NON-BLOCKING: menunggu tanpa menahan server
eksperimenRouter.get('/uji/nonblocking', async (req, res) => {
  await new Promise((selesai) => setTimeout(selesai, WAKTU_TUNGGU_MS));
  res.json({ ok: true });
});