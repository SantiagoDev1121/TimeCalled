<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('llamadas', function (Blueprint $tabla) {
            $tabla->string('referencia_demo', 40)->nullable()->unique();
        });
    }

    public function down(): void
    {
        Schema::table('llamadas', function (Blueprint $tabla) {
            $tabla->dropUnique(['referencia_demo']);
            $tabla->dropColumn('referencia_demo');
        });
    }
};
