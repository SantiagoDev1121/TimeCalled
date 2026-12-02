<?php

namespace Database\Seeders;

use App\Models\Cliente;
use App\Models\Llamada;
use Illuminate\Database\Seeder;
use RuntimeException;

class SembradorLlamadasDemostracion extends Seeder
{
    public function run(): void
    {
        if (!app()->environment('local', 'testing')) {
            throw new RuntimeException('La cola de demostración se prepara en un entorno local o de pruebas.');
        }

        $cliente = Cliente::where('identificacion', 'DEMO-001')->first();
        foreach (array_filter([$cliente?->telefono_contacto, '000-100-0001']) as $telefono) {
            $enCola = Llamada::where('telefono', Llamada::normalizarTelefono($telefono))
                ->where('estado', 'en_cola')->exists();
            if (!$enCola) {
                Llamada::encolar($telefono);
            }
        }
    }
}
