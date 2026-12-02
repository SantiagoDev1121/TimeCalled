<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ControladorGestiones extends Controller
{
    public function registrar(Request $solicitud)
    {
        try {
            $id_gestion = DB::table('gestion')->insertGetId([
                'fecha_inicio' => $solicitud->input('fecha_inicio') ? date('Y-m-d H:i:s', strtotime($solicitud->input('fecha_inicio'))) : now(),
                'fecha_fin' => $solicitud->input('fecha_fin') ? date('Y-m-d H:i:s', strtotime($solicitud->input('fecha_fin'))) : now(),
                'tiempo_espera' => $solicitud->input('tiempo_espera', 0),
                'motivo_consulta' => $solicitud->input('motivo_consulta', 'Consulta General'),
                'resultado_gestion' => $solicitud->input('resultado_gestion', 'Resuelto'),
                'es_primer_contacto' => 1,
                'usuario_id' => $solicitud->user()->id,
                'id_cliente' => $solicitud->input('id_cliente', 1)
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Gestión guardada exitosamente en la base de datos MySQL',
                'id_gestion' => $id_gestion
            ]);
        } catch (\Throwable $error) {
            report($error);

            return response()->json(['success' => false, 'message' => 'No se pudo guardar la gestión.'], 500);
        }
    }
}
