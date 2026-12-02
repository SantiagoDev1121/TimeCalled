<?php

namespace Tests\Feature;

use App\Http\Controllers\ControladorRoles;
use App\Http\Controllers\ControladorUsuarios;
use App\Models\Caso;
use App\Models\Llamada;
use App\Models\Rol;
use App\Models\User;
use Database\Seeders\SembradorVeinteLlamadasDemostracion;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\Reader\Xlsx;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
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
        Schema::create('usuario', function (Blueprint $tabla) {
            $tabla->id('id_usuario');
            $tabla->string('nombre');
            $tabla->foreignId('id_rol')->constrained('rol', 'id_rol');
        });
        Schema::create('gestion', function (Blueprint $tabla) {
            $tabla->id('id_gestion');
            $tabla->dateTime('fecha_inicio');
            $tabla->dateTime('fecha_fin')->nullable();
            $tabla->integer('tiempo_espera');
            $tabla->string('motivo_consulta');
            $tabla->string('resultado_gestion', 100);
            $tabla->tinyInteger('es_primer_contacto');
            $tabla->foreignId('id_usuario')->constrained('usuario', 'id_usuario');
            $tabla->foreignId('id_cliente')->constrained('cliente', 'id_cliente');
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
        $clave = Str::random(24);
        $asesor = User::factory()->create(['password' => Hash::make($clave)]);

        $this->postJson('/api/login', ['correo' => $asesor->email, 'contraseña' => $clave])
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

    public function test_limite_de_acceso_cuenta_cinco_intentos_fallidos_y_se_restablece(): void
    {
        $clave = Str::random(24);
        $usuario = User::factory()->create(['password' => Hash::make($clave)]);
        $credenciales = ['correo' => $usuario->email, 'contraseña' => Str::random(24)];

        for ($intento = 0; $intento < 5; $intento++) {
            $this->postJson('/api/login', $credenciales)->assertUnauthorized();
        }

        $credenciales['contraseña'] = $clave;
        $this->postJson('/api/login', $credenciales)
            ->assertTooManyRequests()
            ->assertHeader('Retry-After')
            ->assertJsonPath('success', false);

        $this->travel(61)->seconds();
        $this->postJson('/api/login', $credenciales)->assertOk();
        $this->travelBack();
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

    public function test_la_gestion_nueva_usa_la_cuenta_de_laravel_y_protege_su_referencia(): void
    {
        $admin = User::factory()->create(['id_rol' => 1]);
        $asesor = User::factory()->create();
        $cliente = DB::table('cliente')->insertGetId([
            'identificacion' => 'GEST-PRUEBA',
            'nombre' => 'Cliente de prueba',
            'telefono_contacto' => '5550100',
        ]);

        $idGestion = $this->actingAs($asesor)->postJson('/api/gestion', [
            'id_cliente' => $cliente,
            'id_usuario' => $admin->id,
            'usuario_id' => $admin->id,
        ])->assertOk()->json('id_gestion');

        $this->assertDatabaseHas('gestion', [
            'id_gestion' => $idGestion,
            'id_usuario' => null,
            'usuario_id' => $asesor->id,
            'id_cliente' => $cliente,
        ]);
        $this->actingAs($admin)->deleteJson("/api/usuarios/{$asesor->id}")->assertConflict();
        $this->assertDatabaseHas('users', ['id' => $asesor->id]);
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
            'contraseña' => Str::random(24),
            'id_rol' => $rolFueraDeMatriz->id_rol,
        ])->assertUnprocessable();
    }

    public function test_valida_datos_y_distingue_registros_ausentes_de_ediciones_sin_cambios(): void
    {
        $admin = User::factory()->create(['id_rol' => 1]);
        $this->actingAs($admin);
        $cliente = ['identificacion' => 'PRUEBA-C', 'nombre' => 'Cliente de prueba', 'telefono_contacto' => '5550100'];
        $idCliente = DB::table('cliente')->insertGetId($cliente);
        $usuario = ['nombre' => $admin->name, 'correo' => $admin->email, 'estado' => 'Activo', 'id_rol' => 1];
        $rol = ['nombre_rol' => 'Admin'];

        $this->postJson('/api/clientes', ['nombre' => [], 'identificacion' => 'A', 'telefono_contacto' => str_repeat('1', 51)])
            ->assertUnprocessable()->assertJsonValidationErrors(['nombre', 'telefono_contacto']);
        $this->postJson('/api/usuarios', [
            'nombre' => 'Nombre de prueba',
            'correo' => 'correo-no-valido',
            'contraseña' => str_repeat('á', 37),
            'estado' => 'Pendiente',
            'id_rol' => 1,
        ])->assertUnprocessable()->assertJsonValidationErrors(['correo', 'contraseña', 'estado']);

        foreach (['clientes' => $cliente, 'usuarios' => $usuario, 'roles' => $rol] as $recurso => $datos) {
            $this->putJson("/api/$recurso/999", $datos)->assertNotFound();
            $this->deleteJson("/api/$recurso/999")->assertNotFound();
            $this->putJson("/api/$recurso/1texto", $datos)->assertNotFound();
            $this->deleteJson("/api/$recurso/1texto")->assertNotFound();
        }

        $this->putJson("/api/clientes/$idCliente", $cliente)->assertOk();
        $this->putJson("/api/usuarios/{$admin->id}", $usuario)->assertOk();
        $this->putJson('/api/roles/1', $rol)->assertOk();
        $this->assertSame($admin->password, $admin->fresh()->password);
    }

    public function test_reporta_errores_internos_sin_incluirlos_en_respuestas(): void
    {
        Exceptions::fake();
        $error = new \RuntimeException('Detalle interno de prueba');
        DB::shouldReceive('table')->with('users')->once()->andThrow($error);
        DB::shouldReceive('table')->with('rol')->once()->andThrow($error);

        $usuarios = (new ControladorUsuarios)->listar();
        $roles = (new ControladorRoles)->listar();
        $this->assertSame(500, $usuarios->getStatusCode());
        $this->assertSame(500, $roles->getStatusCode());
        $this->assertSame('No se pudieron listar los usuarios.', $usuarios->getData()->message);
        $this->assertSame('No se pudieron obtener los roles.', $roles->getData()->message);
        Exceptions::assertReportedCount(2);
    }

    public function test_el_ultimo_admin_activo_no_se_puede_desactivar_degradar_ni_eliminar(): void
    {
        $admin = User::factory()->create(['id_rol' => 1]);
        $idAsesor = Rol::where('nombre_rol', 'Asesor')->value('id_rol');
        $datos = ['nombre' => $admin->name, 'correo' => $admin->email, 'estado' => 'Activo', 'id_rol' => 1];
        $this->actingAs($admin);

        $this->putJson("/api/usuarios/{$admin->id}", array_replace($datos, ['estado' => 'Inactivo']))->assertConflict();
        $this->putJson("/api/usuarios/{$admin->id}", array_replace($datos, ['id_rol' => $idAsesor]))->assertConflict();
        $this->deleteJson("/api/usuarios/{$admin->id}")->assertConflict();
        $this->putJson('/api/roles/1', ['nombre_rol' => 'Supervisor'])->assertConflict();

        $otroAdmin = User::factory()->create(['id_rol' => 1]);
        $this->actingAs($otroAdmin)
            ->putJson("/api/usuarios/{$admin->id}", array_replace($datos, ['estado' => 'Inactivo']))->assertOk();
        $this->assertSame('Inactivo', $admin->fresh()->estado);
        $this->assertSame('Activo', $otroAdmin->fresh()->estado);
    }

    public function test_un_rol_fuera_de_la_matriz_no_habilita_la_sesion(): void
    {
        $rol = Rol::create(['nombre_rol' => 'Rol antiguo']);
        $clave = Str::random(24);
        $usuario = User::factory()->create(['id_rol' => $rol->id_rol, 'password' => Hash::make($clave)]);

        $this->postJson('/api/login', ['correo' => $usuario->email, 'contraseña' => $clave])
            ->assertForbidden();
        $this->assertGuest();
    }

    public function test_comando_de_admin_crea_una_cuenta_sin_duplicarla(): void
    {
        $correo = 'admin.local@example.test';
        $clave = Str::random(24);

        $this->artisan('usuarios:crear-admin', ['correo' => $correo])
            ->expectsQuestion('Contraseña para la nueva cuenta', $clave)
            ->assertSuccessful();

        $usuario = User::where('email', $correo)->firstOrFail();
        $this->assertSame('Admin', $usuario->rol->nombre_rol);
        $this->assertSame('Activo', $usuario->estado);
        $this->assertTrue(Hash::check($clave, $usuario->password));

        $this->artisan('usuarios:crear-admin', ['correo' => $correo, '--nombre' => 'Otro nombre'])
            ->expectsOutput('El correo ya está registrado. Se conservó la cuenta existente.')
            ->assertSuccessful();

        $this->assertSame(1, User::where('email', $correo)->count());
        $this->assertSame('Administrador de prueba', $usuario->fresh()->name);
        $this->assertSame($usuario->password, $usuario->fresh()->password);

        $this->postJson('/api/login', ['correo' => $correo, 'contraseña' => $clave])
            ->assertOk()
            ->assertJsonPath('user.nombre_rol', 'Admin');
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
        $this->getJson('/api/casos')->assertJsonPath('casos.0.puede_editar', false);
        $this->putJson("/api/casos/{$caso['id_caso']}", $datosCaso)->assertForbidden();
        $this->putJson("/api/llamadas/{$regreso->id}/caso", ['caso_id' => $caso['id_caso']])->assertOk();
        $this->getJson('/api/casos')->assertJsonPath('casos.0.puede_editar', true);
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

    public function test_encolar_busca_clientes_en_varios_lotes_y_detecta_numeros_compartidos(): void
    {
        $clientes = [];
        for ($posicion = 1; $posicion <= 500; $posicion++) {
            $clientes[] = [
                'identificacion' => "LOTE-$posicion",
                'nombre' => "Cliente $posicion",
                'telefono_contacto' => '5550100',
            ];
        }
        foreach (array_chunk($clientes, 100) as $lote) {
            DB::table('cliente')->insert($lote);
        }

        $idCliente = DB::table('cliente')->insertGetId([
            'identificacion' => 'LOTE-501',
            'nombre' => 'Cliente del segundo lote',
            'telefono_contacto' => '300 000 0001',
        ]);
        $this->assertSame($idCliente, Llamada::encolar('3000000001')->cliente_id);

        DB::table('cliente')->where('identificacion', 'LOTE-1')
            ->update(['telefono_contacto' => '300-000-0001']);

        $this->assertNull(Llamada::encolar('3000000001')->cliente_id);
    }

    public function test_sembrador_de_veinte_llamadas_no_repite_una_llamada_ya_atendida(): void
    {
        DB::table('cliente')->insert([
            'identificacion' => 'DEMO-LLAMADAS',
            'nombre' => 'Cliente de prueba',
            'telefono_contacto' => '5550100',
        ]);
        Llamada::encolar('5550100');

        $this->seed(SembradorVeinteLlamadasDemostracion::class);
        $lote = Llamada::whereNotNull('referencia_demo');
        $this->assertSame(20, (clone $lote)->where('estado', 'en_cola')->count());
        $this->assertSame(10, (clone $lote)->whereNotNull('cliente_id')->count());
        $this->assertSame(20, (clone $lote)->distinct()->count('fecha_ingreso_cola'));

        (clone $lote)->firstOrFail()->update(['estado' => 'finalizada']);
        $this->seed(SembradorVeinteLlamadasDemostracion::class);
        $this->assertSame(21, Llamada::count());
        $this->assertSame(1, (clone $lote)->where('estado', 'finalizada')->count());
    }

    public function test_exportaciones_respetan_filtros_y_permisos(): void
    {
        $idCliente = DB::table('cliente')->insertGetId([
            'identificacion' => '00042',
            'nombre' => 'Inés Peña',
            'telefono_contacto' => '+57 300 000 0042',
        ]);
        $asesor = User::factory()->create(['name' => 'Álvaro Ruiz']);
        $datosCaso = [
            'id_cliente' => $idCliente,
            'usuario_id' => $asesor->id,
            'asunto' => 'Problema de señal',
            'descripcion' => 'Detalle privado del caso.',
            'categoria' => 'falla_senal',
            'estado' => 'abierto',
        ];
        $coincidente = Caso::create($datosCaso + ['prioridad' => 'alta']);
        $otro = Caso::create($datosCaso + ['prioridad' => 'media']);

        $this->get('/api/clientes/exportar?formato=csv')->assertUnauthorized();
        $inactivo = User::factory()->create(['estado' => 'Inactivo']);
        $this->actingAs($inactivo)->get('/api/casos/exportar?formato=pdf')->assertForbidden();

        $this->actingAs($asesor);
        $filtros = 'categoria=falla_senal&estado=abierto&prioridad=alta';
        $this->getJson('/api/casos?'.$filtros)->assertJsonCount(1, 'casos')
            ->assertJsonPath('casos.0.numero_caso', $coincidente->numero_caso);
        $csv = $this->get('/api/casos/exportar?formato=csv&'.$filtros)->assertDownload('casos.csv')->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csv);
        $this->assertStringContainsString('Fecha de cierre', $csv);
        $this->assertStringContainsString($coincidente->numero_caso, $csv);
        $this->assertStringContainsString('Álvaro Ruiz', $csv);
        $this->assertStringNotContainsString($otro->numero_caso, $csv);
        $this->assertStringNotContainsString('Detalle privado del caso.', $csv);

        $excel = $this->get('/api/clientes/exportar?formato=excel')->assertDownload('clientes.xlsx')->streamedContent();
        $libro = $this->abrirExcel($excel);
        $hoja = $libro->getActiveSheet();
        $this->assertSame('Documento', $hoja->getCell('B1')->getValue());
        $this->assertSame('00042', $hoja->getCell('B2')->getValue());
        $this->assertSame('+57 300 000 0042', $hoja->getCell('D2')->getValue());
        $this->assertTrue($hoja->getStyle('A1')->getFont()->getBold());
        $this->assertSame('1E3A8A', $hoja->getStyle('A1')->getFill()->getStartColor()->getRGB());
        $this->assertSame('thin', $hoja->getStyle('D2')->getBorders()->getBottom()->getBorderStyle());
        $this->assertGreaterThan(0, $hoja->getColumnDimension('D')->getWidth());
        $this->assertSame('A2', $hoja->getFreezePane());
        $this->assertSame('A1:D2', $hoja->getAutoFilter()->getRange());
        $libro->disconnectWorksheets();

        $excelCasos = $this->get('/api/casos/exportar?formato=excel&'.$filtros)
            ->assertDownload('casos.xlsx')->streamedContent();
        $libro = $this->abrirExcel($excelCasos);
        $hoja = $libro->getActiveSheet();
        $this->assertSame('Fecha de cierre', $hoja->getCell('H1')->getValue());
        $this->assertSame($coincidente->numero_caso, $hoja->getCell('A2')->getValue());
        $this->assertSame('Álvaro Ruiz', $hoja->getCell('F2')->getValue());
        $this->assertSame(2, $hoja->getHighestDataRow());
        $libro->disconnectWorksheets();

        $excelVacio = $this->get('/api/casos/exportar?formato=excel&prioridad=urgente')
            ->assertDownload('casos.xlsx')->streamedContent();
        $libro = $this->abrirExcel($excelVacio);
        $this->assertSame(1, $libro->getActiveSheet()->getHighestDataRow());
        $libro->disconnectWorksheets();
        $this->get('/api/casos/exportar?formato=pdf&'.$filtros)->assertOk()
            ->assertSee('Imprimir o guardar como PDF')->assertSee($coincidente->numero_caso)
            ->assertDontSee($otro->numero_caso);
        $this->getJson('/api/clientes/exportar?formato=xlsx')->assertUnprocessable();
    }

    public function test_notas_solo_son_visibles_y_editables_por_quien_las_creo(): void
    {
        $asesor = User::factory()->create();
        $admin = User::factory()->create(['id_rol' => 1]);
        $rolSupervisor = Rol::create(['nombre_rol' => 'Supervisor']);
        $supervisor = User::factory()->create(['id_rol' => $rolSupervisor->id_rol]);
        $cliente = DB::table('cliente')->insertGetId([
            'identificacion' => 'NOTA-DEMO',
            'nombre' => 'Cliente de la nota',
            'telefono_contacto' => '+57 300 000 0000',
        ]);
        $caso = Caso::create([
            'id_cliente' => $cliente,
            'asunto' => 'Seguimiento de soporte',
            'descripcion' => 'Caso de prueba.',
        ]);

        $this->getJson('/api/notas')->assertUnauthorized();
        $this->actingAs($asesor)->postJson('/api/notas', ['contenido' => 'Sin título.'])
            ->assertUnprocessable()->assertJsonValidationErrors('titulo');
        $this->postJson('/api/notas', ['titulo' => 'Intento', 'contenido' => 'Texto', 'usuario_id' => $admin->id])
            ->assertUnprocessable()->assertJsonValidationErrors('usuario_id');
        $personal = $this->postJson('/api/notas', ['titulo' => 'Recordatorio', 'contenido' => 'Revisar mi lista.'])
            ->assertCreated()->assertJsonPath('nota.usuario_id', $asesor->id)->json('nota.id');
        $deCaso = $this->postJson('/api/notas', [
            'caso_id' => $caso->id_caso,
            'contenido' => 'Observaciones del caso.',
            'nombre_cliente' => 'Nombre suministrado por el navegador',
        ])->assertCreated()->assertJsonPath('nota.nombre_cliente', 'Cliente de la nota')
            ->assertJsonPath('nota.numero_cliente', '+57 300 000 0000')
            ->assertJsonPath('nota.titulo', null)->json('nota.id');
        $this->getJson('/api/notas')->assertOk()->assertJsonCount(2, 'notas');

        foreach ([$admin, $supervisor] as $otroUsuario) {
            $this->actingAs($otroUsuario)->getJson('/api/notas')->assertOk()->assertJsonCount(0, 'notas');
            $this->getJson("/api/notas/$personal")->assertNotFound();
            $this->putJson("/api/notas/$personal", ['titulo' => 'Cambio', 'contenido' => 'Ajeno'])->assertNotFound();
            $this->deleteJson("/api/notas/$deCaso")->assertNotFound();
        }

        $this->actingAs($admin)->deleteJson("/api/casos/{$caso->id_caso}")->assertConflict();
        $this->deleteJson("/api/usuarios/{$asesor->id}")->assertConflict();

        $this->actingAs($asesor)->putJson("/api/notas/$personal", ['titulo' => 'Revisión', 'contenido' => 'Lista actualizada.'])
            ->assertOk()->assertJsonPath('nota.titulo', 'Revisión');
        $this->getJson("/api/notas/$deCaso")->assertOk()->assertJsonPath('nota.caso.numero_caso', $caso->numero_caso);
        $this->putJson("/api/notas/$deCaso", ['contenido' => 'Intento de cambio', 'caso_id' => null])
            ->assertUnprocessable()->assertJsonValidationErrors('caso_id');
        $this->putJson("/api/notas/$deCaso", ['contenido' => 'Observaciones revisadas.'])
            ->assertOk()->assertJsonPath('nota.caso_id', $caso->id_caso);
        $this->deleteJson("/api/notas/$personal")->assertOk();
        $this->getJson("/api/notas/$personal")->assertNotFound();
    }

    private function abrirExcel(string $contenido): Spreadsheet
    {
        $archivo = tempnam(sys_get_temp_dir(), 'timecalled-');
        try {
            file_put_contents($archivo, $contenido);
            return (new Xlsx())->load($archivo);
        } finally {
            unlink($archivo);
        }
    }
}
