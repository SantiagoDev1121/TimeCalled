<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notas', function (Blueprint $tabla) {
            $tabla->id();
            $tabla->foreignId('usuario_id')->constrained('users')->restrictOnDelete();
            $tabla->foreignId('caso_id')->nullable()->constrained('caso', 'id_caso')->restrictOnDelete();
            $tabla->string('titulo', 150)->nullable();
            $tabla->text('contenido');
            $tabla->string('nombre_cliente', 255)->nullable();
            $tabla->string('numero_cliente', 50)->nullable();
            $tabla->timestamps();
            $tabla->index(['usuario_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notas');
    }
};
