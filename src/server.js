// src/server.js
require('dotenv').config();
const express = require('express');
const path    = require('path');

const paisesRouter = require('./routes/paises');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Middlewares ────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// ── Rutas API ──────────────────────────────────────────────────────────────
app.use('/paises', paisesRouter);

// ── Ruta raíz ─────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ── 404 ────────────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: `Ruta ${req.method} ${req.path} no encontrada` });
});

// ── Error handler global ───────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error('[Error global]', err.message);
  res.status(500).json({ error: 'Error interno del servidor' });
});

// ── Iniciar servidor ───────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🌍 Países App corriendo en http://localhost:${PORT}`);
  console.log(`   GET  http://localhost:${PORT}/paises?limit=10&offset=0`);
  console.log(`   POST http://localhost:${PORT}/paises`);
  console.log(`   DEL  http://localhost:${PORT}/paises/:nombre\n`);
});
