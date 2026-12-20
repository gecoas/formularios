# COAS · Formularios — Pendientes de Gabriel

La app está construida y compila en local (`~/workspace/coas-formularios/`).
No se ha desplegado nada ni creado ninguna cuenta o proyecto externo.
Estos son los pasos que solo puede hacer Gabriel:

## 1. Subir a GitHub (Gabriel)

- [ ] Crear un repo vacío en GitHub (p. ej. `coas-formularios`).
- [ ] Subir el código: el repo local ya tiene `git init` y `.gitignore`
      (sin `node_modules`, `.next` ni `.env*`). Comandos exactos en el
      README → «Subir a GitHub».

## 2. Firebase

- [ ] Decidir proyecto: uno nuevo para COAS o reutilizar el existente de
      formularios. Las colecciones son propias (`coas_forms`,
      `coas_responses`, `coas_admins`, `coas_admin_tokens`) y no tocan las
      de otras apps.
- [ ] Crear/registrar la **app web** en el proyecto y copiar su
      configuración a las variables `NEXT_PUBLIC_FIREBASE_*` (ver
      `.env.example`).
- [ ] Activar **Authentication → Método de acceso → Correo
      electrónico/contraseña**. Sin esto nadie puede entrar al panel.
- [ ] Publicar las reglas de `firestore.rules` en Firestore → Reglas.
      **Si el proyecto es compartido con otras apps, no sustituyas
      todas las reglas**: pega solo los bloques `coas_*` dentro del
      `match /databases/...` existente (ver aviso en el propio archivo).
- [ ] Crear los índices de `firestore.indexes.json` (Firestore → Índices,
      o `firebase deploy --only firestore:indexes` si usas la CLI).
- [ ] Comprobar que el correo de `NEXT_PUBLIC_SUPERADMIN_EMAILS`
      (`gbailly@alcaste-lasfuentes.com`) coincide con el de
      `bootstrapEmails()` en `firestore.rules`. Ya coinciden de fábrica.

## 3. Vercel y dominio

- [ ] Importar el repo de GitHub en Vercel (framework Next.js, sin cambios).
- [ ] Pegar las variables de entorno de `.env.example` en Vercel →
      Settings → Environment Variables (las `NEXT_PUBLIC_FIREBASE_*`,
      `NEXT_PUBLIC_SUPERADMIN_EMAILS=gbailly@alcaste-lasfuentes.com` y, si
      quieres push, la VAPID y `FIREBASE_SERVICE_ACCOUNT`).
- [ ] Desplegar y, si quieres dominio propio (p. ej.
      `formularios.gecoas.com`), añadirlo en Vercel y poner
      `NEXT_PUBLIC_SITE_URL` con esa URL (para la vista previa al compartir
      enlaces). Si el dominio es nuevo, añádelo también en Firebase →
      Authentication → Configuración → Dominios autorizados.

## 4. Primer acceso y administradores

- [ ] Entrar en `/admin` con `gbailly@alcaste-lasfuentes.com`: «Primera
      vez: crear mi cuenta» si aún no tienes cuenta en ese proyecto
      Firebase, o entrar/restablecer contraseña si ya la tienes. Al entrar
      se te crean solos tus registros de administrador en los tres
      colegios (Ayalde-Munabe, Erain-Eskibel, Alcaste-Las Fuentes).
- [ ] Confirmar los **correos de los administradores** de cada colegio y
      darlos de alta en el panel → **👥 Administradores** (correo +
      colegio). Al añadir un correo queda autorizado: esa persona entra
      creando su contraseña o restableciéndola y solo ve su colegio.
      Avisar a cada uno de que entre con ese correo exacto.
- [ ] Probar un formulario de cada colegio de principio a fin y comprobar
      que cada administrador solo ve lo suyo.

## 5. Logos

- [x] Logos oficiales descargados y verificados en `public/logos/`:
      `ayalde-munabe.png`, `erain-eskibel.png`, `alcaste-las-fuentes.png`.
- [ ] Revisar que son las versiones que queréis (sobre todo Erain-Eskibel,
      que lleva «Gipuzkoa» bajo el nombre). Si pasas un logo mejor, se
      sustituye el PNG con el mismo nombre y listo.

## 6. Notificaciones push (opcional)

- [ ] Generar el par de claves VAPID (Firebase → Configuración del
      proyecto → Cloud Messaging → Certificados Web Push) y poner la
      pública en `NEXT_PUBLIC_FIREBASE_VAPID_KEY`.
- [ ] Generar la clave privada de la cuenta de servicio (Firebase →
      Configuración → Cuentas de servicio) y poner el JSON completo, en
      una línea, en `FIREBASE_SERVICE_ACCOUNT` (solo servidor).
- [ ] Cada administrador pulsa «Activar notificaciones» en su dispositivo.
      El aviso llega solo a los administradores del colegio del formulario
      y al administrador general.

## Notas

- Compartir resultados: en la página de respuestas de cada formulario,
  «🔗 Compartir resultados» añade correos en solo lectura (ver + CSV).
  No hace falta dar de alta a esas personas como administradores.
- Añadir un colegio nuevo: entrada en `lib/schools.ts` + logo en
  `public/logos/<id>.png` + su id en `isSuper()` de `firestore.rules` y
  republicar reglas. Detalle en el README.
