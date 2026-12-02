<?php

namespace Database\Seeders;

use App\Models\Rol;
use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        if (!app()->environment('local', 'testing')) {
            throw new \RuntimeException('Las cuentas de demostración solo se pueden crear en un entorno local o de pruebas.');
        }

        foreach (array_keys(config('permisos.roles')) as $nombreRol) {
            Rol::firstOrCreate(['nombre_rol' => $nombreRol]);
        }

        User::factory(10)->create();

        if (!User::where('email', 'test@example.com')->exists()) {
            $admin = Rol::where('nombre_rol', 'Admin')->firstOrFail();
            User::factory()->create([
                'name' => 'Administrador de prueba',
                'email' => 'test@example.com',
                'id_rol' => $admin->id_rol,
            ]);
        }
    }
}
