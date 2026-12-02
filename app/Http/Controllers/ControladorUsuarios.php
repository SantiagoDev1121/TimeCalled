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
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error al listar usuarios: ' . $e->getMessage()
            ], 500);
        }
    }

    public function crear(Request $request)
    {
        $nombre = trim($request->input('nombre', ''));
        $correo = trim($request->input('correo', ''));
        $contraseña = trim($request->input('contraseña', $request->input('contrasena', '')));
        $estado = trim($request->input('estado', 'Activo'));

        if (empty($nombre) || empty($correo) || empty($contraseña)) {
            return response()->json([
                'success' => false,
                'message' => 'Todos los campos (nombre, correo y contraseña) son obligatorios.'
            ], 400);
        }

        $id_rol = $this->validarRol($request);

        try {
            // Validar que el correo no esté registrado previamente
            $correoExiste = DB::table('users')->where('email', $correo)->exists();
            if ($correoExiste) {
                return response()->json([
                    'success' => false,
                    'message' => 'El correo electrónico ya está registrado por otro usuario.'
                ], 400);
            }

            $id_usuario = DB::table('users')->insertGetId([
                'name' => $nombre,
                'email' => $correo,
                'password' => Hash::make($contraseña),
                'estado' => $estado,
                'id_rol' => $id_rol,
                'created_at' => now(),
                'updated_at' => now(),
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
    }

    public function actualizar(Request $request, $id)
    {
        $nombre = trim($request->input('nombre', ''));
        $correo = trim($request->input('correo', ''));
        $contraseña = trim($request->input('contraseña', $request->input('contrasena', '')));
        $estado = trim($request->input('estado', 'Activo'));

        if (empty($nombre) || empty($correo)) {
            return response()->json([
                'success' => false,
                'message' => 'El nombre y el correo electrónico son obligatorios.'
            ], 400);
        }

        $id_rol = $this->validarRol($request);

        try {
            // Validar que el correo no pertenezca a otro usuario distinto
            $correoDuplicado = DB::table('users')
                ->where('email', $correo)
                ->where('id', '!=', $id)
                ->exists();

            if ($correoDuplicado) {
                return response()->json([
                    'success' => false,
                    'message' => 'Ese correo electrónico ya pertenece a otro usuario.'
                ], 400);
            }

            $datosActualizar = [
                'name' => $nombre,
                'email' => $correo,
                'estado' => $estado,
                'id_rol' => $id_rol,
                'updated_at' => now(),
            ];

            // Si el usuario escribió una nueva contraseña, también la actualizamos con Hash
            if (!empty($contraseña)) {
                $datosActualizar['password'] = Hash::make($contraseña);
            }

            DB::table('users')
                ->where('id', $id)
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
    }

    public function eliminar($id)
    {
        try {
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

            DB::table('users')->where('id', $id)->delete();

            return response()->json([
                'success' => true,
                'message' => 'Usuario eliminado correctamente.'
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'No se pudo eliminar el usuario: ' . $e->getMessage()
            ], 500);
        }
    }

    private function validarRol(Request $solicitud): int
    {
        $roles = array_keys(config('permisos.roles'));
        $datos = $solicitud->validate([
            'id_rol' => ['required', 'integer', Rule::exists('rol', 'id_rol')->whereIn('nombre_rol', $roles)],
        ], [
            'id_rol.required' => 'Selecciona un rol para el usuario.',
            'id_rol.integer' => 'El identificador del rol debe ser un número entero.',
            'id_rol.exists' => 'Selecciona un rol permitido.',
        ]);

        return (int) $datos['id_rol'];
    }
}
