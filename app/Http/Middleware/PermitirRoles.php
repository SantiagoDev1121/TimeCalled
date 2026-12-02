<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class PermitirRoles
{
    public function handle(Request $solicitud, Closure $siguiente, string ...$rolesPermitidos): Response
    {
        $usuario = $solicitud->user();

        if (!$usuario) {
            return response()->json(['success' => false, 'message' => 'Debes iniciar sesión.'], 401);
        }

        $nombreRol = $usuario->rol?->nombre_rol ?? '';
        $roles = config('permisos.roles');

        if ($usuario->estado !== 'Activo' || !isset($roles[$nombreRol])
            || ($rolesPermitidos !== [] && !in_array($nombreRol, $rolesPermitidos, true))) {
            return response()->json(['success' => false, 'message' => 'No tienes permiso para acceder a este recurso.'], 403);
        }

        return $siguiente($solicitud);
    }
}
