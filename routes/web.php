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

    // 2. GET /api/roles - Lista de roles disponibles
    Route::get('/roles', function () {
        try {
            $roles = DB::table('rol')->select('id_rol', 'nombre_rol')->orderBy('id_rol', 'asc')->get();
            return response()->json(['success' => true, 'roles' => $roles]);
        } catch (\Throwable $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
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

    // 6. GET /api/usuarios - Lista de usuarios y sus roles
    Route::get('/usuarios', function () {
        try {
            $usuarios = DB::table('usuario')
                ->leftJoin('rol', 'usuario.id_rol', '=', 'rol.id_rol')
                ->select('usuario.id_usuario', 'usuario.nombre', 'usuario.correo', 'usuario.estado', 'rol.nombre_rol')
                ->get();
            return response()->json(['success' => true, 'usuarios' => $usuarios]);
        } catch (\Throwable $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    });
});
