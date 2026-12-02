# TimeCalled

TimeCalled es un proyecto escolar para registrar y consultar atenciones telefónicas. Incluye inicio de sesión, administración de usuarios, roles y clientes, un panel de métricas y una cola de llamadas de demostración.

## Ejecutar el proyecto

1. Instala PHP 8.2 o superior con `pdo_mysql`, Composer y MySQL.
2. Ejecuta `composer install`.
3. En PowerShell ejecuta `Copy-Item .env.example .env` si todavía no tienes un archivo `.env`.
4. En `.env`, configura `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME` y `DB_PASSWORD` para la base de desarrollo. Genera la clave con `php artisan key:generate` si `APP_KEY` está vacía.
5. Para una base nueva, consigue el esquema MySQL del curso y revisa qué tablas incluye antes de aplicar migraciones. Las tablas `rol`, `usuario`, `cliente` y `gestion` no se crean desde este repositorio. La migración de usuarios requiere que `rol` ya exista y que los registros existentes tengan un rol válido.
6. Con el esquema y las migraciones verificados, ejecuta `php artisan serve` y abre `http://127.0.0.1:8000`.

La vista actual carga JavaScript y CSS desde `public/`. Para esa vista no hace falta compilar con Vite. Tailwind, Lucide y la fuente usan recursos externos.

## Verificar cambios

- `php artisan route:list --path=api -v` muestra los métodos, endpoints, controladores y permisos por ruta.
- `php artisan test` ejecuta las pruebas del repositorio. Las pruebas usan SQLite en memoria. Genera `APP_KEY` primero si vas a ejecutar la prueba de la portada.
- En una base MySQL de desarrollo, inicia sesión como Admin. Crea un usuario temporal con uno de los roles permitidos y comprueba que solo pueda abrir los módulos de su rol. Después, elimina el usuario de prueba.
- Desde el módulo **Clientes**, comprueba que los nombres con tildes y signos como `&` y `<` se muestran como texto. En el módulo **Llamada**, verifica el registro de una gestión y revisa **Inicio** para comprobar que aparece en el historial.

El sembrador incluye cuentas de muestra y una contraseña de prueba. Úsalo únicamente con una base local de demostración.

La matriz de módulos está en `config/permisos.php`. Las peticiones que cambian datos usan la cookie de sesión y el token CSRF que entrega Laravel. Para probar desde el navegador, abre la portada, inicia sesión y usa los formularios del módulo correspondiente.

## Consultar la base local en DBeaver

1. Si el entorno de demostración está detenido, inicia los servicios desde PowerShell con `& "$env:LOCALAPPDATA\TimeCalledLocal\iniciar-timecalled.ps1"`.
2. En DBeaver, crea una conexión nueva y elige **MySQL**. Copia de `.env` los valores de `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME` y `DB_PASSWORD`. En el entorno de demostración, el host es `127.0.0.1`, el puerto es `3307` y el nombre de la base y del usuario es `timecalled_local`.
3. Pulsa **Test Connection**. Si DBeaver solicita el driver, pulsa **Download** y repite la prueba. Guarda la conexión con **Finish**.
4. Desde la raíz del proyecto, ejecuta `php artisan migrate:status` para revisar qué migraciones se aplicaron. En una base de demostración preparada con el esquema del curso, `php artisan migrate --seed` aplica las pendientes y carga datos ficticios. Cada ejecución del sembrador añade cuentas de muestra.
5. Actualiza **Tables** en DBeaver y verifica que existan `migrations`, `rol`, `users`, `cliente`, `caso`, `llamadas` y `gestion`. Puedes consultar los roles con `SELECT id_rol, nombre_rol FROM rol ORDER BY id_rol;`.

En esta máquina, si `php` no está en el PATH, usa el PHP del entorno local:

```powershell
$entorno = Join-Path $env:LOCALAPPDATA 'TimeCalledLocal'
$env:PHPRC = Join-Path $entorno 'php.ini'
& (Join-Path $entorno 'php/php.exe') artisan migrate:status
# Solo para cargar datos ficticios en una base local de demostración:
& (Join-Path $entorno 'php/php.exe') artisan migrate --seed
```

| Error | Qué revisar |
|---|---|
| Conexión rechazada o tiempo de espera | Arranca el entorno y comprueba `Test-NetConnection 127.0.0.1 -Port 3307`. El puerto `3306` corresponde a la otra instancia MySQL de este equipo. |
| Acceso denegado | Revisa usuario y contraseña de `.env`, usa `127.0.0.1` y confirma los permisos sobre la base con su administrador. |
| Driver de DBeaver sin descargar | Abre **Driver Manager**, selecciona MySQL y revisa **Libraries → Download/Update** y la configuración del proxy si aplica. |
| Artisan muestra `could not find driver` | En PHP, verifica que esté habilitado `pdo_mysql`. El driver JDBC de DBeaver se configura por separado. |
| Tabla `rol` inexistente al migrar | Prepara primero el esquema del curso. La migración que agrega roles a `users` depende de esa tabla. |

Consulta la documentación de DBeaver para [crear una conexión](https://dbeaver.com/docs/dbeaver/Create-Connection/) y [administrar drivers](https://dbeaver.com/docs/dbeaver/Driver-Manager/).

## Consultar los casos de un cliente

En **Clientes**, pulsa **Ver casos** en una fila y luego selecciona el número del caso. Se abre el detalle en `/casos/{id}`, que también funciona si recargas o entras por el enlace. **Volver al cliente** abre nuevamente su ficha en `/clientes/{id}`. En **Casos** puedes filtrar por estado, prioridad y categoría, y registrar casos nuevos de soporte móvil.

Admin y Supervisor pueden editar y reasignar casos. Asesor puede editar sus casos y los que vincule a una llamada propia en curso. Solo Admin puede eliminar un caso, siempre que no tenga llamadas asociadas.

La migración de `caso` requiere `cliente.id_cliente` de tipo `BIGINT UNSIGNED` en MySQL. Comprueba el tipo si usas otro esquema. La clave foránea protege los casos de un borrado accidental del cliente.

En la instancia local hay un caso ficticio para Roberto Peña (`DEMO-001`). Puedes generar el mismo ejemplo con `php artisan db:seed --class=SembradorCasosDemostracion` en una base de desarrollo que ya tenga ese cliente.

## Probar la cola de llamadas

En una base local con las migraciones aplicadas, prepara las llamadas de prueba desde la raíz del proyecto:

```powershell
php artisan db:seed --class=SembradorLlamadasDemostracion
php artisan llamadas:generar
php artisan llamadas:generar "+57 300 000 0001"
```

El sembrador usa un teléfono registrado del cliente `DEMO-001` y otro ficticio. El comando sin teléfono agrega un número ficticio. Con teléfono, lo vincula si encuentra un único cliente por contacto o por llamadas anteriores.

1. Como Admin o Asesor, abre **Llamada**, pulsa **Actualizar** y selecciona **Atender** en la cola.
2. Si el número está registrado, se muestran los datos del cliente y sus casos. Si aparece **Cliente no registrado**, regístralo o vincúlalo con un cliente existente.
3. Crea un caso desde la atención o vincula uno del cliente y pulsa **Gestionar**. Guarda una nota, selecciona un resultado y finaliza.
4. Consulta el registro en **Ver mi historial**. Admin y Supervisor pueden consultar el historial completo en **Análisis**, y Supervisor tiene acceso de lectura.

Las atenciones nuevas se guardan en `llamadas`. Las gestiones anteriores siguen disponibles en **Inicio**. Al recargar la aplicación, abre **Llamada** para recuperar tu atención en curso.
