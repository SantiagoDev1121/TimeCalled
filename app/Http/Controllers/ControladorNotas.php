<?php

namespace App\Http\Controllers;

use App\Models\Caso;
use App\Models\Nota;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

class ControladorNotas extends Controller
{
    public function listar(Request $solicitud)
    {
        $notas = $this->notasPropias($solicitud)->latest()->orderByDesc('id')->get();

        return response()->json(['success' => true, 'notas' => $notas]);
    }

    public function crear(Request $solicitud)
    {
        $datos = $solicitud->validate([
            'usuario_id' => ['missing'],
            'caso_id' => ['nullable', 'integer', 'exists:caso,id_caso'],
            'titulo' => $solicitud->filled('caso_id') ? ['missing'] : ['required', 'string', 'max:150'],
            'contenido' => ['required', 'string', 'max:10000'],
        ], $this->mensajes());

        $datos['usuario_id'] = $solicitud->user()->id;
        if (isset($datos['caso_id'])) {
            $caso = Caso::with('cliente:id_cliente,nombre,telefono_contacto')->find($datos['caso_id']);
            abort_unless($caso?->cliente, 404, 'No se encontró el caso o su cliente.');
            // Guarda el nombre y el contacto que tenía el cliente al escribir la nota.
            $datos['nombre_cliente'] = $caso->cliente->nombre;
            $datos['numero_cliente'] = $caso->cliente->telefono_contacto;
        }

        $nota = Nota::create($datos + ['titulo' => null, 'caso_id' => null])->load('caso:id_caso,asunto');

        return response()->json(['success' => true, 'message' => 'Nota guardada.', 'nota' => $nota], 201);
    }

    public function mostrar(Request $solicitud, string $id)
    {
        return response()->json(['success' => true, 'nota' => $this->buscarPropia($solicitud, $id)]);
    }

    public function actualizar(Request $solicitud, string $id)
    {
        $nota = $this->buscarPropia($solicitud, $id);
        $datos = $solicitud->validate([
            'usuario_id' => ['missing'],
            'caso_id' => ['missing'],
            'titulo' => $nota->caso_id ? ['missing'] : ['required', 'string', 'max:150'],
            'contenido' => ['required', 'string', 'max:10000'],
        ], $this->mensajes());

        $nota->update($datos);

        return response()->json(['success' => true, 'message' => 'Nota actualizada.', 'nota' => $nota]);
    }

    public function eliminar(Request $solicitud, string $id)
    {
        $this->buscarPropia($solicitud, $id)->delete();

        return response()->json(['success' => true, 'message' => 'Nota eliminada.']);
    }

    private function notasPropias(Request $solicitud): Builder
    {
        return Nota::with('caso:id_caso,asunto')->where('usuario_id', $solicitud->user()->id);
    }

    private function buscarPropia(Request $solicitud, string $id): Nota
    {
        $nota = $this->notasPropias($solicitud)->find($id);
        abort_unless($nota, 404, 'No se encontró la nota.');

        return $nota;
    }

    private function mensajes(): array
    {
        return [
            'usuario_id.missing' => 'La nota pertenece al usuario de la sesión.',
            'caso_id.missing' => 'El caso relacionado no se puede cambiar.',
            'caso_id.integer' => 'Selecciona un caso válido.',
            'caso_id.exists' => 'No se encontró el caso seleccionado.',
            'titulo.required' => 'Escribe el título de la nota personal.',
            'titulo.missing' => 'Las notas de caso usan el número del caso como referencia.',
            'titulo.string' => 'El título debe ser texto.',
            'titulo.max' => 'El título no puede superar 150 caracteres.',
            'contenido.required' => 'Escribe el contenido o las observaciones de la nota.',
            'contenido.string' => 'El contenido debe ser texto.',
            'contenido.max' => 'El contenido no puede superar 10000 caracteres.',
        ];
    }
}
