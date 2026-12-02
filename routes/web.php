<?php

use App\Http\Controllers\ControladorAcceso;
use App\Http\Controllers\ControladorCasos;
use App\Http\Controllers\ControladorClientes;
use App\Http\Controllers\ControladorGestiones;
use App\Http\Controllers\ControladorLlamadas;
use App\Http\Controllers\ControladorNotas;
use App\Http\Controllers\ControladorPanel;
use App\Http\Controllers\ControladorRoles;
use App\Http\Controllers\ControladorUsuarios;
use Illuminate\Support\Facades\Route;

Route::view('/', 'welcome');
Route::view('/casos', 'welcome');
Route::view('/casos/{id}', 'welcome')->whereNumber('id');
Route::view('/clientes/{id}', 'welcome')->whereNumber('id');

Route::prefix('api')->group(function () {
    Route::post('/login', [ControladorAcceso::class, 'iniciarSesion'])->middleware('throttle:inicio-sesion');
    Route::get('/sesion', [ControladorAcceso::class, 'consultarSesion'])->middleware('rol');
    Route::post('/sesion/cerrar', [ControladorAcceso::class, 'cerrarSesion']);

    Route::middleware('rol:Admin')->group(function () {
        Route::get('/roles', [ControladorRoles::class, 'listar']);
        Route::post('/roles', [ControladorRoles::class, 'crear']);
        Route::put('/roles/{id}', [ControladorRoles::class, 'actualizar'])->whereNumber('id');
        Route::delete('/roles/{id}', [ControladorRoles::class, 'eliminar'])->whereNumber('id');

        Route::get('/usuarios', [ControladorUsuarios::class, 'listar']);
        Route::post('/usuarios', [ControladorUsuarios::class, 'crear']);
        Route::put('/usuarios/{id}', [ControladorUsuarios::class, 'actualizar'])->whereNumber('id');
        Route::delete('/usuarios/{id}', [ControladorUsuarios::class, 'eliminar'])->whereNumber('id');
        Route::delete('/casos/{caso}', [ControladorCasos::class, 'eliminar'])->whereNumber('caso');
    });

    Route::get('/dashboard', [ControladorPanel::class, 'mostrar'])->middleware('rol:Admin,Supervisor');
    Route::post('/gestion', [ControladorGestiones::class, 'registrar'])->middleware('rol:Admin,Asesor');

    Route::middleware('rol:Admin,Asesor')->prefix('llamadas')->group(function () {
        Route::get('/cola', [ControladorLlamadas::class, 'cola']);
        Route::post('/{id}/atender', [ControladorLlamadas::class, 'atender'])->whereNumber('id');
        Route::put('/{id}/cliente', [ControladorLlamadas::class, 'vincularCliente'])->whereNumber('id');
        Route::put('/{id}/caso', [ControladorLlamadas::class, 'vincularCaso'])->whereNumber('id');
        Route::put('/{id}/notas', [ControladorLlamadas::class, 'guardarNotas'])->whereNumber('id');
        Route::post('/{id}/finalizar', [ControladorLlamadas::class, 'finalizar'])->whereNumber('id');
    });

    Route::middleware('rol:Admin,Supervisor,Asesor')->group(function () {
        Route::get('/llamadas', [ControladorLlamadas::class, 'listar']);
        Route::get('/llamadas/{id}', [ControladorLlamadas::class, 'mostrar'])->whereNumber('id');
        Route::get('/notas', [ControladorNotas::class, 'listar']);
        Route::post('/notas', [ControladorNotas::class, 'crear']);
        Route::get('/notas/{id}', [ControladorNotas::class, 'mostrar'])->whereNumber('id');
        Route::put('/notas/{id}', [ControladorNotas::class, 'actualizar'])->whereNumber('id');
        Route::delete('/notas/{id}', [ControladorNotas::class, 'eliminar'])->whereNumber('id');
        Route::get('/clientes', [ControladorClientes::class, 'listar']);
        Route::get('/clientes/exportar', [ControladorClientes::class, 'exportar']);
        Route::get('/clientes/{id}', [ControladorClientes::class, 'mostrar'])->whereNumber('id');
        Route::post('/clientes', [ControladorClientes::class, 'crear']);
        Route::put('/clientes/{id}', [ControladorClientes::class, 'actualizar'])->whereNumber('id')
            ->middleware('rol:'.implode(',', config('permisos.clientes.editar')));
        Route::delete('/clientes/{id}', [ControladorClientes::class, 'eliminar'])->whereNumber('id')
            ->middleware('rol:'.implode(',', config('permisos.clientes.eliminar')));
        Route::get('/casos', [ControladorCasos::class, 'listar']);
        Route::get('/casos/exportar', [ControladorCasos::class, 'exportar']);
        Route::get('/casos/opciones', [ControladorCasos::class, 'opciones']);
        Route::post('/casos', [ControladorCasos::class, 'crear']);
        Route::get('/casos/{id}', [ControladorCasos::class, 'mostrar'])->whereNumber('id');
        Route::put('/casos/{caso}', [ControladorCasos::class, 'actualizar'])->whereNumber('caso');
    });
});
