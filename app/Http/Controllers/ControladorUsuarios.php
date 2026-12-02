<?php

namespace App\Http\Controllers;

use App\Models\Caso;
use App\Models\Llamada;
use App\Models\Nota;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class ControladorUsuarios extends Controller
{
    public function listar()
    {
        try {
            $usuarios = DB::table('users')
                ->leftJoin('rol', 'users.id_rol', '=', 'rol.id_rol')
                ->select(
                    'users.id as id_usuario',
                    'users.name as nombre',
                    'users.email as correo',
                    'users.estado',
                    'users.id_rol',
                    'rol.nombre_rol'
                )
                ->orderBy('users.id', 'asc')
                ->get();

            return response()->json([
                'success' => true,
                'usuarios' => $usuarios
            ]);
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'No se pudieron listar los usuarios.',
            ], 500);
        }
    }

    public function crear(Request $solicitud)
    {
        $datos = $this->validarUsuario($solicitud, creando: true);

        try {
            // Validar que el correo no esté registrado previamente
            $correoExiste = DB::table('users')->where('email', $datos['correo'])->exists();
            if ($correoExiste) {
                return response()->json([
                    'success' => false,
                    'message' => 'El correo electrónico ya está registrado por otro usuario.'
                ], 400);
            }

            $id_usuario = DB::table('users')->insertGetId([
                'name' => $datos['nombre'],
                'email' => $datos['correo'],
                'password' => Hash::make($datos['contraseña']),
                'estado' => $datos['estado'],
                'id_rol' => $datos['id_rol'],
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Usuario creado exitosamente.',
                'id_usuario' => $id_usuario
            ]);
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'No se pudo crear el usuario.',
            ], 500);
        }
    }

    public function actualizar(Request $solicitud, $id)
    {
        $datos = $this->validarUsuario($solicitud, creando: false);

        try {
            return DB::transaction(function () use ($id, $datos) {
                $idRolAdmin = $this->bloquearRolAdmin();
                $consulta = DB::table('users')->where('id', $id);
                $usuario = $consulta->first();
                if (!$usuario) {
                    return $this->usuarioNoEncontrado();
                }
                if (((int) $datos['id_rol'] !== $idRolAdmin || $datos['estado'] !== 'Activo')
                    && $this->esUltimoAdminActivo($usuario, $idRolAdmin)) {
                    return $this->ultimoAdminActivo();
                }

                $correoDuplicado = DB::table('users')->where('email', $datos['correo'])
                    ->where('id', '!=', $id)->exists();
                if ($correoDuplicado) {
                    return response()->json([
                        'success' => false,
                        'message' => 'Ese correo electrónico ya pertenece a otro usuario.',
                    ], 400);
                }

                $cambios = [
                    'name' => $datos['nombre'],
                    'email' => $datos['correo'],
                    'estado' => $datos['estado'],
                    'id_rol' => $datos['id_rol'],
                    'updated_at' => now(),
                ];
                if ($datos['contraseña'] !== null && $datos['contraseña'] !== '') {
                    $cambios['password'] = Hash::make($datos['contraseña']);
                }
                $consulta->update($cambios);

                return response()->json(['success' => true, 'message' => 'Usuario actualizado exitosamente.']);
            });
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'No se pudo actualizar el usuario.',
            ], 500);
        }
    }

    public function eliminar($id)
    {
        try {
            return DB::transaction(function () use ($id) {
                $idRolAdmin = $this->bloquearRolAdmin();
                $consulta = DB::table('users')->where('id', $id);
                $usuario = $consulta->first();
                if (!$usuario) {
                    return $this->usuarioNoEncontrado();
                }
                if ($this->esUltimoAdminActivo($usuario, $idRolAdmin)) {
                    return $this->ultimoAdminActivo();
                }
                if (Nota::where('usuario_id', $id)->exists()) {
                    return response()->json([
                        'success' => false,
                        'message' => 'El usuario tiene notas asociadas. Puedes marcarlo como inactivo.',
                    ], 409);
                }
                if (Caso::where('usuario_id', $id)->exists() || Llamada::where('usuario_id', $id)->exists()) {
                    return response()->json([
                        'success' => false,
                        'message' => 'El usuario tiene casos o llamadas asociados. Puedes marcarlo como inactivo.',
                    ], 409);
                }
                if (DB::table('gestion')->where('usuario_id', $id)->exists()) {
                    return response()->json([
                        'success' => false,
                        'message' => 'El usuario tiene gestiones asociadas. Puedes marcarlo como inactivo.',
                    ], 409);
                }

                $consulta->delete();

                return response()->json(['success' => true, 'message' => 'Usuario eliminado correctamente.']);
            });
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'No se pudo eliminar el usuario.',
            ], 500);
        }
    }

    private function validarUsuario(Request $solicitud, bool $creando): array
    {
        $contraseña = $solicitud->input('contraseña', $solicitud->input('contrasena'));
        if (is_string($contraseña)) {
            $contraseña = trim($contraseña);
        }
        $solicitud->merge(['contraseña' => $contraseña]);
        $solicitud->mergeIfMissing(['estado' => 'Activo']);

        $roles = array_keys(config('permisos.roles'));
        return $solicitud->validate([
            'nombre' => ['required', 'string', 'max:255'],
            'correo' => ['required', 'string', 'email', 'max:255'],
            'contraseña' => [$creando ? 'required' : 'nullable', 'string', function ($atributo, $valor, $fallar) {
                if (is_string($valor) && (strlen($valor) > 72 || str_contains($valor, "\0"))) {
                    $fallar('Usa una contraseña de hasta 72 bytes sin caracteres nulos.');
                }
            }],
            'estado' => ['required', Rule::in(['Activo', 'Inactivo'])],
            'id_rol' => ['required', 'integer', Rule::exists('rol', 'id_rol')->whereIn('nombre_rol', $roles)],
        ], [
            'required' => 'El campo :attribute es obligatorio.',
            'string' => 'El campo :attribute debe ser texto.',
            'email' => 'Escribe un correo electrónico válido.',
            'max' => 'El campo :attribute admite hasta :max caracteres.',
            'estado.in' => 'Selecciona Activo o Inactivo.',
            'id_rol.required' => 'Selecciona un rol para el usuario.',
            'id_rol.integer' => 'El identificador del rol debe ser un número entero.',
            'id_rol.exists' => 'Selecciona un rol permitido.',
        ]);

    }

    private function bloquearRolAdmin(): int
    {
        // El bloqueo común evita que dos cambios simultáneos dejen la aplicación sin Admin.
        return (int) DB::table('rol')->where('nombre_rol', 'Admin')->lockForUpdate()->value('id_rol');
    }

    private function esUltimoAdminActivo(object $usuario, int $idRolAdmin): bool
    {
        return (int) $usuario->id_rol === $idRolAdmin && $usuario->estado === 'Activo'
            && !DB::table('users')->where('id_rol', $idRolAdmin)->where('estado', 'Activo')
                ->where('id', '!=', $usuario->id)->exists();
    }

    private function usuarioNoEncontrado()
    {
        return response()->json(['success' => false, 'message' => 'No se encontró el usuario.'], 404);
    }

    private function ultimoAdminActivo()
    {
        return response()->json([
            'success' => false,
            'message' => 'Debe quedar al menos un administrador activo.',
        ], 409);
    }
}
