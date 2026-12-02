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
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error al obtener los roles: ' . $e->getMessage()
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
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Error al crear el rol: ' . $e->getMessage()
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
            if (DB::table('rol')->where('nombre_rol', $nombre_rol)->where('id_rol', '!=', $id)->exists()) {
                return response()->json(['success' => false, 'message' => 'Ya existe un rol con ese nombre.'], 400);
            }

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
    }

    public function eliminar($id)
    {
        try {
            $tieneUsuarios = DB::table('users')->where('id_rol', $id)->exists()
                || DB::table('usuario')->where('id_rol', $id)->exists();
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
}
