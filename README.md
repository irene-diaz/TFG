# MiplanFitness

![Node](https://img.shields.io/badge/Node-20%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-black?logo=express)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-00e5a0?logo=postgresql&logoColor=white)
![Tests](https://img.shields.io/badge/tests-23%20en%20verde-brightgreen)
[![CI](https://github.com/irene-diaz/TFG/actions/workflows/ci.yml/badge.svg)](https://github.com/irene-diaz/TFG/actions/workflows/ci.yml)

Aplicación web full-stack de fitness y nutrición: calcula tus macros diarios (BMR/TDEE con la fórmula de Mifflin-St Jeor), genera un menú semanal y un plan de entrenamiento según tu objetivo, y guarda tus planes en la base de datos tras registrarte.

> **Demo en vivo:** https://miplanfitness.vercel.app — usa la cuenta de demostración `demo@miplanfitness.app` / `demo1234` (el cómputo de Neon se auto-suspende sin uso: la primera petición puede tardar unos segundos).

## Funcionalidades

- 🧮 Calculadora de macros (proteínas, grasas, carbohidratos y calorías) por sexo, edad, peso, altura, nivel de actividad y objetivo (perder, mantener, ganar). La ficha muestra la cadena BMR → TDEE → objetivo, tablas comparativas por objetivo y nivel de actividad, y el reparto en g/kg; la sección «Cómo se calcula» documenta la fórmula exacta.
- 🍽️ Menú semanal generado desde `foodData.json` (140 platos en 6 categorías, todos con ingredientes, tiempo y etiquetas), sin repetir plato en la misma categoría durante la semana y con filtros opcionales (vegetariano, sin gluten, ≤20 min). Cada ración se escala a las kcal objetivo de su comida (factor 0,5–2,5 indicado por plato), el total diario se compara con el objetivo, se puede cambiar cualquier plato respetando los filtros y la lista de la compra agrega los ingredientes reales escalados a tu ración.
- 🏋️ Plan de entrenamiento semanal (7 días con descansos) adaptado por objetivo, edad, peso, sexo y nivel de actividad.
- 🏃 Vista «Hoy» (con cuenta): registra actividades (gimnasio, entrenamiento en casa, pádel, correr, ciclismo u otro deporte) con minutos, intensidad y fecha; las kcal se estiman por MET en el servidor. Marca las comidas de tu menú como comidas y consulta el balance del día (objetivo − comido + quemado).
- 🏋️ Biblioteca de 72 ejercicios (gimnasio y casa, con grupo muscular y equipamiento) y creador de rutinas: filtra, añade ejercicios y ajusta series/reps/peso; guarda, edita y borra tus rutinas con tu cuenta. Generador semanal (días, objetivo, nivel y ubicación gimnasio/casa/mixta, con filtro sin material en casa) que crea rutinas guardables en un clic.
- ⏱️ Sesión de entrenamiento en directo: empieza desde una rutina o en blanco, registra kg×reps×RPE por serie con valores anteriores de referencia, temporizador de descanso, volumen total y kcal estimadas que suman al balance de Hoy; historial con semana activa y detalle por sesión.
- 📈 Progreso: registro de peso con gráfica de tendencia, ajuste adaptativo conservador de ±5 % en kcal según objetivo y evolución, récords personales por ejercicio, volumen semanal y racha de entrenamiento.
- 📲 PWA instalable (manifiesto + service worker con caché offline del shell) para usar en el gimnasio; rutinas exportables a JSON, importables desde archivo y compartibles por enlace; aviso por notificación al terminar el descanso si das permiso.
- 🔐 Registro e inicio de sesión con contraseñas hasheadas (bcrypt) y tokens JWT.
- 💾 Planes guardados por usuario: listar, ver el detalle, exportar/copiar en JSON y eliminar.
- 📱 Interfaz de herramienta (sin secciones de relleno): tema oscuro marino/naranja con cabecera fotográfica, vista previa en vivo de BMR/TDEE/macros mientras rellenas el formulario, responsive, accesible (skip-link, ARIA, foco visible) y con toasts en lugar de `alert()`.

## Stack

| Capa      | Tecnología                                                        |
| --------- | ----------------------------------------------------------------- |
| Frontend  | HTML5, CSS + Bootstrap 5, JavaScript vanilla en ES modules        |
| Backend   | Node.js 20+, Express 5                                            |
| Base datos| PostgreSQL serverless (Neon) vía `pg`                          |
| Auth      | bcrypt + JSON Web Tokens, validación con zod, rate-limit en login |
| Tests     | `node:test` + supertest contra Postgres real (docker-compose)     |

## Arquitectura y decisiones

```mermaid
flowchart LR
  Browser --> Express
  Express -->|API REST + estaticos| Browser
  Express --> Postgres[(PostgreSQL<br/>Neon)]
```

- **Neon solo como Postgres.** El backend conserva su propia API REST y autenticación (bcrypt + JWT); Neon aporta la base de datos gestionada (con cómputo que se auto-suspende sin uso). Así el servidor es sin estado y puede desplegarse en cualquier plataforma, y la lógica de auth —parte del valor del proyecto— sigue siendo código propio. Migrar a una auth gestionada queda como paso futuro (ver Roadmap).
- **El dominio vive en el cliente, puro y testeable.** `public/js/domain/` (`macros.js`, `menu.js`, `training.js`) no toca DOM ni red, lo que permite testear el cálculo y la generación sin navegador. La API se limita a auth y persistencia.
- **Una sola fuente del esquema.** `migrations/001_init.sql` (Postgres con `jsonb`, `timestamptz` e identidades) reemplaza a la creación de tablas que hacía el servidor y a un `database.sql` que había divergido. El proyecto nació con SQLite; hay un script (`scripts/import-export.js`) para importar los datos del antiguo `data.db`.
- **Seguridad práctica:** secretos solo por variables de entorno (fail-fast en producción), `helmet`, CORS con whitelist, límite de tamaño de body, validación de cada entrada con zod, rate-limit en registro/login y paginación acotada.

## Estructura del proyecto

```
public/                 Frontend (estatico)
  index.html
  css/styles.css
  js/
    main.js             Arranque e interacciones de la pagina
    domain/             Logica pura: macros, menus, entrenamiento
    api/client.js       Cliente HTTP del API
    ui/                 auth, mis planes, renderizado, toasts
  foodData.json         Platos por categoria (datos del generador de menus)
src/
  listen.js             Punto de entrada local (listen)
  create-app.js         Factory de la app Express (testeable sin puerto)
  config.js             Variables de entorno
  db.js                 Pool de Postgres + migraciones
  middleware/           auth JWT, validacion, errores
  routes/               /api/register, /login, /profile, /me, /results
migrations/001_init.sql Esquema Postgres
scripts/                migrate, seed de cuenta demo, importador SQLite
test/                   Tests de dominio y de API (Postgres real)
docker-compose.yml      Postgres local (5432) y de tests (5433)
```

## Puesta en marcha

Requisitos: Node.js ≥ 20 y Docker (para el Postgres local).

```bash
git clone <url-del-repo> && cd tfg_daw
npm install
cp .env.example .env        # ajusta DATABASE_URL y JWT_SECRET
docker compose up -d db     # Postgres local en :5432
npm run db:migrate          # aplica migrations/*.sql
npm run db:seed-demo        # cuenta demo (opcional)
npm run dev                 # http://localhost:4000
```

**En Neon:** crea un proyecto, copia su connection string (directa para las migraciones; la variante `-pooler` para el runtime en Vercel) en `DATABASE_URL` del `.env`, y ejecuta `npm run db:migrate` igual. El `.env` nunca se sube al repo.

### Variables de entorno

| Variable      | Descripción                                                                 |
| ------------- | --------------------------------------------------------------------------- |
| `DATABASE_URL`| Cadena de conexión Postgres (obligatoria)                                   |
| `JWT_SECRET`  | Secreto de firma JWT. Obligatorio en producción. Genera uno con `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `PORT`        | Puerto del servidor (4000 por defecto)                                      |
| `CORS_ORIGINS`| Orígenes permitidos separados por comas (el front se sirve desde el mismo origen) |

## Scripts

| Comando              | Descripción                                                       |
| -------------------- | ----------------------------------------------------------------- |
| `npm run dev`        | Servidor con recarga (`node --watch`)                             |
| `npm start`          | Servidor en modo normal                                           |
| `npm run db:up`      | Levanta el Postgres local                                         |
| `npm run db:migrate` | Aplica las migraciones                                            |
| `npm run db:seed-demo`| Crea la cuenta demo                                               |
| `npm test`           | Tests unitarios del dominio                                       |
| `npm run db:test:up && npm run test:api` | Tests de integración contra Postgres real |
| `npm run lint`       | ESLint (backend CJS + frontend ESM)                               |
| `npm run format`     | Prettier sobre el código JS                                       |

## API

| Método y ruta              | Auth | Descripción                                     |
| -------------------------- | ---- | ----------------------------------------------- |
| `POST /api/register`       | —    | Crea usuario. Devuelve `{ token, user }`        |
| `POST /api/login`          | —    | Inicia sesión. Devuelve `{ token, user }`       |
| `GET  /api/me`             | JWT  | Datos básicos del usuario                       |
| `GET  /api/profile`        | JWT  | Perfil/macros guardados                         |
| `POST /api/profile`        | JWT  | Guarda/actualiza el perfil (`{ data }`)         |
| `POST /api/results`        | JWT  | Guarda un plan (`{ resultData, summary }`)      |
| `GET  /api/results`        | JWT  | Lista paginada (`?page=&perPage=`)              |
| `GET  /api/results/:id`    | JWT  | Detalle de un plan propio                       |
| `DELETE /api/results/:id`  | JWT  | Elimina un plan propio                          |
| `GET  /health`             | —    | Healthcheck                                     |

## Roadmap

- [x] Despliegue público (Express + Neon en Vercel): https://miplanfitness.vercel.app
- [ ] Captura/GIF de la app en el portfolio
- [ ] Mover la generación de planes al servidor (`POST /api/plans`) reutilizando el dominio ya extraído
- [ ] Tabla `foods` en Postgres con seed desde `foodData.json`
- [ ] Branching de Neon para entornos de preview/test
- [ ] CI (GitHub Actions): lint + tests en cada push

## Licencia

MIT — ver [`LICENSE`](LICENSE).
