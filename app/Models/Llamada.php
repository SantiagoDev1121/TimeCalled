<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Llamada extends Model
{
    public const RESULTADOS = [
        'resuelto' => 'Resuelto',
        'escalado' => 'Escalado',
        'seguimiento' => 'Seguimiento',
        'sin_solucion' => 'Sin solución',
    ];

    protected $table = 'llamadas';
    public $timestamps = false;

    protected $hidden = ['referencia_demo'];

    protected $fillable = [
        'telefono', 'cliente_id', 'usuario_id', 'caso_id', 'estado', 'fecha_ingreso_cola',
        'fecha_inicio', 'fecha_fin', 'tiempo_espera_segundos', 'duracion_segundos', 'resultado', 'observaciones',
        'referencia_demo',
    ];

    protected $casts = [
        'fecha_ingreso_cola' => 'datetime',
        'fecha_inicio' => 'datetime',
        'fecha_fin' => 'datetime',
    ];

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class, 'cliente_id');
    }

    public function asesor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuario_id');
    }

    public function caso(): BelongsTo
    {
        return $this->belongsTo(Caso::class, 'caso_id');
    }

    public static function encolar(string $telefono): self
    {
        $numero = self::normalizarTelefono($telefono);
        $clientesConHistorial = self::where('telefono', $numero)
            ->whereNotNull('cliente_id')->distinct()->pluck('cliente_id');
        // Basta encontrar dos coincidencias en el directorio para descartar una asignación única.
        $clientesConEseTelefono = Cliente::select('id_cliente', 'telefono_contacto')
            ->lazyById(500, 'id_cliente')
            ->filter(fn (Cliente $cliente) => self::normalizarTelefono($cliente->telefono_contacto ?? '') === $numero)
            ->take(2)
            ->pluck('id_cliente')
            ->all();
        $clientes = $clientesConHistorial->merge($clientesConEseTelefono)->unique();

        return self::create([
            'telefono' => $numero,
            'cliente_id' => $clientes->count() === 1 ? $clientes->first() : null,
            'estado' => 'en_cola',
            'fecha_ingreso_cola' => now(),
        ]);
    }

    public static function normalizarTelefono(string $telefono): string
    {
        return preg_replace('/[^0-9]/', '', $telefono);
    }
}
