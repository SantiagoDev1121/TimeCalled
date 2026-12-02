<?php

namespace Tests\Feature;

use App\Models\Caso;
use App\Models\Llamada;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class PermisosPorRolTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // El esquema del curso se sustituye por tablas mínimas en SQLite de pruebas.
        Schema::create('rol', function (Blueprint $tabla) {
            $tabla->id('id_rol');
            $tabla->string('nombre_rol')->unique();
        });
        Schema::create('cliente', function (Blueprint $tabla) {
            $tabla->id('id_cliente');
            $tabla->string('identificacion');
            $tabla->string('nombre');
            $tabla->string('telefono_contacto');
        });

        Rol::create(['nombre_rol' => 'Admin']);
        $this->artisan('migrate')->assertExitCode(0);
    }

    public function test_la_api_exige_sesion(): void
    {
        $this->getJson('/api/clientes')->assertUnauthorized();
        $this->getJson('/api/usuarios')->assertUnauthorized();
    }

    public function test_asesor_consulta_clientes_y_recibe_solo_sus_modulos(): void
    {
        $asesor = User::factory()->create();

        $this->postJson('/api/login', ['correo' => $asesor->email, 'contraseña' => 'password'])
            ->assertOk()
            ->assertJsonPath('user.modulos', ['Perfil', 'Clientes', 'Casos', 'Llamada', 'Chat', 'Notas', 'Configuración']);
        $this->assertAuthenticatedAs($asesor);

        $this->getJson('/api/clientes')->assertOk();
        $this->getJson('/api/usuarios')->assertForbidden();
        $this->getJson('/api/dashboard')->assertForbidden();

        $this->postJson('/api/sesion/cerrar')->assertOk();
        $this->assertGuest();
        $this->getJson('/api/clientes')->assertUnauthorized();
    }

    public function test_supervisor_consulta_clientes_y_no_puede_registrar_llamadas(): void
    {
        $rol = Rol::create(['nombre_rol' => 'Supervisor']);
        $supervisor = User::factory()->create(['id_rol' => $rol->id_rol]);

        $this->actingAs($supervisor)->getJson('/api/clientes')->assertOk();
        $this->getJson('/api/sesion')->assertOk()
            ->assertJsonPath('user.modulos', ['Inicio', 'Perfil', 'Análisis', 'Clientes', 'Casos', 'Chat', 'Mis notas', 'Configuración']);
        $this->getJson('/api/roles')->assertForbidden();
        $this->postJson('/api/gestion')->assertForbidden();
    }

    public function test_admin_administra_roles_pero_no_puede_asignar_un_rol_fuera_de_la_matriz(): void
    {
        $admin = User::factory()->create(['id_rol' => 1]);
        $rolFueraDeMatriz = Rol::create(['nombre_rol' => 'Rol antiguo']);

        $this->actingAs($admin)->getJson('/api/roles')
            ->assertOk()
            ->assertJsonPath('roles_permitidos', ['Admin', 'Supervisor', 'Asesor']);
        $this->postJson('/api/roles', ['nombre_rol' => 'Otro rol'])->assertUnprocessable();
        $this->postJson('/api/usuarios', [
            'nombre' => 'Cuenta de prueba',
            'correo' => 'cuenta@example.test',
            'contraseña' => 'password',
            'id_rol' => $rolFueraDeMatriz->id_rol,
        ])->assertUnprocessable();
    }

    public function test_un_rol_fuera_de_la_matriz_no_habilita_la_sesion(): void
    {
        $rol = Rol::create(['nombre_rol' => 'Rol antiguo']);
        $usuario = User::factory()->create(['id_rol' => $rol->id_rol]);

        $this->postJson('/api/login', ['correo' => $usuario->email, 'contraseña' => 'password'])
            ->assertForbidden();
        $this->assertGuest();
    }

    public function test_asesor_consulta_el_historial_y_el_detalle_del_caso(): void
    {
        $idCliente = DB::table('cliente')->insertGetId([
            'identificacion' => 'DEMO-01',
            'nombre' => 'Cliente de prueba',
            'telefono_contacto' => '5550100',
        ]);
        $otroCliente = DB::table('cliente')->insertGetId([
            'identificacion' => 'DEMO-02',
            'nombre' => 'Otro cliente',
            'telefono_contacto' => '5550101',
        ]);
        $caso = Caso::create([
            'id_cliente' => $idCliente,
            'asunto' => 'Consulta de facturación',
            'descripcion' => 'Solicitó una copia de su factura.',
            'estado' => 'Abierto',
        ]);

        $this->getJson("/api/casos/{$caso->id_caso}")->assertUnauthorized();
        $this->actingAs(User::factory()->create())
            ->getJson("/api/clientes/$idCliente")->assertOk()
            ->assertJsonCount(1, 'cliente.casos')
            ->assertJsonPath('cliente.casos.0.id_caso', $caso->id_caso);
        $this->getJson("/api/clientes/$otroCliente")->assertOk()->assertJsonCount(0, 'cliente.casos');
        $this->getJson("/api/casos/{$caso->id_caso}")->assertOk()
            ->assertJsonPath('caso.descripcion', 'Solicitó una copia de su factura.')
            ->assertJsonPath('caso.cliente.nombre', 'Cliente de prueba');
        $this->getJson('/api/casos/999')->assertNotFound();
        $this->getJson('/api/clientes/999')->assertNotFound();
    }

    public function test_cola_conserva_cliente_caso_notas_y_permisos_al_finalizar(): void
    {
        $asesor = User::factory()->create();
        $otroAsesor = User::factory()->create();
        $numero = '0001000001';
        $llamada = Llamada::encolar($numero);
        $segunda = Llamada::encolar('0001000002');
        $this->assertNull($llamada->cliente_id);

        $this->actingAs($asesor)->getJson('/api/llamadas/cola')->assertOk()->assertJsonCount(2, 'llamadas');
        $this->postJson("/api/llamadas/{$llamada->id}/atender")->assertOk()
            ->assertJsonPath('llamada.estado', 'en_curso');
        $this->postJson("/api/llamadas/{$segunda->id}/atender")->assertConflict();
        $this->actingAs($otroAsesor)->postJson("/api/llamadas/{$llamada->id}/atender")->assertConflict();
        $this->getJson("/api/llamadas/{$llamada->id}")->assertNotFound();
        $this->putJson("/api/llamadas/{$llamada->id}/notas", ['observaciones' => 'Nota ajena'])->assertForbidden();

        $this->actingAs($asesor);
        $idCliente = $this->postJson('/api/clientes', [
            'nombre' => 'Cliente ficticio', 'identificacion' => 'PRUEBA-1', 'telefono_contacto' => '5550100',
        ])->assertOk()->json('id_cliente');
        $this->putJson("/api/llamadas/{$llamada->id}/cliente", ['cliente_id' => $idCliente])->assertOk();

        $caso = $this->postJson('/api/casos', [
            'id_cliente' => $idCliente, 'llamada_id' => $llamada->id, 'numero_linea' => $numero,
            'asunto' => 'Problema de señal', 'descripcion' => 'La señal es intermitente.',
            'categoria' => 'falla_senal', 'canal_origen' => 'chat',
        ])->assertCreated()->assertJsonPath('caso.canal_origen', 'llamada')->json('caso');
        $this->assertSame($caso['id_caso'], $llamada->fresh()->caso_id);
        $this->assertSame($llamada->id, $caso['llamada_id']);

        $this->putJson("/api/llamadas/{$llamada->id}/notas", ['observaciones' => 'Notas de atención'])->assertOk();
        $this->postJson("/api/llamadas/{$llamada->id}/finalizar", ['resultado' => 'seguimiento'])->assertOk()
            ->assertJsonPath('llamada.estado', 'finalizada')
            ->assertJsonPath('llamada.observaciones', 'Notas de atención');
        $this->postJson("/api/llamadas/{$llamada->id}/finalizar", ['resultado' => 'seguimiento'])->assertConflict();
        $this->assertNotNull($llamada->fresh()->duracion_segundos);
        $regreso = Llamada::encolar($numero);
        $this->assertSame($idCliente, $regreso->cliente_id);

        $datosCaso = [
            'asunto' => 'Problema de señal', 'descripcion' => 'El cliente volvió a contactar.',
            'numero_linea' => $numero, 'canal_origen' => 'llamada', 'categoria' => 'falla_senal',
        ];
        $this->actingAs($otroAsesor)->postJson("/api/llamadas/{$regreso->id}/atender")->assertOk();
        $this->putJson("/api/casos/{$caso['id_caso']}", $datosCaso)->assertForbidden();
        $this->putJson("/api/llamadas/{$regreso->id}/caso", ['caso_id' => $caso['id_caso']])->assertOk();
        $this->putJson("/api/casos/{$caso['id_caso']}", $datosCaso)->assertOk()
            ->assertJsonPath('caso.llamada_id', $llamada->id)
            ->assertJsonPath('caso.usuario_id', $asesor->id);

        $rolSupervisor = Rol::create(['nombre_rol' => 'Supervisor']);
        $supervisor = User::factory()->create(['id_rol' => $rolSupervisor->id_rol]);
        $this->actingAs($supervisor)->getJson('/api/llamadas')->assertOk()->assertJsonCount(2, 'llamadas');
        $this->getJson('/api/llamadas/cola')->assertForbidden();
        $this->postJson("/api/llamadas/{$segunda->id}/atender")->assertForbidden();

        $admin = User::factory()->create(['id_rol' => 1]);
        $this->actingAs($admin)->deleteJson("/api/casos/{$caso['id_caso']}")->assertConflict();
    }
}
