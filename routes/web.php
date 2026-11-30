<?php

use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Http\Request;

Route::get('/', function () {
    return view('welcome');
});

// ============================================================================
// API ROUTES PARA TIMECALLED (Conectado a MySQL 'time_called')
// ============================================================================
Route::prefix('api')->group(function () {
    
    // 1. POST /api/login - Soporta tanto la tabla 'usuario' como 'users'
    Route::post('/login', function (Request $request) {
        $correo = trim($request->input('correo', $request->input('email', '')));
        $contraseña = trim($request->input('contraseña', $request->input('contrasena', $request->input('password', ''))));

        if (empty($correo) || empty($contraseña)) {
            return response()->json([
                'success' => false,
                'message' => 'Debe proporcionar correo y contraseña.'
            ], 400);
        }

        try {
            // 1. Intentar autenticar contra la tabla 'usuario' (TimeCalled nativa)
            $user = DB::table('usuario')
                ->join('rol', 'usuario.id_rol', '=', 'rol.id_rol')
                ->where('usuario.correo', $correo)
                ->where('usuario.contraseña', $contraseña)
                ->where('usuario.estado', 'Activo')
                ->select(
                    'usuario.id_usuario',
                    'usuario.nombre',
                    'usuario.correo',
                    'usuario.estado',
                    'rol.id_rol',
                    'rol.nombre_rol'
                )
                ->first();

            if ($user) {
                // Registrar inicio de sesión en tabla 'sesion'
                DB::table('sesion')->insert([
                    'fecha_inicio' => now(),
                    'id_usuario' => $user->id_usuario
                ]);

                return response()->json([
                    'success' => true,
                    'message' => 'Inicio de sesión exitoso',
                    'user' => [
                        'id_usuario' => $user->id_usuario,
                        'nombre' => $user->nombre,
                        'correo' => $user->correo,
                        'id_rol' => $user->id_rol,
                        'nombre_rol' => $user->nombre_rol
                    ]
                ]);
            }

            // 2. Si no se encontró en 'usuario', verificar contra la tabla 'users' (Laravel Seeder)
            $laravelUser = DB::table('users')->where('email', $correo)->first();
            if ($laravelUser && Hash::check($contraseña, $laravelUser->password)) {
                return response()->json([
                    'success' => true,
                    'message' => 'Inicio de sesión exitoso',
                    'user' => [
                        'id_usuario' => $laravelUser->id,
                        'nombre' => $laravelUser->name,
                        'correo' => $laravelUser->email,
                        'id_rol' => 1,
                        'nombre_rol' => 'Admin'
                    ]
                ]);
            }

            return response()->json([
                'success' => false,
                'message' => 'Credenciales incorrectas o usuario inactivo.'
            ], 401);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error en el servidor al autenticar usuario.',
                'error' => $e->getMessage()
            ], 500);
        }
    });

    // ========================================================================
    // 2. CRUD DE ROLES (Tabla: 'rol')
    // ========================================================================

    // 2.1 GET /api/roles - Listar todos los roles desde la base de datos
    Route::get('/roles', function () {
        try {
            $roles = DB::table('rol')
                ->select('id_rol', 'nombre_rol')
                ->orderBy('id_rol', 'asc')
                ->get();

            return response()->json([
                'success' => true,
                'roles' => $roles
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error al obtener los roles: ' . $e->getMessage()
            ], 500);
        }
    });

    // 2.2 POST /api/roles - Crear un nuevo rol
    Route::post('/roles', function (Request $request) {
        $nombre_rol = trim($request->input('nombre_rol', ''));

        if (empty($nombre_rol)) {
            return response()->json([
                'success' => false,
                'message' => 'El nombre del rol es obligatorio.'
            ], 400);
        }

        try {
            // Verificar si el rol ya existe en la base de datos
            $existe = DB::table('rol')->where('nombre_rol', $nombre_rol)->exists();
            if ($existe) {
                return response()->json([
                    'success' => false,
                    'message' => 'Ya existe un rol con ese nombre.'
                ], 400);
            }

            $id_rol = DB::table('rol')->insertGetId([
                'nombre_rol' => $nombre_rol
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Rol creado exitosamente.',
                'id_rol' => $id_rol
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error al crear el rol: ' . $e->getMessage()
            ], 500);
        }
    });

    // 2.3 PUT /api/roles/{id} - Actualizar un rol existente
    Route::put('/roles/{id}', function (Request $request, $id) {
        $nombre_rol = trim($request->input('nombre_rol', ''));

        if (empty($nombre_rol)) {
            return response()->json([
                'success' => false,
                'message' => 'El nombre del rol es obligatorio.'
            ], 400);
        }

        try {
            DB::table('rol')
                ->where('id_rol', $id)
                ->update(['nombre_rol' => $nombre_rol]);

            return response()->json([
                'success' => true,
                'message' => 'Rol actualizado correctamente.'
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error al actualizar el rol: ' . $e->getMessage()
            ], 500);
        }
    });

    // 2.4 DELETE /api/roles/{id} - Eliminar un rol (si no tiene usuarios asignados)
    Route::delete('/roles/{id}', function ($id) {
        try {
            $tieneUsuarios = DB::table('usuario')->where('id_rol', $id)->exists();
            if ($tieneUsuarios) {
                return response()->json([
                    'success' => false,
                    'message' => 'No se puede eliminar este rol porque tiene usuarios asignados.'
                ], 400);
            }

            DB::table('rol')->where('id_rol', $id)->delete();

            return response()->json([
                'success' => true,
                'message' => 'Rol eliminado correctamente.'
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error al eliminar el rol: ' . $e->getMessage()
            ], 500);
        }
    });

    // 3. GET /api/dashboard - Métricas en tiempo real de 'gestion'
    Route::get('/dashboard', function () {
        try {
            $total_llamadas = DB::table('gestion')->count();

            $tmo_promedio = DB::table('gestion')
                ->whereNotNull('fecha_fin')
                ->selectRaw('COALESCE(AVG(TIMESTAMPDIFF(SECOND, fecha_inicio, fecha_fin)), 0) as tmo')
                ->value('tmo') ?? 0;

            $recientes = DB::table('gestion')
                ->leftJoin('usuario', 'gestion.id_usuario', '=', 'usuario.id_usuario')
                ->leftJoin('cliente', 'gestion.id_cliente', '=', 'cliente.id_cliente')
                ->select(
                    'gestion.id_gestion',
                    'gestion.fecha_inicio',
                    'gestion.fecha_fin',
                    'gestion.tiempo_espera',
                    'gestion.motivo_consulta',
                    'gestion.resultado_gestion',
                    'usuario.nombre as nombre_asesor',
                    'cliente.nombre as nombre_cliente'
                )
                ->orderByDesc('gestion.id_gestion')
                ->limit(10)
                ->get();

            return response()->json([
                'success' => true,
                'metrics' => [
                    'total_llamadas' => $total_llamadas,
                    'tmo_promedio' => round((float)$tmo_promedio),
                    'atenciones_recientes' => $recientes
                ]
            ]);
        } catch (\Throwable $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    });

    // 4. POST /api/gestion - Guardar atención en 'gestion' (HU-001)
    Route::post('/gestion', function (Request $request) {
        try {
            $id_gestion = DB::table('gestion')->insertGetId([
                'fecha_inicio' => $request->input('fecha_inicio') ? date('Y-m-d H:i:s', strtotime($request->input('fecha_inicio'))) : now(),
                'fecha_fin' => $request->input('fecha_fin') ? date('Y-m-d H:i:s', strtotime($request->input('fecha_fin'))) : now(),
                'tiempo_espera' => $request->input('tiempo_espera', 0),
                'motivo_consulta' => $request->input('motivo_consulta', 'Consulta General'),
                'resultado_gestion' => $request->input('resultado_gestion', 'Resuelto'),
                'es_primer_contacto' => 1,
                'id_usuario' => $request->input('id_usuario', 1),
                'id_cliente' => $request->input('id_cliente', 1)
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Gestión guardada exitosamente en la base de datos MySQL',
                'id_gestion' => $id_gestion
            ]);
        } catch (\Throwable $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    });

    // 5. GET /api/clientes - Directorio de clientes
    Route::get('/clientes', function () {
        try {
            $clientes = DB::table('cliente')->select('id_cliente', 'identificacion', 'nombre', 'telefono_contacto')->get();
            return response()->json(['success' => true, 'clientes' => $clientes]);
        } catch (\Throwable $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    });

    // ========================================================================
    // 6. CRUD DE USUARIOS (Tabla: 'usuario' relacionada con 'rol')
    // ========================================================================

    // 6.1 GET /api/usuarios - Listar todos los usuarios con su rol
    Route::get('/usuarios', function () {
        try {
            $usuarios = DB::table('usuario')
                ->leftJoin('rol', 'usuario.id_rol', '=', 'rol.id_rol')
                ->select(
                    'usuario.id_usuario',
                    'usuario.nombre',
                    'usuario.correo',
                    'usuario.estado',
                    'usuario.id_rol',
                    'rol.nombre_rol'
                )
                ->orderBy('usuario.id_usuario', 'asc')
                ->get();

            return response()->json([
                'success' => true,
                'usuarios' => $usuarios
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error al listar usuarios: ' . $e->getMessage()
            ], 500);
        }
    });

    // 6.2 POST /api/usuarios - Crear un nuevo usuario en la base de datos
    Route::post('/usuarios', function (Request $request) {
        $nombre = trim($request->input('nombre', ''));
        $correo = trim($request->input('correo', ''));
        $contraseña = trim($request->input('contraseña', $request->input('contrasena', '')));
        $estado = trim($request->input('estado', 'Activo'));
        $id_rol = (int) $request->input('id_rol', 1);

        if (empty($nombre) || empty($correo) || empty($contraseña)) {
            return response()->json([
                'success' => false,
                'message' => 'Todos los campos (nombre, correo y contraseña) son obligatorios.'
            ], 400);
        }

        try {
            // Validar que el correo no esté registrado previamente
            $correoExiste = DB::table('usuario')->where('correo', $correo)->exists();
            if ($correoExiste) {
                return response()->json([
                    'success' => false,
                    'message' => 'El correo electrónico ya está registrado por otro usuario.'
                ], 400);
            }

            $id_usuario = DB::table('usuario')->insertGetId([
                'nombre' => $nombre,
                'correo' => $correo,
                'contraseña' => $contraseña,
                'estado' => $estado,
                'id_rol' => $id_rol
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Usuario creado exitosamente.',
                'id_usuario' => $id_usuario
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error al crear el usuario: ' . $e->getMessage()
            ], 500);
        }
    });

    // 6.3 PUT /api/usuarios/{id} - Actualizar los datos de un usuario existente
    Route::put('/usuarios/{id}', function (Request $request, $id) {
        $nombre = trim($request->input('nombre', ''));
        $correo = trim($request->input('correo', ''));
        $contraseña = trim($request->input('contraseña', $request->input('contrasena', '')));
        $estado = trim($request->input('estado', 'Activo'));
        $id_rol = (int) $request->input('id_rol', 1);

        if (empty($nombre) || empty($correo)) {
            return response()->json([
                'success' => false,
                'message' => 'El nombre y el correo electrónico son obligatorios.'
            ], 400);
        }

        try {
            // Validar que el correo no pertenezca a otro usuario distinto
            $correoDuplicado = DB::table('usuario')
                ->where('correo', $correo)
                ->where('id_usuario', '!=', $id)
                ->exists();

            if ($correoDuplicado) {
                return response()->json([
                    'success' => false,
                    'message' => 'Ese correo electrónico ya pertenece a otro usuario.'
                ], 400);
            }

            $datosActualizar = [
                'nombre' => $nombre,
                'correo' => $correo,
                'estado' => $estado,
                'id_rol' => $id_rol
            ];

            // Si el usuario escribió una nueva contraseña, también la actualizamos
            if (!empty($contraseña)) {
                $datosActualizar['contraseña'] = $contraseña;
            }

            DB::table('usuario')
                ->where('id_usuario', $id)
                ->update($datosActualizar);

            return response()->json([
                'success' => true,
                'message' => 'Usuario actualizado exitosamente.'
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error al actualizar el usuario: ' . $e->getMessage()
            ], 500);
        }
    });

    // 6.4 DELETE /api/usuarios/{id} - Eliminar un usuario de la base de datos
    Route::delete('/usuarios/{id}', function ($id) {
        try {
            // Eliminar primero sus sesiones registradas para evitar error de llave foránea
            DB::table('sesion')->where('id_usuario', $id)->delete();

            // Intentar eliminar el usuario
            DB::table('usuario')->where('id_usuario', $id)->delete();

            return response()->json([
                'success' => true,
                'message' => 'Usuario eliminado correctamente.'
            ]);
        } catch (\Throwable $e) {
            // Si el usuario tiene gestiones de llamadas históricas asociadas (llave foránea en 'gestion'),
            // lo pasamos a estado 'Inactivo' para conservar el historial de llamadas sin perder integridad.
            try {
                DB::table('usuario')
                    ->where('id_usuario', $id)
                    ->update(['estado' => 'Inactivo']);

                return response()->json([
                    'success' => true,
                    'message' => 'El usuario tiene llamadas registradas en el historial, por lo que fue cambiado a estado Inactivo.'
                ]);
            } catch (\Throwable $ex) {
                return response()->json([
                    'success' => false,
                    'message' => 'No se pudo eliminar el usuario: ' . $e->getMessage()
                ], 500);
            }
        }
    });
});
