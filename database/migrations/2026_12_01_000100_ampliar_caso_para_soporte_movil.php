<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('caso', function (Blueprint $tabla) {
            // Los casos anteriores pueden quedar pendientes de asignación y de línea.
            $tabla->foreignId('usuario_id')->nullable()->constrained('users')->restrictOnDelete();
            $tabla->string('campana', 100)->default('Soporte móvil');
            $tabla->string('categoria', 30)->default('otro');
            $tabla->string('prioridad', 10)->default('media');
            $tabla->string('canal_origen', 20)->default('otro');
            $tabla->string('numero_linea', 30)->nullable();
            $tabla->string('plan_contratado', 100)->nullable();
            $tabla->string('equipo_marca', 80)->nullable();
            $tabla->string('equipo_modelo', 80)->nullable();
            $tabla->text('solucion')->nullable();
            $tabla->timestamp('fecha_cierre')->nullable();
            $tabla->index(['estado', 'prioridad', 'categoria']);
        });

        DB::table('caso')->where('estado', 'Abierto')->update(['estado' => 'abierto']);
        Schema::table('caso', fn (Blueprint $tabla) => $tabla->string('estado', 30)->default('abierto')->change());
    }

    public function down(): void
    {
        Schema::table('caso', function (Blueprint $tabla) {
            $tabla->dropIndex(['estado', 'prioridad', 'categoria']);
            $tabla->dropConstrainedForeignId('usuario_id');
            $tabla->dropColumn([
                'campana', 'categoria', 'prioridad', 'canal_origen', 'numero_linea',
                'plan_contratado', 'equipo_marca', 'equipo_modelo', 'solucion', 'fecha_cierre',
            ]);
        });
        DB::table('caso')->where('estado', 'abierto')->update(['estado' => 'Abierto']);
        Schema::table('caso', fn (Blueprint $tabla) => $tabla->string('estado', 30)->default('Abierto')->change());
    }
};
