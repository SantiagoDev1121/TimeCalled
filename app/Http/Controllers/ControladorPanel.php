<?php

namespace App\Http\Controllers;

use App\Models\Llamada;
use Illuminate\Support\Facades\DB;

class ControladorPanel extends Controller
{
    public function mostrar()
    {
        try {
            $total_llamadas = DB::table('gestion')->count();

            $tmo_promedio = DB::table('gestion')
                ->whereNotNull('fecha_fin')
                ->selectRaw('COALESCE(AVG(TIMESTAMPDIFF(SECOND, fecha_inicio, fecha_fin)), 0) as tmo')
                ->value('tmo') ?? 0;

            $recientes = DB::table('gestion')
                ->leftJoin('users', 'gestion.usuario_id', '=', 'users.id')
                ->leftJoin('usuario', 'gestion.id_usuario', '=', 'usuario.id_usuario')
                ->leftJoin('cliente', 'gestion.id_cliente', '=', 'cliente.id_cliente')
                ->select(
                    'gestion.id_gestion',
                    'gestion.fecha_inicio',
                    'gestion.fecha_fin',
                    'gestion.tiempo_espera',
                    'gestion.motivo_consulta',
                    'gestion.resultado_gestion',
                    'usuario.nombre as nombre_asesor',
                    'users.name as nombre_asesor_actual',
                    'cliente.nombre as nombre_cliente'
                )
                ->orderByDesc('gestion.id_gestion')
                ->limit(10)
                ->get()
                ->each(function ($gestion) {
                    $gestion->nombre_asesor = $gestion->nombre_asesor_actual ?? $gestion->nombre_asesor;
                    unset($gestion->nombre_asesor_actual);
                });

            return response()->json([
                'success' => true,
                'metrics' => [
                    'total_llamadas' => $total_llamadas,
                    'llamadas_en_cola' => Llamada::where('estado', 'en_cola')->count(),
                    'tmo_promedio' => round((float)$tmo_promedio),
                    'atenciones_recientes' => $recientes
                ]
            ]);
        } catch (\Throwable $error) {
            report($error);

            return response()->json(['success' => false, 'message' => 'No se pudieron consultar las métricas.'], 500);
        }
    }
}
