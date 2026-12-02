<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;

class ControladorAcceso extends Controller
{
    public function iniciarSesion(Request $solicitud)
    {
        $solicitud->merge([
            'correo' => $solicitud->input('correo', $solicitud->input('email')),
            'contraseña' => $solicitud->input('contraseña', $solicitud->input('contrasena', $solicitud->input('password'))),
        ]);
        $datos = $solicitud->validate([
            'correo' => ['required', 'string'],
            'contraseña' => ['required', 'string'],
        ], [
            'correo.required' => 'Debes escribir tu correo.',
            'correo.string' => 'El correo debe ser un texto.',
            'contraseña.required' => 'Debes escribir tu contraseña.',
            'contraseña.string' => 'La contraseña debe ser un texto.',
        ]);

        try {
            $usuario = User::with('rol')->where('email', $datos['correo'])->where('estado', 'Activo')->first();
            if (!$usuario || Hash::info($usuario->password)['algoName'] === 'unknown'
                || !Hash::check($datos['contraseña'], $usuario->password)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Credenciales incorrectas o usuario inactivo.',
                ], 401);
            }

            $nombreRol = $usuario->rol?->nombre_rol ?? '';
            if (!isset(config('permisos.roles')[$nombreRol])) {
                return response()->json(['success' => false, 'message' => 'Tu cuenta no tiene un rol habilitado.'], 403);
            }

            Auth::login($usuario);

            return response()->json([
                'success' => true,
                'message' => 'Inicio de sesión exitoso',
                'user' => $this->datosUsuario($usuario),
                'token_csrf' => $solicitud->session()->token(),
            ]);
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'Error en el servidor al autenticar usuario.'
            ], 500);
        }
    }

    public function consultarSesion(Request $solicitud)
    {
        return response()->json(['success' => true, 'user' => $this->datosUsuario($solicitud->user())]);
    }

    public function cerrarSesion(Request $solicitud)
    {
        Auth::logout();
        $solicitud->session()->invalidate();
        $solicitud->session()->regenerateToken();

        return response()->json(['success' => true, 'message' => 'Sesión cerrada.']);
    }

    private function datosUsuario(User $usuario): array
    {
        $nombreRol = $usuario->rol->nombre_rol;

        return [
            'id_usuario' => $usuario->id,
            'nombre' => $usuario->name,
            'correo' => $usuario->email,
            'id_rol' => $usuario->id_rol,
            'nombre_rol' => $nombreRol,
            'modulos' => config('permisos.roles')[$nombreRol],
        ];
    }
}
