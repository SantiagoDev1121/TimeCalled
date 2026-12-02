<?php

namespace App\Http\Controllers;

use App\Exportaciones\ExportadorListados;
use App\Models\Caso;
use App\Models\Cliente;
use App\Models\Llamada;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ControladorClientes extends Controller
{
    public function mostrar(string $id)
    {
        $cliente = Cliente::select('id_cliente', 'identificacion', 'nombre', 'telefono_contacto')
            ->with(['casos' => fn ($consulta) => $consulta
                ->select('id_caso', 'id_cliente', 'asunto', 'estado', 'fecha_creacion')
                ->orderByDesc('fecha_creacion')
                ->orderByDesc('id_caso')])
            ->find($id);

        if (!$cliente) {
            return $this->clienteNoEncontrado();
        }

        return response()->json(['success' => true, 'cliente' => $cliente]);
    }

    public function listar(Request $solicitud)
    {
        try {
            $clientes = $this->consultaDirectorio()->get();

            $rol = $solicitud->user()->rol->nombre_rol;

            return response()->json([
                'success' => true,
                'clientes' => $clientes,
                'permisos' => [
                    'editar' => in_array($rol, config('permisos.clientes.editar'), true),
                    'eliminar' => in_array($rol, config('permisos.clientes.eliminar'), true),
                ],
            ]);
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'Error al listar clientes.'
            ], 500);
        }
    }

    public function exportar(Request $solicitud, ExportadorListados $exportador)
    {
        $filas = $this->consultaDirectorio()->lazy()->map(fn (Cliente $cliente) => [
            $cliente->id_cliente, $cliente->identificacion, $cliente->nombre, $cliente->telefono_contacto,
        ]);

        return $exportador->exportarListado($solicitud, 'Clientes', ['ID', 'Documento', 'Nombre', 'Teléfono'], $filas);
    }

    private function consultaDirectorio(): Builder
    {
        return Cliente::select('id_cliente', 'identificacion', 'nombre', 'telefono_contacto')->orderBy('id_cliente');
    }

    public function crear(Request $solicitud)
    {
        $datos = $this->validarCliente($solicitud);

        try {
            $existe = DB::table('cliente')->where('identificacion', $datos['identificacion'])->exists();
            if ($existe) {
                return response()->json([
                    'success' => false,
                    'message' => 'Ya existe un cliente registrado con esa identificación.'
                ], 400);
            }

            $id_cliente = DB::table('cliente')->insertGetId($datos);

            return response()->json([
                'success' => true,
                'message' => 'Cliente creado exitosamente.',
                'id_cliente' => $id_cliente
            ]);
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'Error al crear el cliente.'
            ], 500);
        }
    }

    public function actualizar(Request $solicitud, $id)
    {
        $datos = $this->validarCliente($solicitud);

        try {
            $cliente = DB::table('cliente')->where('id_cliente', $id);
            if (!$cliente->exists()) {
                return $this->clienteNoEncontrado();
            }

            $duplicado = DB::table('cliente')
                ->where('identificacion', $datos['identificacion'])
                ->where('id_cliente', '!=', $id)
                ->exists();

            if ($duplicado) {
                return response()->json([
                    'success' => false,
                    'message' => 'Esa identificación ya pertenece a otro cliente.'
                ], 400);
            }

            if ($cliente->update($datos) === 0 && !$cliente->exists()) {
                return $this->clienteNoEncontrado();
            }

            return response()->json([
                'success' => true,
                'message' => 'Cliente actualizado exitosamente.'
            ]);
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'Error al actualizar el cliente.'
            ], 500);
        }
    }

    public function eliminar($id)
    {
        try {
            $cliente = DB::table('cliente')->where('id_cliente', $id);
            if (!$cliente->exists()) {
                return $this->clienteNoEncontrado();
            }

            $tieneGestiones = DB::table('gestion')->where('id_cliente', $id)->exists();
            if ($tieneGestiones) {
                return response()->json([
                    'success' => false,
                    'message' => 'No se puede eliminar este cliente porque tiene gestiones de llamadas registradas en el historial.'
                ], 400);
            }

            if (Caso::where('id_cliente', $id)->exists()) {
                return response()->json([
                    'success' => false,
                    'message' => 'No se puede eliminar este cliente porque tiene casos asociados.',
                ], 400);
            }

            if (Llamada::where('cliente_id', $id)->exists()) {
                return response()->json([
                    'success' => false,
                    'message' => 'No se puede eliminar este cliente porque tiene llamadas asociadas.',
                ], 409);
            }

            if ($cliente->delete() === 0) {
                return $this->clienteNoEncontrado();
            }

            return response()->json([
                'success' => true,
                'message' => 'Cliente eliminado correctamente.'
            ]);
        } catch (\Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'No se pudo eliminar el cliente.'
            ], 500);
        }
    }

    private function validarCliente(Request $solicitud): array
    {
        return $solicitud->validate([
            'identificacion' => ['required', 'string', 'max:80'],
            'nombre' => ['required', 'string', 'max:255'],
            'telefono_contacto' => ['required', 'string', 'max:50'],
        ], [
            'required' => 'El campo :attribute es obligatorio.',
            'string' => 'El campo :attribute debe ser texto.',
            'max' => 'El campo :attribute admite hasta :max caracteres.',
        ], [
            'identificacion' => 'identificación',
            'telefono_contacto' => 'teléfono de contacto',
        ]);
    }

    private function clienteNoEncontrado()
    {
        return response()->json(['success' => false, 'message' => 'No se encontró el cliente.'], 404);
    }
}
