// src/db.js
// Pool de conexiones pg — usado para todas las queries, transacciones y cursores
require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

pool.on('error', (err) => {
  console.error('[pg] Error inesperado en cliente idle:', err.message);
});

module.exports = pool;
