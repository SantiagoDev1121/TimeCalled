<?php

namespace App\Http\Controllers;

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
            return response()->json(['success' => false, 'message' => 'No se encontró el cliente.'], 404);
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

    public function exportar(Request $solicitud)
    {
        $filas = $this->consultaDirectorio()->lazy()->map(fn (Cliente $cliente) => [
            $cliente->id_cliente, $cliente->identificacion, $cliente->nombre, $cliente->telefono_contacto,
        ]);

        return $this->exportarListado($solicitud, 'Clientes', ['ID', 'Documento', 'Nombre', 'Teléfono'], $filas);
    }

    private function consultaDirectorio(): Builder
    {
        return Cliente::select('id_cliente', 'identificacion', 'nombre', 'telefono_contacto')->orderBy('id_cliente');
    }

    public function crear(Request $solicitud)
    {
        $identificacion = trim($solicitud->input('identificacion', ''));
        $nombre = trim($solicitud->input('nombre', ''));
        $telefono_contacto = trim($solicitud->input('telefono_contacto', ''));

        if (empty($identificacion) || empty($nombre) || empty($telefono_contacto)) {
            return response()->json([
                'success' => false,
                'message' => 'Todos los campos (identificación, nombre y teléfono) son obligatorios.'
            ], 400);
        }

        try {
            $existe = DB::table('cliente')->where('identificacion', $identificacion)->exists();
            if ($existe) {
                return response()->json([
                    'success' => false,
                    'message' => 'Ya existe un cliente registrado con esa identificación.'
                ], 400);
            }

            $id_cliente = DB::table('cliente')->insertGetId([
                'identificacion' => $identificacion,
                'nombre' => $nombre,
                'telefono_contacto' => $telefono_contacto,
            ]);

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
        $identificacion = trim($solicitud->input('identificacion', ''));
        $nombre = trim($solicitud->input('nombre', ''));
        $telefono_contacto = trim($solicitud->input('telefono_contacto', ''));

        if (empty($identificacion) || empty($nombre) || empty($telefono_contacto)) {
            return response()->json([
                'success' => false,
                'message' => 'Todos los campos (identificación, nombre y teléfono) son obligatorios.'
            ], 400);
        }

        try {
            $duplicado = DB::table('cliente')
                ->where('identificacion', $identificacion)
                ->where('id_cliente', '!=', $id)
                ->exists();

            if ($duplicado) {
                return response()->json([
                    'success' => false,
                    'message' => 'Esa identificación ya pertenece a otro cliente.'
                ], 400);
            }

            DB::table('cliente')
                ->where('id_cliente', $id)
                ->update([
                    'identificacion' => $identificacion,
                    'nombre' => $nombre,
                    'telefono_contacto' => $telefono_contacto,
                ]);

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

            DB::table('cliente')->where('id_cliente', $id)->delete();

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
}
