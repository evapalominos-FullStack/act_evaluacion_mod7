# 🌍 Países App — Actividad Evaluación Módulo 7

Backend Node.js + Express + pg + pg-cursor con transacciones y frontend SPA.

## Requisitos previos

- Node.js 18+
- PostgreSQL corriendo con las tablas ya creadas (usar el SQL del enunciado)

## Instalación

```bash
# 1. Instalar dependencias
npm install

# 2. Crear .env
cp .env.example .env
# Editar con tus credenciales:
# DATABASE_URL=postgres://postgres:tu_password@localhost:5432/tu_base

# 3. Correr el SQL del enunciado en pgAdmin para crear y poblar las tablas

# 4. Iniciar
npm run dev   # desarrollo
npm start     # producción
```

App disponible en **http://localhost:3000**

---

## Endpoints

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/paises?limit=10&offset=0` | Lista paginada con cursor (pg-cursor) |
| POST | `/paises` | Agrega país + PIB + registro data_web |
| DELETE | `/paises/:nombre` | Elimina país + PIB, registra data_web |

### GET /paises
```
?limit=5|10|20   → registros por bloque
?offset=0        → desde qué posición (para paginación)
```

Respuesta:
```json
{
  "datos": [...],
  "offset": 0,
  "limit": 10,
  "hayMas": true
}
```

### POST /paises
```json
{
  "nombre": "Portugal",
  "continente": "Europa",
  "poblacion": 10300000,
  "pib_2019": 23280,
  "pib_2020": 22430
}
```

### DELETE /paises/:nombre
```
DELETE /paises/Chile
```

---

## Transacciones

- **POST**: BEGIN → INSERT paises → INSERT paises_pib → COMMIT. Si falla → ROLLBACK. El INSERT en paises_data_web es independiente (no hace rollback si falla).
- **DELETE**: BEGIN → DELETE paises_pib → DELETE paises → COMMIT. Si falla → ROLLBACK. El INSERT en paises_data_web usa UPSERT independiente.

## Estructura

```
paises-app/
├─ src/
│  ├─ db.js              # pg Pool
│  ├─ routes/paises.js   # GET (cursor) + POST + DELETE
│  └─ server.js
├─ public/
│  └─ index.html         # Frontend SPA
├─ .env.example
├─ package.json
└─ README.md
```
