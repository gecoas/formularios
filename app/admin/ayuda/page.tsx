'use client';
import AdminGate from '../../../components/AdminGate';

function HelpContent() {
  return (
    <main style={{ maxWidth: 820, margin: '0 auto', padding: 20 }}>
      <a href="/admin" className="btn btn-ghost" style={{ textDecoration: 'none' }}>← Volver a formularios</a>
      <header style={{ margin: '22px 0 24px' }}>
        <h1 style={{ margin: 0, fontSize: 32 }}>Ayuda</h1>
        <p style={{ color: '#64748b', fontSize: 17, marginBottom: 0 }}>Guía rápida para gestionar Formularios COAS.</p>
      </header>

      <div style={{ display: 'grid', gap: 14 }}>
        <section className="card help-card">
          <h2>Crear un formulario</h2>
          <ol>
            <li>Pulsa <strong>+ Nuevo formulario</strong>.</li>
            <li>Elige si es para <strong>hijos</strong> o para <strong>familias</strong>.</li>
            <li>Completa el título, la información para las familias y, si quieres, fecha y lugar.</li>
            <li>Añade las preguntas extra. Puedes elegir el tipo, las opciones y si son obligatorias.</li>
            <li>Pulsa <strong>Guardar formulario</strong>.</li>
          </ol>
          <p>Los formularios nuevos se crean abiertos. Puedes cerrarlos o reabrirlos desde el icono de pausa de la tabla.</p>
        </section>

        <section className="card help-card">
          <h2>Imagen del formulario</h2>
          <p>Puedes subir una imagen o pegar una URL. Si no añades ninguna, se mostrará automáticamente el logo del colegio. Las imágenes se mantienen completas, sin recortes.</p>
        </section>

        <section className="card help-card">
          <h2>Cursos</h2>
          <p>En <strong>⚙ Configuración</strong> puedes editar los cursos de tu colegio, cambiar sus nombres, añadir nuevos o eliminar los que no utilices. La lista se aplica a los formularios para hijos.</p>
        </section>

        <section className="card help-card">
          <h2>Observaciones y autorización</h2>
          <p>En la edición del formulario puedes activar o desactivar <strong>Observaciones</strong> y <strong>Autorización</strong>. Si activas Observaciones, también puedes personalizar el texto de ayuda que verá la familia.</p>
          <p>Si activas Autorización, escribe el texto que la familia debe aceptar y elige autorización sencilla o completa.</p>
        </section>

        <section className="card help-card">
          <h2>Ver y compartir respuestas</h2>
          <p>Pulsa el icono de respuestas de la tabla para consultar, buscar y exportar las respuestas en CSV.</p>
          <p>En <strong>Compartir formulario</strong> puedes enviar un enlace privado a un correo. El destinatario entra directamente en las respuestas, en solo lectura, sin crear una cuenta. El enlace caduca automáticamente.</p>
        </section>

        <section className="card help-card">
          <h2>Configurar el correo</h2>
          <p>El superadmin debe entrar en <strong>⚙ Configuración → Correo SMTP</strong> y completar el servidor, puerto, usuario, contraseña y remitente. Son los datos reales del proveedor de correo, no las credenciales de Formularios COAS.</p>
          <p>Para Gmail normalmente se necesita una contraseña de aplicación. Para Microsoft 365 suele usarse `smtp.office365.com` en el puerto `587`.</p>
        </section>

        <section className="card help-card">
          <h2>Acciones de la tabla</h2>
          <p>El título abre la edición. Estos son los iconos disponibles:</p>
          <div className="help-action-list">
            <span><b>▤</b> Ver respuestas</span>
            <span><b>↗</b> Abrir vista de familias</span>
            <span><b>🔗</b> Copiar enlace</span>
            <span><b>⧉</b> Duplicar formulario</span>
            <span><b>Ⅱ / ▶</b> Cerrar o reabrir</span>
            <span><b>⌫</b> Borrar formulario</span>
          </div>
          <p>Puedes ordenar por las columnas y filtrar por cualquier palabra.</p>
        </section>
      </div>
    </main>
  );
}

export default function HelpPage() {
  return <AdminGate><HelpContent /></AdminGate>;
}
