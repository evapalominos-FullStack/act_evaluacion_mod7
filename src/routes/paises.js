// src/routes/paises.js
const express = require('express');
const router  = express.Router();
const Cursor  = require('pg-cursor');
const pool    = require('../db');

// ─────────────────────────────────────────────────────────────────────────────
// GET /paises?limit=10&offset=0
// Entrega la lista de países con su PIB usando pg-cursor (en bloques)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  // limit: cuántos registros por bloque (5, 10 o 20)
  // offset: desde qué posición comenzar (para el botón "siguiente")
  const limit  = Math.min(parseInt(req.query.limit)  || 10, 20); // máximo 20
  const offset = Math.max(parseInt(req.query.offset) || 0,  0);

  const client = await pool.connect();
  try {
    // pg-cursor permite leer los resultados en bloques sin cargar todo en memoria
    const cursor = client.query(
      new Cursor(`
        SELECT
          p.nombre,
          p.continente,
          p.poblacion,
          pb.pib_2019,
          pb.pib_2020
        FROM paises p
        LEFT JOIN paises_pib pb ON p.nombre = pb.nombre
        ORDER BY p.nombre ASC
      `)
    );

    // Saltar los registros anteriores al offset
    if (offset > 0) {
      await new Promise((resolve, reject) => {
        cursor.read(offset, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }

    // Leer el bloque solicitado
    const rows = await new Promise((resolve, reject) => {
      cursor.read(limit, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });

    // Leer un registro más para saber si hay siguiente página
    const hayMas = await new Promise((resolve, reject) => {
      cursor.read(1, (err, result) => {
        if (err) reject(err);
        else resolve(result.length > 0);
      });
    });

    await cursor.close();

    res.status(200).json({
      datos: rows,
      offset,
      limit,
      hayMas,        // true si existe una página siguiente
      total: rows.length,
    });
  } catch (e) {
    console.error('[GET /paises]', e.message);
    res.status(500).json({ error: 'Error al obtener países' });
  } finally {
    client.release();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /paises
// Inserta en paises + paises_pib (transacción)
// Luego intenta insertar en paises_data_web (accion = 1)
// ─────────────────────────────────────────────────────────────────────────────
router.post('/', async (req, res) => {
  const { nombre, continente, poblacion, pib_2019, pib_2020 } = req.body;

  // Validación de campos requeridos
  if (!nombre || !continente || poblacion == null || pib_2019 == null || pib_2020 == null) {
    return res.status(400).json({
      error: 'Todos los campos son requeridos: nombre, continente, poblacion, pib_2019, pib_2020',
    });
  }

  const client = await pool.connect();
  try {
    // ── Transacción principal: paises + paises_pib ──────────────────────────
    await client.query('BEGIN');

    // Insertar en paises
    await client.query(
      'INSERT INTO paises (nombre, continente, poblacion) VALUES ($1, $2, $3)',
      [nombre, continente, parseInt(poblacion)],
    );

    // Insertar en paises_pib
    await client.query(
      'INSERT INTO paises_pib (nombre, pib_2019, pib_2020) VALUES ($1, $2, $3)',
      [nombre, parseInt(pib_2019), parseInt(pib_2020)],
    );

    await client.query('COMMIT');
    console.log(`[POST] País "${nombre}" insertado correctamente`);

    // ── Intento de registro en paises_data_web (accion = 1) ─────────────────
    // Este paso es independiente: si falla NO hace rollback de lo anterior
    let dataWebMsg = null;
    try {
      await client.query(
        'INSERT INTO paises_data_web (nombre_pais, accion) VALUES ($1, $2)',
        [nombre, 1],
      );
      console.log(`[POST] paises_data_web registrado para "${nombre}"`);
    } catch (dataWebErr) {
      // El país ya existía en data_web u otro error — se registra pero no falla
      dataWebMsg = `Advertencia data_web: ${dataWebErr.message}`;
      console.warn('[POST] paises_data_web:', dataWebErr.message);
    }

    res.status(201).json({
      mensaje: `País "${nombre}" agregado correctamente`,
      advertencia: dataWebMsg,
    });
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('[POST /paises]', e.message);

    // Error de llave duplicada (país ya existe)
    if (e.code === '23505') {
      return res.status(409).json({ error: `El país "${nombre}" ya existe` });
    }
    res.status(500).json({ error: `Error al agregar país: ${e.message}` });
  } finally {
    client.release();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /paises/:nombre
// Elimina de paises_pib + paises (transacción, en ese orden por FK)
// Luego intenta insertar en paises_data_web (accion = 0)
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/:nombre', async (req, res) => {
  const { nombre } = req.params;

  if (!nombre) {
    return res.status(400).json({ error: 'El parámetro nombre es requerido' });
  }

  const client = await pool.connect();
  try {
    // Verificar que el país existe antes de intentar borrar
    const { rows } = await client.query(
      'SELECT nombre FROM paises WHERE nombre = $1',
      [nombre],
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: `País "${nombre}" no encontrado` });
    }

    // ── Transacción: primero paises_pib (FK), luego paises ──────────────────
    await client.query('BEGIN');

    await client.query(
      'DELETE FROM paises_pib WHERE nombre = $1',
      [nombre],
    );

    await client.query(
      'DELETE FROM paises WHERE nombre = $1',
      [nombre],
    );

    await client.query('COMMIT');
    console.log(`[DELETE] País "${nombre}" eliminado correctamente`);

    // ── Intento de registro en paises_data_web (accion = 0) ─────────────────
    let dataWebMsg = null;
    try {
      // Upsert: si ya existe el registro en data_web, actualiza la acción
      await client.query(
        `INSERT INTO paises_data_web (nombre_pais, accion) VALUES ($1, $2)
         ON CONFLICT (nombre_pais) DO UPDATE SET accion = 0`,
        [nombre, 0],
      );
      console.log(`[DELETE] paises_data_web registrado para "${nombre}"`);
    } catch (dataWebErr) {
      dataWebMsg = `Advertencia data_web: ${dataWebErr.message}`;
      console.warn('[DELETE] paises_data_web:', dataWebErr.message);
    }

    res.status(200).json({
      mensaje: `País "${nombre}" eliminado correctamente`,
      advertencia: dataWebMsg,
    });
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('[DELETE /paises]', e.message);
    res.status(500).json({ error: `Error al eliminar país: ${e.message}` });
  } finally {
    client.release();
  }
});

module.exports = router;
