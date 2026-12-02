<?php

use App\Models\Llamada;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('llamadas:generar {telefono?}', function () {
    if (!app()->environment('local', 'testing')) {
        $this->error('Este comando genera llamadas de demostración en un entorno local o de pruebas.');
        return 1;
    }

    $telefono = $this->argument('telefono') ?? '000'.random_int(1000000, 9999999);
    $numero = Llamada::normalizarTelefono($telefono);
    if (!preg_match('/^[0-9+() .-]+$/', $telefono) || strlen($numero) < 4 || strlen($numero) > 30) {
        $this->error('Escribe un teléfono válido de 4 a 30 dígitos.');
        return 1;
    }

    $llamada = Llamada::encolar($telefono);
    $this->info("Llamada #{$llamada->id} en cola.");
    return 0;
})->purpose('Agregar una llamada a la cola de demostración');
