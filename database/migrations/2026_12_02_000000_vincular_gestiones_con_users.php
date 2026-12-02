<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('gestion', function (Blueprint $tabla) {
            // El identificador anterior se conserva para las gestiones históricas.
            $tabla->unsignedBigInteger('id_usuario')->nullable()->change();
            $tabla->foreignId('usuario_id')->nullable()->constrained('users')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        if (DB::table('gestion')->whereNotNull('usuario_id')->orWhereNull('id_usuario')->exists()) {
            throw new RuntimeException('No se puede revertir la migración mientras existan gestiones vinculadas a users o sin usuario histórico.');
        }

        Schema::table('gestion', function (Blueprint $tabla) {
            $tabla->dropConstrainedForeignId('usuario_id');
            $tabla->unsignedBigInteger('id_usuario')->nullable(false)->change();
        });
    }
};
