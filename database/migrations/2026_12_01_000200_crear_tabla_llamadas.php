<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('llamadas', function (Blueprint $tabla) {
            $tabla->id();
            $tabla->string('telefono', 30)->index();
            $tabla->foreignId('cliente_id')->nullable()->constrained('cliente', 'id_cliente')->restrictOnDelete();
            $tabla->foreignId('usuario_id')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->foreignId('caso_id')->nullable()->constrained('caso', 'id_caso')->restrictOnDelete();
            $tabla->string('estado', 20)->default('en_cola');
            $tabla->timestamp('fecha_ingreso_cola');
            $tabla->timestamp('fecha_inicio')->nullable();
            $tabla->timestamp('fecha_fin')->nullable();
            $tabla->unsignedInteger('tiempo_espera_segundos')->nullable();
            $tabla->unsignedInteger('duracion_segundos')->nullable();
            $tabla->string('resultado', 30)->nullable();
            $tabla->text('observaciones')->nullable();
            $tabla->index(['estado', 'fecha_ingreso_cola']);
            $tabla->index(['usuario_id', 'estado']);
        });

        Schema::table('caso', function (Blueprint $tabla) {
            $tabla->foreignId('llamada_id')->nullable()->constrained('llamadas')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('caso', fn (Blueprint $tabla) => $tabla->dropConstrainedForeignId('llamada_id'));
        Schema::dropIfExists('llamadas');
    }
};
