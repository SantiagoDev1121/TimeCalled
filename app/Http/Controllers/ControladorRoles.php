<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ControladorRoles extends Controller
{
    public function listar()
    {
        try {
            $roles = DB::table('rol')
                ->select('id_rol', 'nombre_rol')
                ->orderBy('id_rol', 'asc')
                ->get();

            return response()->json([
                'success' => true,
                'roles' => $roles,
                'roles_permitidos' => array_keys(config('permisos.roles')),
            ]);
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'No se pudieron obtener los roles.',
            ], 500);
        }
    }

    public function crear(Request $solicitud)
    {
        $nombre_rol = $this->validarNombre($solicitud);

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
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'No se pudo crear el rol.',
            ], 500);
        }
    }

    public function actualizar(Request $solicitud, $id)
    {
        $nombre_rol = $this->validarNombre($solicitud);

        if (empty($nombre_rol)) {
            return response()->json([
                'success' => false,
                'message' => 'El nombre del rol es obligatorio.'
            ], 400);
        }

        try {
            return DB::transaction(function () use ($id, $nombre_rol) {
                $consulta = DB::table('rol')->where('id_rol', $id);
                $rol = $consulta->lockForUpdate()->first();
                if (!$rol) {
                    return $this->rolNoEncontrado();
                }
                if ($rol->nombre_rol === 'Admin' && $nombre_rol !== 'Admin'
                    && DB::table('users')->where('id_rol', $id)->where('estado', 'Activo')->exists()) {
                    return response()->json([
                        'success' => false,
                        'message' => 'No se puede cambiar el nombre del rol Admin mientras tenga administradores activos.',
                    ], 409);
                }
                if (DB::table('rol')->where('nombre_rol', $nombre_rol)->where('id_rol', '!=', $id)->exists()) {
                    return response()->json(['success' => false, 'message' => 'Ya existe un rol con ese nombre.'], 400);
                }

                $consulta->update(['nombre_rol' => $nombre_rol]);

                return response()->json(['success' => true, 'message' => 'Rol actualizado correctamente.']);
            });
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'No se pudo actualizar el rol.',
            ], 500);
        }
    }

    public function eliminar($id)
    {
        try {
            $rol = DB::table('rol')->where('id_rol', $id);
            if (!$rol->exists()) {
                return $this->rolNoEncontrado();
            }

            $tieneUsuarios = DB::table('users')->where('id_rol', $id)->exists()
                || DB::table('usuario')->where('id_rol', $id)->exists();
            if ($tieneUsuarios) {
                return response()->json([
                    'success' => false,
                    'message' => 'No se puede eliminar este rol porque tiene usuarios asignados.'
                ], 400);
            }

            if ($rol->delete() === 0) {
                return $this->rolNoEncontrado();
            }

            return response()->json([
                'success' => true,
                'message' => 'Rol eliminado correctamente.'
            ]);
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'No se pudo eliminar el rol.',
            ], 500);
        }
    }

    private function validarNombre(Request $solicitud): string
    {
        $datos = $solicitud->validate([
            'nombre_rol' => ['nullable', 'string', Rule::in(array_keys(config('permisos.roles')))],
        ], [
            'nombre_rol.string' => 'El nombre del rol debe ser un texto.',
            'nombre_rol.in' => 'Selecciona un rol permitido.',
        ]);

        return $datos['nombre_rol'] ?? '';
    }

    private function rolNoEncontrado()
    {
        return response()->json(['success' => false, 'message' => 'No se encontró el rol.'], 404);
    }
}
