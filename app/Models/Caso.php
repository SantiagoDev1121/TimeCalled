<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Caso extends Model
{
    public const CREATED_AT = 'fecha_creacion';
    public const UPDATED_AT = 'fecha_actualizacion';

    protected $table = 'caso';
    protected $primaryKey = 'id_caso';

    protected $fillable = [
        'id_cliente', 'usuario_id', 'campana', 'categoria', 'prioridad', 'estado', 'canal_origen',
        'numero_linea', 'plan_contratado', 'equipo_marca', 'equipo_modelo', 'asunto',
        'descripcion', 'solucion', 'fecha_cierre', 'llamada_id',
    ];

    protected $casts = ['fecha_cierre' => 'datetime'];
    protected $appends = ['numero_caso'];

    public function getNumeroCasoAttribute(): string
    {
        return sprintf('CAS-%06d', $this->id_caso);
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class, 'id_cliente');
    }

    public function responsable(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuario_id');
    }
}
