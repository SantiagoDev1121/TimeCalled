<?php

namespace Database\Seeders;

use App\Models\Cliente;
use App\Models\Llamada;
use Illuminate\Database\Seeder;
use RuntimeException;

class SembradorVeinteLlamadasDemostracion extends Seeder
{
    public function run(): void
    {
        if (!app()->environment('local', 'testing')) {
            throw new RuntimeException('Este lote de llamadas solo se crea en un entorno local o de pruebas.');
        }

        $clientes = Cliente::orderBy('id_cliente')->get(['id_cliente', 'telefono_contacto'])
            ->filter(fn (Cliente $cliente) => Llamada::normalizarTelefono($cliente->telefono_contacto ?? '') !== '')
            ->values();

        if ($clientes->isEmpty()) {
            throw new RuntimeException('Registra al menos un cliente con teléfono antes de sembrar las llamadas.');
        }

        $ahora = now();
        for ($posicion = 1; $posicion <= 20; $posicion++) {
            $cliente = $posicion % 2 === 1
                ? $clientes[intdiv($posicion - 1, 2) % $clientes->count()]
                : null;
            $telefono = $cliente
                ? Llamada::normalizarTelefono($cliente->telefono_contacto)
                : sprintf('00076020%03d', $posicion);

            // La referencia identifica la misma llamada incluso después de atenderla.
            Llamada::firstOrCreate(
                ['referencia_demo' => sprintf('soporte-movil-20-%02d', $posicion)],
                [
                    'telefono' => $telefono,
                    'cliente_id' => $cliente?->id_cliente,
                    'estado' => 'en_cola',
                    'fecha_ingreso_cola' => $ahora->copy()->subSeconds(17 * $posicion),
                ]
            );
        }
    }
}
