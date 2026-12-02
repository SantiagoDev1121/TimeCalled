<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        RateLimiter::for('inicio-sesion', fn (Request $solicitud) => Limit::perMinute(5)
            ->by($solicitud->ip())
            ->after(fn ($respuesta) => $respuesta->getStatusCode() === 401)
            ->response(fn (Request $solicitud, array $cabeceras) => response()->json([
                'success' => false,
                'message' => 'Demasiados intentos de inicio de sesión. Espera un minuto e inténtalo de nuevo.',
            ], 429, $cabeceras)));
    }
}
