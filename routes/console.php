<?php

use App\Models\Llamada;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;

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

Artisan::command('usuarios:crear-admin {correo} {--nombre=Administrador de prueba}', function () {
    if (!app()->environment('local', 'testing')) {
        $this->error('Este comando solo crea administradores en un entorno local o de pruebas.');
        return 1;
    }

    $correo = strtolower(trim($this->argument('correo')));
    $nombre = trim($this->option('nombre') ?? '');
    if (!filter_var($correo, FILTER_VALIDATE_EMAIL) || $nombre === '' || mb_strlen($nombre) > 255) {
        $this->error('Escribe un correo válido y un nombre de hasta 255 caracteres.');
        return 1;
    }

    if (User::where('email', $correo)->exists()) {
        $this->info('El correo ya está registrado. Se conservó la cuenta existente.');
        return 0;
    }

    $rol = Rol::where('nombre_rol', 'Admin')->first();
    if (!$rol) {
        $this->error('Falta el rol Admin. Ejecuta primero el sembrador principal.');
        return 1;
    }

    // La variable de proceso permite automatizar la creación local sin pasar la clave como argumento.
    $clave = getenv('TIMECALLED_CLAVE_ADMIN_TEMPORAL');
    if ($clave === false) {
        $clave = $this->secret('Contraseña para la nueva cuenta', false);
    }
    if (!is_string($clave) || $clave !== trim($clave) || mb_strlen($clave) < 12 || strlen($clave) > 72) {
        $this->error('Usa al menos 12 caracteres y hasta 72 bytes, sin espacios al principio o al final.');
        return 1;
    }

    $usuario = User::firstOrCreate(['email' => $correo], [
        'name' => $nombre,
        'password' => Hash::make($clave),
        'id_rol' => $rol->id_rol,
        'estado' => 'Activo',
    ]);

    $this->info($usuario->wasRecentlyCreated
        ? "Administrador creado con el correo {$correo}."
        : 'El correo ya está registrado. Se conservó la cuenta existente.');
    return 0;
})->purpose('Crear una cuenta Admin para la demostración local');
