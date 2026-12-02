<?php

namespace App\Http\Controllers;

use App\Exportaciones\ExportadorListados;
use App\Models\Caso;
use App\Models\Llamada;
use App\Models\Nota;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ControladorCasos extends Controller
{
    public function opciones(Request $solicitud)
    {
        $opciones = config('casos');
        $opciones['responsables'] = $this->puedeAsignar($solicitud)
            ? User::where('estado', 'Activo')->whereHas('rol', fn ($consulta) => $consulta
                ->whereIn('nombre_rol', array_keys(config('permisos.roles'))))
                ->orderBy('name')->get(['id', 'name'])
            : [];

        return response()->json(['success' => true, 'opciones' => $opciones]);
    }

    public function listar(Request $solicitud)
    {
        $casos = $this->consultaListado($solicitud)->get();
        $casosEnCurso = $this->puedeAsignar($solicitud) ? [] : $this->casosEnCurso($solicitud);
        foreach ($casos as $caso) {
            $caso->puede_editar = $this->puedeEditar($solicitud, $caso, $casosEnCurso);
        }

        return response()->json(['success' => true, 'casos' => $casos]);
    }

    public function exportar(Request $solicitud, ExportadorListados $exportador)
    {
        $opciones = config('casos');
        $encabezados = ['Número de caso', 'Cliente', 'Categoría', 'Prioridad', 'Estado', 'Asesor', 'Fecha de apertura', 'Fecha de cierre'];
        $filas = $this->consultaListado($solicitud)->with('responsable:id,name')->lazy()
            ->map(fn (Caso $caso) => [
                $caso->numero_caso,
                $caso->cliente->nombre,
                $opciones['categorias'][$caso->categoria] ?? $caso->categoria,
                $opciones['prioridades'][$caso->prioridad] ?? $caso->prioridad,
                $opciones['estados'][$caso->estado] ?? $caso->estado,
                $caso->responsable?->name,
                $caso->fecha_creacion?->timezone('America/Bogota')->format('d/m/Y H:i'),
                $caso->fecha_cierre?->timezone('America/Bogota')->format('d/m/Y H:i'),
            ]);

        return $exportador->exportarListado($solicitud, 'Casos', $encabezados, $filas);
    }

    private function consultaListado(Request $solicitud): Builder
    {
        $filtros = $solicitud->validate($this->reglasClasificacion(false), $this->mensajes());

        return Caso::with('cliente:id_cliente,nombre')->where(array_filter($filtros))->orderByDesc('id_caso');
    }

    public function mostrar(Request $solicitud, string $id)
    {
        $caso = Caso::with('cliente:id_cliente,nombre', 'responsable:id,name')->find($id);

        if (!$caso) {
            return response()->json(['success' => false, 'message' => 'No se encontró el caso.'], 404);
        }

        return response()->json([
            'success' => true,
            'caso' => $caso,
            'puede_editar' => $this->puedeEditar($solicitud, $caso),
        ]);
    }

    public function crear(Request $solicitud)
    {
        $datos = $this->validarCaso($solicitud);
        $caso = DB::transaction(function () use ($solicitud, $datos) {
            if (empty($datos['llamada_id'])) {
                return Caso::create($datos);
            }

            $llamada = Llamada::lockForUpdate()->find($datos['llamada_id']);
            abort_unless($llamada && $llamada->usuario_id === $solicitud->user()->id, 403, 'No puedes crear casos en esa llamada.');
            abort_if($llamada->estado !== 'en_curso', 409, 'La llamada ya no está en curso.');
            abort_unless($llamada->cliente_id === (int) $datos['id_cliente'], 422, 'El caso debe pertenecer al cliente de la llamada.');
            $datos['canal_origen'] = 'llamada';
            $caso = Caso::create($datos);
            $llamada->update(['caso_id' => $caso->id_caso]);

            return $caso;
        });

        return response()->json(['success' => true, 'message' => 'Caso registrado.', 'caso' => $caso], 201);
    }

    public function actualizar(Request $solicitud, Caso $caso)
    {
        abort_unless($this->puedeEditar($solicitud, $caso), 403, 'No puedes editar este caso.');
        $caso->update($this->validarCaso($solicitud, $caso));

        return response()->json(['success' => true, 'message' => 'Caso actualizado.', 'caso' => $caso]);
    }

    public function eliminar(Caso $caso)
    {
        abort_if(Nota::where('caso_id', $caso->id_caso)->exists(),
            409, 'El caso tiene notas asociadas y no se puede eliminar.');
        abort_if($caso->llamada_id || Llamada::where('caso_id', $caso->id_caso)->exists(),
            409, 'El caso tiene llamadas asociadas y no se puede eliminar.');
        $caso->delete();

        return response()->json(['success' => true, 'message' => 'Caso eliminado.']);
    }

    private function puedeAsignar(Request $solicitud): bool
    {
        return in_array($solicitud->user()->rol->nombre_rol, ['Admin', 'Supervisor'], true);
    }

    private function puedeEditar(Request $solicitud, Caso $caso, ?array $casosEnCurso = null): bool
    {
        $idAsesor = $solicitud->user()->id;

        return $this->puedeAsignar($solicitud) || $caso->usuario_id === $idAsesor
            || in_array($caso->id_caso, $casosEnCurso ?? $this->casosEnCurso($solicitud), true);
    }

    private function casosEnCurso(Request $solicitud): array
    {
        return Llamada::where('usuario_id', $solicitud->user()->id)->where('estado', 'en_curso')
            ->whereNotNull('caso_id')->pluck('caso_id')->map(fn ($id) => (int) $id)->all();
    }

    private function reglasClasificacion(bool $obligatorios): array
    {
        $presencia = $obligatorios ? 'required' : 'nullable';

        return [
            'estado' => [$presencia, Rule::in(array_keys(config('casos.estados')))],
            'prioridad' => [$presencia, Rule::in(array_keys(config('casos.prioridades')))],
            'categoria' => [$presencia, Rule::in(array_keys(config('casos.categorias')))],
        ];
    }

    private function validarCaso(Request $solicitud, ?Caso $caso = null): array
    {
        $solicitud->mergeIfMissing([
            'campana' => $caso?->campana ?? 'Soporte móvil',
            'estado' => $caso?->estado ?? 'abierto',
            'prioridad' => $caso?->prioridad ?? 'media',
            'solucion' => $caso?->solucion,
        ]);
        $reglas = $this->reglasClasificacion(true) + [
            'id_cliente' => $caso ? ['prohibited'] : ['required', 'integer', 'exists:cliente,id_cliente'],
            'llamada_id' => $caso ? ['prohibited'] : ['nullable', 'integer', 'min:1'],
            'campana' => ['required', 'string', 'max:100'],
            'canal_origen' => ['required', Rule::in(array_keys(config('casos.canales')))],
            'numero_linea' => ['required', 'string', 'max:30'],
            'plan_contratado' => ['nullable', 'string', 'max:100'],
            'equipo_marca' => ['nullable', 'string', 'max:80'],
            'equipo_modelo' => ['nullable', 'string', 'max:80'],
            'asunto' => ['required', 'string', 'max:150'],
            'descripcion' => ['required', 'string', 'max:10000'],
            'solucion' => ['required_if:estado,resuelto,cerrado', 'nullable', 'string', 'max:10000'],
        ];

        if ($this->puedeAsignar($solicitud)) {
            $reglas['usuario_id'] = ['nullable', 'integer', Rule::exists('users', 'id')->where('estado', 'Activo')];
        }

        $datos = $solicitud->validate($reglas, $this->mensajes());
        $datos['usuario_id'] = $datos['usuario_id'] ?? $caso?->usuario_id ?? $solicitud->user()->id;
        $datos['fecha_cierre'] = $datos['estado'] === 'cerrado' ? ($caso?->fecha_cierre ?? now()) : null;

        return $datos;
    }

    private function mensajes(): array
    {
        return [
            'required' => 'Completa el campo :attribute.',
            'in' => 'Selecciona un valor válido para :attribute.',
            'string' => 'El campo :attribute debe ser texto.',
            'integer' => 'El campo :attribute debe ser un número.',
            'exists' => 'El valor seleccionado para :attribute no existe o no está disponible.',
            'max.string' => 'El campo :attribute no puede superar :max caracteres.',
            'min.numeric' => 'El campo :attribute debe ser mayor o igual a :min.',
            'id_cliente.prohibited' => 'El cliente de un caso existente no se puede cambiar.',
            'llamada_id.prohibited' => 'La llamada de origen no se puede cambiar.',
            'solucion.required_if' => 'Escribe la solución antes de resolver o cerrar el caso.',
        ];
    }
}
