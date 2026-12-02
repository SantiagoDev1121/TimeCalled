<?php

namespace Database\Seeders;

use App\Models\Cliente;
use Illuminate\Database\Seeder;
use RuntimeException;

class SembradorCasosDemostracion extends Seeder
{
    public function run(): void
    {
        if (!app()->environment('local', 'testing')) {
            throw new RuntimeException('Los casos de demostración solo se pueden crear en un entorno local o de pruebas.');
        }

        $cliente = Cliente::where('identificacion', 'DEMO-001')->first();

        if (!$cliente) {
            $this->command->warn('El caso de muestra requiere un cliente de demostración con identificación DEMO-001.');
            return;
        }

        $cliente->casos()->firstOrCreate(
            ['asunto' => 'Seguimiento a falla de internet'],
            ['descripcion' => 'El cliente informó cortes intermitentes y solicitó seguimiento.', 'estado' => 'abierto'],
        );
    }
}
