# TimeCalled

TimeCalled es un proyecto escolar que simula la atención de un centro de llamadas para la campaña **Soporte móvil**. Centraliza la cola, los datos de los clientes y el seguimiento de los casos para que el equipo pueda retomar una atención con su historial a mano. Las llamadas se generan como datos de demostración.

## Funcionalidades

| Módulo | Qué permite hacer |
| --- | --- |
| Acceso | Iniciar y cerrar sesión. El menú muestra los módulos asignados al rol de la cuenta. |
| Usuarios y roles | Administrar cuentas, activar o desactivar su acceso y asignar uno de los roles habilitados. |
| Clientes | Buscar clientes, gestionar sus fichas y consultar sus casos. |
| Casos | Registrar, clasificar y buscar solicitudes por estado, categoría, prioridad y otros filtros. Cada caso conserva sus datos de seguimiento y la relación con el cliente y el asesor. |
| Llamada | Atender llamadas simuladas en cola, identificar al cliente, vincular un caso y registrar el resultado. El menú indica en verde la llamada activa y muestra el tiempo transcurrido al navegar por otros módulos. |
| Mis notas | Crear, consultar, editar y eliminar notas propias. Las observaciones guardadas desde un caso aparecen con la etiqueta **Nota de caso** y son visibles para su autor. |
| Exportación | Exportar Clientes y Casos con los filtros vigentes en CSV UTF-8, Excel `.xlsx` con encabezados fijos y filtros, o una vista imprimible que permite guardar el PDF desde el navegador. |
| Inicio y Análisis | **Inicio** muestra la cola actual y un resumen de las gestiones registradas, con su asesor de Laravel o del directorio histórico. **Análisis** muestra el historial de las llamadas simuladas atendidas. |

## Roles y permisos

| Rol | Módulos habilitados | Permisos de atención y casos |
| --- | --- | --- |
| Admin | Inicio, Usuarios y roles, Análisis, Clientes, Casos, Llamada, Mis notas | Atiende llamadas, consulta el historial general y puede asignar, editar y eliminar casos. |
| Supervisor | Inicio, Análisis, Clientes, Casos, Mis notas | Consulta el historial general y puede asignar y editar casos. |
| Asesor | Clientes, Casos, Llamada, Notas | Atiende y consulta sus propias llamadas. Puede editar casos asignados a su cuenta o vinculados a su llamada activa. |

Los tres roles pueden crear casos, gestionar clientes, exportar las listas disponibles y gestionar sus propias notas. El menú también incluye **Perfil**, **Chat** y **Configuración** como pantallas informativas.

## Tecnologías y estructura

- PHP 8.2 o superior, Laravel 12 y Eloquent en el servidor.
- MySQL para los datos de la aplicación y las sesiones. Las pruebas automatizadas usan SQLite en memoria.
- Blade, HTML, CSS y JavaScript en el navegador. Los archivos se sirven desde `public/` y las peticiones usan `fetch`. Tailwind y los iconos Lucide se cargan desde CDN.
- PhpSpreadsheet genera los archivos Excel.

| Carpeta | Contenido |
| --- | --- |
| `routes/` | Rutas web, rutas de la API y comandos de consola. |
| `app/Http/Controllers/` | Validaciones y operaciones de cada módulo. |
| `app/Http/Middleware/` | Comprobación de sesión y rol antes de ejecutar las rutas protegidas. |
| `app/Models/` | Modelos Eloquent y relaciones de la base de datos. |
| `config/` | Configuración de Laravel y matriz de permisos del proyecto. |
| `database/migrations/` y `database/seeders/` | Cambios de esquema y datos de demostración. |
| `resources/views/` | Vista principal de la interfaz y plantilla imprimible de exportación. |
| `public/js/` y `public/css/` | Interacciones y estilos que carga el navegador. |
| `tests/` | Pruebas del acceso, los permisos y los flujos principales. |

## Instalación local

Necesitas Git, Composer 2, PHP 8.2 o superior y MySQL. Activa las extensiones PHP `pdo_mysql`, `mbstring`, `gd`, `zip` y las extensiones XML que indica Composer. Activa `pdo_sqlite` si también vas a ejecutar las pruebas.

1. Clona el repositorio e instala las dependencias.

   ```bash
   git clone https://github.com/SantiagoDev1121/TimeCalled.git
   cd TimeCalled
   composer install
   composer check-platform-reqs
   ```

2. Crea una base local en MySQL e importa el esquema base del curso. Ese esquema aporta `rol`, `cliente`, `usuario` y `gestion`. El archivo SQL del curso se obtiene por separado.
3. Copia `.env.example` a `.env` con `Copy-Item .env.example .env` en PowerShell o `cp .env.example .env` en Bash. Completa `DB_DATABASE`, `DB_USERNAME` y `DB_PASSWORD` con los datos locales y ajusta `DB_HOST` y `DB_PORT` si corresponde. Conserva `APP_ENV=local` para usar los datos de demostración.
4. Genera la clave de la aplicación y prepara las tablas y cuentas de prueba.

   ```bash
   php artisan key:generate
   php artisan migrate --seed
   ```

5. Inicia el servidor con `php artisan serve` y abre `http://127.0.0.1:8000`. La vista principal usa los archivos de `public/` y los recursos CDN.

### Usuarios y datos de demostración

El sembrador principal prepara los roles **Admin**, **Supervisor** y **Asesor**, una cuenta de prueba `test@example.com` con rol Admin y varias cuentas de asesor con contraseñas aleatorias. Para entrar en una instalación local, crea una cuenta con tu propio correo y contraseña.

```bash
php artisan usuarios:crear-admin admin.proyecto@timecalled.test
```

El comando solicita la contraseña en la consola sin mostrarla. Si el correo ya existe, conserva la cuenta existente. Usa otro correo de prueba para crear una cuenta nueva. Con una sesión Admin puedes crear cuentas Supervisor y Asesor y cambiar contraseñas desde **Usuarios**.

Puedes agregar una llamada simulada con un teléfono de ejemplo o generar un lote de 20 llamadas. Para el lote, registra primero al menos un cliente con teléfono en **Clientes**. El sembrador del lote conserva las llamadas existentes y puedes ejecutarlo otra vez sin duplicarlas.

```bash
php artisan llamadas:generar 0001000001
php artisan db:seed --class=SembradorVeinteLlamadasDemostracion
```

## Ejemplo de atención

1. Entra con una cuenta Asesor o Admin. Abre **Llamada** y pulsa **Atender** sobre una llamada en cola. El sistema registra quién la tomó y cuánto esperó el cliente.
2. Si reconoce el número, consulta la ficha y el historial. Si el número es nuevo, registra al cliente o vincula una ficha existente.
3. Crea un caso de soporte móvil o vincula uno anterior. Abre otro módulo para consultar información y vuelve desde el indicador verde del menú. El cronómetro se calcula desde la hora de inicio registrada.
4. Pulsa **Finalizar llamada**, selecciona el resultado y confirma. La aplicación guarda la duración y las observaciones de la atención. También puedes guardar una observación privada desde el detalle del caso.

## Pruebas y mejoras a futuro

Ejecuta `php artisan test` para comprobar los permisos y los flujos automatizados. Para una prueba manual, sigue el ejemplo de atención y exporta una lista filtrada para comprobar que los archivos contienen los mismos registros.

Como próximos pasos, el proyecto podría sumar una búsqueda por título de nota, filtros por fecha en Análisis y una guía de ejercicios con escenarios de soporte móvil.
