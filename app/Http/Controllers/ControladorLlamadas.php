<?php

namespace App\Http\Controllers;

use App\Models\Caso;
use App\Models\Llamada;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ControladorLlamadas extends Controller
{
    public function cola()
    {
        $llamadas = Llamada::with('cliente:id_cliente,nombre,identificacion,telefono_contacto')
            ->where('estado', 'en_cola')->orderBy('fecha_ingreso_cola')->orderBy('id')->get();

        return response()->json(['success' => true, 'llamadas' => $llamadas, 'resultados' => Llamada::RESULTADOS]);
    }

    public function listar(Request $solicitud)
    {
        $datos = $solicitud->validate([
            'estado' => ['nullable', Rule::in(['en_curso', 'finalizada'])],
        ], ['estado.in' => 'Selecciona un estado válido.']);

        $consulta = $this->historial($solicitud);
        if (!empty($datos['estado'])) {
            $consulta->where('estado', $datos['estado']);
        }
        $llamadas = $consulta->orderByDesc('fecha_inicio')->orderByDesc('id')->get();

        return response()->json(['success' => true, 'llamadas' => $llamadas, 'resultados' => Llamada::RESULTADOS]);
    }

    public function mostrar(Request $solicitud, string $id)
    {
        $llamada = $this->historial($solicitud)->find($id);
        abort_unless($llamada, 404, 'No se encontró la llamada.');

        return response()->json(['success' => true, 'llamada' => $llamada]);
    }

    public function atender(Request $solicitud, string $id)
    {
        $idAsesor = $solicitud->user()->id;
        $llamada = DB::transaction(function () use ($id, $idAsesor) {
            // El bloqueo del asesor serializa dos intentos de atención con la misma cuenta.
            User::whereKey($idAsesor)->lockForUpdate()->firstOrFail();
            $activa = Llamada::where('usuario_id', $idAsesor)->where('estado', 'en_curso')->exists();
            abort_if($activa, 409, 'Ya tienes una llamada en curso.');

            $llamada = Llamada::lockForUpdate()->find($id);
            abort_unless($llamada, 404, 'No se encontró la llamada.');
            abort_if($llamada->estado !== 'en_cola', 409, 'La llamada ya no está disponible en la cola.');

            $inicio = now();
            $llamada->update([
                'usuario_id' => $idAsesor,
                'estado' => 'en_curso',
                'fecha_inicio' => $inicio,
                'tiempo_espera_segundos' => max(0, (int) $llamada->fecha_ingreso_cola->diffInSeconds($inicio)),
            ]);

            return $llamada;
        });

        return response()->json(['success' => true, 'llamada' => $llamada->load('cliente')]);
    }

    public function vincularCliente(Request $solicitud, string $id)
    {
        $datos = $solicitud->validate(['cliente_id' => ['required', 'integer', 'exists:cliente,id_cliente']], [
            'cliente_id.required' => 'Selecciona un cliente.',
            'cliente_id.integer' => 'La identificación interna del cliente debe ser un número.',
            'cliente_id.exists' => 'No se encontró el cliente seleccionado.',
        ]);
        $llamada = $this->modificarEnCurso($solicitud, $id, function (Llamada $llamada) use ($datos) {
            abort_if($llamada->cliente_id && (int) $datos['cliente_id'] !== $llamada->cliente_id, 409,
                'La llamada ya tiene un cliente vinculado.');
            $llamada->update($datos);
        });

        return response()->json(['success' => true, 'llamada' => $llamada->load('cliente')]);
    }

    public function vincularCaso(Request $solicitud, string $id)
    {
        $datos = $solicitud->validate(['caso_id' => ['required', 'integer', 'exists:caso,id_caso']], [
            'caso_id.required' => 'Selecciona un caso.',
            'caso_id.integer' => 'La identificación interna del caso debe ser un número.',
            'caso_id.exists' => 'No se encontró el caso seleccionado.',
        ]);
        $llamada = $this->modificarEnCurso($solicitud, $id, function (Llamada $llamada) use ($datos) {
            $esDelCliente = $llamada->cliente_id
                && Caso::whereKey($datos['caso_id'])->where('id_cliente', $llamada->cliente_id)->exists();
            abort_unless($esDelCliente, 422, 'El caso debe pertenecer al cliente de la llamada.');
            $llamada->update($datos);
        });

        return response()->json(['success' => true, 'llamada' => $llamada->load('caso')]);
    }

    public function guardarNotas(Request $solicitud, string $id)
    {
        $datos = $solicitud->validate(['observaciones' => ['present', 'nullable', 'string', 'max:10000']], [
            'observaciones.present' => 'Envía las observaciones.',
            'observaciones.string' => 'Las observaciones deben ser texto.',
            'observaciones.max' => 'Las observaciones no pueden superar 10000 caracteres.',
        ]);
        $llamada = $this->modificarEnCurso($solicitud, $id, fn (Llamada $llamada) => $llamada->update($datos));

        return response()->json(['success' => true, 'message' => 'Notas guardadas.', 'llamada' => $llamada]);
    }

    public function finalizar(Request $solicitud, string $id)
    {
        $datos = $solicitud->validate([
            'resultado' => ['required', Rule::in(array_keys(Llamada::RESULTADOS))],
            'observaciones' => ['nullable', 'string', 'max:10000'],
        ], [
            'resultado.required' => 'Selecciona el resultado de la llamada.',
            'resultado.in' => 'Selecciona un resultado válido.',
            'observaciones.string' => 'Las observaciones deben ser texto.',
            'observaciones.max' => 'Las observaciones no pueden superar 10000 caracteres.',
        ]);
        $llamada = $this->modificarEnCurso($solicitud, $id, function (Llamada $llamada) use ($datos) {
            $fin = now();
            $llamada->update($datos + [
                'estado' => 'finalizada',
                'fecha_fin' => $fin,
                'duracion_segundos' => max(0, (int) $llamada->fecha_inicio->diffInSeconds($fin)),
            ]);
        });

        return response()->json(['success' => true, 'message' => 'Llamada finalizada.', 'llamada' => $llamada]);
    }

    private function historial(Request $solicitud)
    {
        $consulta = Llamada::with([
            'cliente:id_cliente,nombre,identificacion,telefono_contacto',
            'asesor:id,name',
            'caso:id_caso,asunto',
        ])->whereNotNull('usuario_id');

        if ($solicitud->user()->rol->nombre_rol === 'Asesor' || $solicitud->boolean('propias')) {
            $consulta->where('usuario_id', $solicitud->user()->id);
        }

        return $consulta;
    }

    private function modificarEnCurso(Request $solicitud, string $id, Closure $operacion): Llamada
    {
        return DB::transaction(function () use ($solicitud, $id, $operacion) {
            $llamada = Llamada::lockForUpdate()->find($id);
            abort_unless($llamada, 404, 'No se encontró la llamada.');
            abort_unless($llamada->usuario_id === $solicitud->user()->id, 403, 'La llamada está asignada a otra cuenta.');
            abort_if($llamada->estado !== 'en_curso', 409, 'La llamada ya no está en curso.');

            $operacion($llamada);

            return $llamada;
        });
    }
}
