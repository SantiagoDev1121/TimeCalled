<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('caso', function (Blueprint $tabla) {
            $tabla->id('id_caso');
            $tabla->foreignId('id_cliente')->constrained('cliente', 'id_cliente')->restrictOnDelete();
            $tabla->string('asunto', 150);
            $tabla->text('descripcion');
            $tabla->string('estado', 30)->default('Abierto');
            $tabla->timestamp('fecha_creacion');
            $tabla->timestamp('fecha_actualizacion');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('caso');
    }
};
