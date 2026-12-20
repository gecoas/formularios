# COAS · Formularios

Formularios web para las familias de los colegios del **Grupo Educativo COAS**:
**Ayalde-Munabe**, **Erain-Eskibel** y **Alcaste-Las Fuentes**.

Cada colegio tiene su administrador, que entra con su correo y solo ve los
formularios y respuestas de su colegio. El administrador general (Gabriel)
ve los tres colegios, puede filtrar por colegio y da de alta a los demás
administradores desde el panel.

Las familias no necesitan cuenta: abren el enlace del formulario y lo
rellenan en formato **una pregunta por pantalla** (estilo Typeform), con el
logo de su colegio arriba a la izquierda y su color.

## Qué hace

- **Tipos de formulario**: *para hijos* (nombre, apellidos, curso, ¿se
  apunta?, observaciones) y *para familias* (solo nombre de la familia).
  En ambos: preguntas personalizadas (texto corto/largo, número, sí/no,
  una opción, varias opciones, desplegable) y autorización opcional
  *sencilla* (casilla) o *completa* (nombre y DNI de quien autoriza +
  cláusula de datos).
- **Sin duplicados**: el mismo hijo (o la misma familia) no puede responder
  dos veces al mismo formulario. Si el administrador borra una respuesta,
  esa familia puede volver a rellenarlo.
- **Panel por colegio**: conteos, desglose por curso, filtros, buscador,
  exportar CSV, cerrar/reabrir, duplicar, copiar enlace.
- **Compartir resultados** (como Google Forms): el administrador puede
  compartir los resultados de un formulario concreto con otros correos en
  **solo lectura** (ver respuestas y exportar CSV, sin editar ni borrar).
  Quien los recibe los ve en «Resultados compartidos conmigo», sin acceso
  al resto del panel.
- **Notificaciones push**: aviso al administrador del colegio (y al general)
  por cada respuesta, con insignia en el icono. Cada administrador las
  activa una vez desde el panel («Activar notificaciones»).
- El nombre del hijo/familia se recuerda en el móvil para próximos
  formularios.

## Colegios y logos

La lista de colegios vive en un único sitio: **`lib/schools.ts`** (id,
nombre, logo, color de acento). Los logos están en `public/logos/<id>.png`:

| Colegio | id | Logo |
|---|---|---|
| Ayalde-Munabe | `ayalde-munabe` | `public/logos/ayalde-munabe.png` |
| Erain-Eskibel | `erain-eskibel` | `public/logos/erain-eskibel.png` |
| Alcaste-Las Fuentes | `alcaste-las-fuentes` | `public/logos/alcaste-las-fuentes.png` |

Son los logos oficiales descargados de las webs de los colegios. Si falta un
archivo, la cabecera muestra el nombre del colegio como texto.

**Añadir un colegio**: añade una entrada en `lib/schools.ts`, guarda su logo
en `public/logos/<id>.png`, añade su id a la función `isSuper()` de
`firestore.rules` y republica las reglas.

## Acceso: administradores y roles

El acceso es por **correo y contraseña** (Firebase Authentication). Cualquiera
puede crear su cuenta con su correo («Primera vez: crear mi cuenta») o
restablecer su contraseña, pero el acceso a los datos lo decide la colección
Firestore **`coas_admins`** (un registro por correo y colegio:
`<correo>__<schoolId>` con `email`, `schoolId`, `role`):

- `role: 'admin'` → administra solo ese colegio.
- `role: 'superadmin'` → administrador general (un registro por colegio).
- Sin registro y sin resultados compartidos → pantalla de «sin acceso»,
  sin ver ningún dato.

### Administrador general (arranque automático)

El correo del administrador general va en la variable de entorno
`NEXT_PUBLIC_SUPERADMIN_EMAILS` (de momento `gbailly@alcaste-lasfuentes.com`,
ver `.env.example`). **Al entrar por primera vez con ese correo, la app le
crea sola sus registros de administrador en los tres colegios** con rol
`superadmin`, sin pasos manuales en la consola de Firebase. Para que eso
funcione, ese mismo correo está en la lista `bootstrapEmails()` de
`firestore.rules`: si cambias el correo en la variable de entorno, cámbialo
también ahí y republica las reglas.

Antes de entrar, Gabriel debe crear su cuenta con ese correo («Primera vez:
crear mi cuenta») o, si ya tiene cuenta en el proyecto Firebase, entrar con
su contraseña o restablecerla.

### Dar de alta a un administrador de colegio

Desde el panel, como administrador general: **👥 Administradores** → correo
+ colegio → **Dar de alta**. Añadir el correo lo deja autorizado: cuando esa
persona entre con ese correo —creando su contraseña o restableciéndola—
accederá solo a su colegio. Desde la misma pantalla se le puede quitar el
acceso (efecto inmediato). También se puede dar de alta a otro administrador
general (registro en los tres colegios).

De momento los correos de los administradores de cada colegio están por
confirmar: cuando Gabriel los tenga, los da de alta así, sin tocar código.

### Compartir resultados en solo lectura

En la página de respuestas de un formulario, el administrador (o el general)
añade correos en **«🔗 Compartir resultados»**. Esos correos quedan en el
campo `sharedWith` del formulario y las reglas de Firestore les dejan leer
solo las respuestas de ese formulario. Al entrar, ven «Resultados
compartidos conmigo». Quitar el correo retira el acceso al instante.

## Datos y seguridad (Firestore)

Colecciones propias, sin tocar las de ninguna otra app:

- `coas_forms` (con `schoolId` y `sharedWith`)
- `coas_responses` (con `schoolId`)
- `coas_admins` (correo, colegio, rol)
- `coas_admin_tokens` (token push, correo, colegio)

Las reglas están en `firestore.rules` y los índices en
`firestore.indexes.json`:

- Público sin login: leer formularios **abiertos** y crear respuestas en
  formularios abiertos. Las respuestas no se pueden leer ni sobrescribir
  (eso es lo que impide los duplicados).
- El resto: solo el administrador de ese colegio, el general, o —para leer
  respuestas de un formulario concreto— un correo en su `sharedWith`.

> **Ojo si el proyecto Firebase se comparte con otras apps**: no sustituyas todas las reglas por este archivo. Pega los
> bloques `match /coas_...` y las funciones dentro del
> `match /databases/{database}/documents` existente, para no borrar las
> reglas de las demás apps. Si el proyecto es solo de COAS, publica el
> archivo tal cual.

## Puesta en marcha (pasos de Gabriel)

Ver la lista exacta en **PENDIENTES.md**. En resumen:

1. **Subir a GitHub** (lo hace Gabriel; ver abajo).
2. **Firebase**: usar un proyecto (nuevo o el existente), crear la app web y
   copiar su configuración a las variables de entorno; activar
   **Authentication → Correo electrónico/contraseña**; publicar las reglas
   de `firestore.rules` (con el ojo de arriba si el proyecto es compartido)
   y crear los índices de `firestore.indexes.json`.
3. **Vercel**: importar el repo, pegar las variables de entorno de
   `.env.example` y desplegar. Dominio propio si se quiere
   (p. ej. `formularios.gecoas.com`) y `NEXT_PUBLIC_SITE_URL` con esa URL.
4. **Push (opcional)**: clave VAPID y cuenta de servicio (ver
   `.env.example`); cada administrador activa las notificaciones en su
   dispositivo.
5. Entrar como administrador general con `gbailly@alcaste-lasfuentes.com`
   (se da de alta solo en los tres colegios) y dar de alta a los
   administradores de cada colegio en **👥 Administradores**.

## Subir a GitHub (Gabriel)

El repo local ya está inicializado con `git init` y `.gitignore` correcto
(sin `node_modules`, `.next` ni `.env*`). Cuando quieras subirlo:

```bash
cd ~/workspace/coas-formularios
git add -A
git commit -m "COAS · Formularios: primera versión"
# Crea un repo vacío en github.com (p. ej. coas-formularios) y luego:
git remote add origin https://github.com/<tu-usuario>/coas-formularios.git
git branch -M main
git push -u origin main
```

## Despliegue con Docker y PostgreSQL

La aplicación usa PostgreSQL local como base de datos. El servicio `db` de
Compose crea las tablas automáticamente al arrancar la API y conserva los
datos en el volumen `postgres_data`.

```bash
cp .env.example .env
# Edita .env y cambia POSTGRES_PASSWORD y NEXT_PUBLIC_SUPERADMIN_EMAILS
docker compose --env-file .env up -d --build
```

La aplicación queda disponible en `http://localhost:3000`. El primer acceso
del correo configurado en `NEXT_PUBLIC_SUPERADMIN_EMAILS` crea su perfil de
administrador general automáticamente. Las contraseñas se almacenan con
bcrypt y las sesiones se guardan en PostgreSQL mediante una cookie HTTP-only.

Para ver los logs: `docker compose logs -f formularios`. Para detener los
servicios sin borrar los datos: `docker compose down`.

## Desarrollo local

```bash
npm install
docker compose up -d db
cp .env.example .env.local
npm run dev
```

Sin variables de Firebase, en desarrollo la app corre en **modo demo local**
(datos en `localStorage`, entras como administrador general de prueba). En
producción sin Firebase el panel no se abre: muestra el aviso de
configuración pendiente.

## Tecnología

Next.js 14 + PostgreSQL. Sin contraseñas compartidas: cada administrador entra
con su correo y contraseña.
