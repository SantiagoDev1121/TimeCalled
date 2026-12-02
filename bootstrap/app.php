<?php

use App\Http\Middleware\PermitirRoles;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias(['rol' => PermitirRoles::class]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (HttpExceptionInterface $error, Request $solicitud) {
            if ($solicitud->is('api/*') && $error->getStatusCode() === 419) {
                return response()->json([
                    'success' => false,
                    'message' => 'La página ha caducado. Recárgala e inténtalo nuevamente.',
                ], 419);
            }
        });
    })->create();
