<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="csrf-token" content="{{ csrf_token() }}">
  <title>TimeCalled - Gestión Inteligente de Call Center</title>
  <!-- Tailwind CSS CDN -->
  <script src="https://cdn.tailwindcss.com"></script>
  <!-- Lucide Icons CDN -->
  <script src="https://unpkg.com/lucide@latest"></script>
  <link rel="stylesheet" href="{{ asset('css/styles.css') }}">
</head>
<body class="bg-slate-900 text-slate-100 antialiased min-h-screen">

  <!-- ========================================== -->
  <!-- VISTA 1: LOGIN / LANDING PAGE -->
  <!-- ========================================== -->
  <div id="view-login" class="min-h-screen flex" style="background: linear-gradient(135deg, #0F1B2D 0%, #162540 50%, #0F1B2D 100%);">
    
    <!-- Panel Izquierdo: Branding & Stats -->
    <div class="hidden lg:flex flex-1 flex-col justify-center px-16 relative overflow-hidden">
      <div class="absolute inset-0 opacity-5 pointer-events-none">
        <div class="absolute top-20 left-10 w-64 h-64 rounded-full border-2 border-white"></div>
        <div class="absolute bottom-20 right-20 w-80 h-80 rounded-full border-2 border-white"></div>
      </div>
      
      <div class="relative z-10">
        <div class="flex items-center gap-3 mb-8">
          <div class="w-12 h-12 rounded-xl flex items-center justify-center bg-blue-600 shadow-lg shadow-blue-500/30">
            <i data-lucide="gauge" class="w-6 h-6 text-white"></i>
          </div>
          <span class="text-white text-3xl font-bold tracking-tight">TimeCalled</span>
        </div>

        <h1 class="text-white text-4xl font-extrabold leading-tight mb-4">
          Gestión inteligente<br><span class="text-blue-400">de tu call center</span>
        </h1>
        <p class="text-slate-300 text-base max-w-md leading-relaxed mb-10">
          Monitorea métricas en tiempo real, gestiona casos, analiza el rendimiento de tus asesores y toma decisiones basadas en datos.
        </p>

        <!-- Stats Grid -->
        <div class="grid grid-cols-3 gap-4 max-w-md">
          <div class="p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
            <div class="text-white text-xl font-bold">1,247</div>
            <div class="text-xs text-slate-400 mt-1">Llamadas hoy</div>
          </div>
          <div class="p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
            <div class="text-white text-xl font-bold">4:32</div>
            <div class="text-xs text-slate-400 mt-1">TMO promedio</div>
          </div>
          <div class="p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
            <div class="text-emerald-400 text-xl font-bold">89%</div>
            <div class="text-xs text-slate-400 mt-1">Casos resueltos</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Panel Derecho: Formulario de Login -->
    <div class="flex-1 flex items-center justify-center p-6">
      <div class="w-full max-w-md bg-white rounded-2xl p-8 text-slate-800 shadow-2xl">
        <div class="flex items-center gap-2 mb-6 lg:hidden">
          <div class="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center">
            <i data-lucide="gauge" class="w-5 h-5 text-white"></i>
          </div>
          <span class="font-bold text-xl text-slate-900">TimeCalled</span>
        </div>

        <h2 class="text-2xl font-bold text-slate-900 mb-1">Bienvenido</h2>
        <p class="text-sm text-slate-500 mb-6">Ingresa tus credenciales para acceder a la plataforma</p>

        <!-- Selector de Rol Demo -->
        <div class="mb-5 p-3 rounded-xl bg-slate-50 border border-slate-200">
          <label class="block text-xs font-semibold text-slate-500 mb-2">DEMO — Selecciona un rol:</label>
          <div class="flex flex-wrap gap-1.5" id="role-buttons">
            <button type="button" data-role="Admin" class="role-btn active px-3 py-1 text-xs rounded-md font-medium transition-all bg-blue-600 text-white">Admin</button>
            <button type="button" data-role="Supervisor" class="role-btn px-3 py-1 text-xs rounded-md font-medium transition-all bg-white text-slate-600 border border-slate-200">Supervisor</button>
            <button type="button" data-role="Asesor de Soporte" class="role-btn px-3 py-1 text-xs rounded-md font-medium transition-all bg-white text-slate-600 border border-slate-200">Asesor de Soporte</button>
            <button type="button" data-role="Analista de Datos" class="role-btn px-3 py-1 text-xs rounded-md font-medium transition-all bg-white text-slate-600 border border-slate-200">Analista de Datos</button>
          </div>
        </div>

        <!-- Formulario -->
        <form id="login-form" onsubmit="event.preventDefault(); handleLoginSubmit();">
          <div class="mb-4">
            <label class="block text-xs font-semibold text-slate-700 mb-1">Correo electrónico</label>
            <input type="email" id="login-email" value="admin@timecalled.com" required class="w-full px-4 py-2.5 rounded-lg border border-slate-200 text-sm outline-none focus:border-blue-600 transition-all bg-slate-50">
          </div>

          <div class="mb-2">
            <label class="block text-xs font-semibold text-slate-700 mb-1">Contraseña</label>
            <div class="relative">
              <input type="password" id="login-password" value="admin123" required class="w-full px-4 py-2.5 rounded-lg border border-slate-200 text-sm outline-none focus:border-blue-600 transition-all bg-slate-50 pr-10">
              <button type="button" onclick="togglePasswordVisibility()" class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                <i data-lucide="eye" id="eye-icon" class="w-4 h-4"></i>
              </button>
            </div>
          </div>

          <div class="flex justify-end mb-6">
            <a href="#" class="text-xs text-blue-600 font-medium hover:underline">¿Olvidaste tu contraseña?</a>
          </div>

          <button type="submit" id="login-submit-btn" class="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-500/20">
            <span>Ingresar</span>
            <i data-lucide="arrow-right" class="w-4 h-4"></i>
          </button>
        </form>
      </div>
    </div>
  </div>

  <!-- ========================================== -->
  <!-- VISTA 2: LOADER DE TRANSICIÓN -->
  <!-- ========================================== -->
  <div id="view-loader" class="hidden min-h-screen flex flex-col items-center justify-center gap-6" style="background: linear-gradient(135deg, #0F1B2D 0%, #162540 100%);">
    <div class="w-16 h-16 rounded-2xl bg-blue-600 flex items-center justify-center shadow-2xl shadow-blue-500/40 animate-pulse">
      <i data-lucide="gauge" class="w-8 h-8 text-white"></i>
    </div>
    <div class="text-center">
      <div class="text-white font-bold text-2xl">TimeCalled</div>
      <div class="text-sm text-slate-400 mt-1">Cargando el sistema...</div>
    </div>
    <div class="flex gap-2">
      <div class="w-2.5 h-2.5 bg-blue-500 rounded-full animate-ping"></div>
      <div class="w-2.5 h-2.5 bg-blue-500 rounded-full animate-ping delay-100"></div>
      <div class="w-2.5 h-2.5 bg-blue-500 rounded-full animate-ping delay-200"></div>
    </div>
  </div>

  <!-- ========================================== -->
  <!-- VISTA 3: APLICACIÓN PRINCIPAL (LAYOUT / DASHBOARD) -->
  <!-- ========================================== -->
  <div id="view-app" class="hidden min-h-screen flex bg-slate-100 text-slate-800">
    
    <!-- Sidebar -->
    <aside class="w-64 bg-slate-900 text-slate-300 flex flex-col flex-shrink-0 border-r border-slate-800">
      <!-- Logo Sidebar -->
      <div class="p-6 border-b border-slate-800 flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold">
          <i data-lucide="gauge" class="w-5 h-5"></i>
        </div>
        <div>
          <h1 class="text-white font-bold text-lg leading-tight">TimeCalled</h1>
          <span class="text-xs text-slate-400" id="user-role-badge">Admin</span>
        </div>
      </div>

      <!-- Navegación de Módulos -->
      <nav class="flex-1 p-4 space-y-1 overflow-y-auto" id="sidebar-nav">
        <!-- Generado dinámicamente según el rol -->
      </nav>

      <!-- Usuario y Logout -->
      <div class="p-4 border-t border-slate-800 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-full bg-blue-600/30 border border-blue-500/30 flex items-center justify-center text-blue-400 font-bold text-sm">
            CM
          </div>
          <div>
            <div class="text-xs font-semibold text-white">Carlos Mendoza</div>
            <div class="text-[11px] text-slate-400" id="sidebar-role-name">Administrador</div>
          </div>
        </div>
        <button onclick="handleLogout()" class="p-2 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-all" title="Cerrar sesión">
          <i data-lucide="log-out" class="w-4 h-4"></i>
        </button>
      </div>
    </aside>

    <!-- Content Area -->
    <main class="flex-1 flex flex-col min-w-0 overflow-y-auto">
      
      <!-- Topbar Header -->
      <header class="bg-white border-b border-slate-200 px-8 py-4 flex items-center justify-between sticky top-0 z-20">
        <div>
          <h2 class="text-xl font-bold text-slate-900" id="current-module-title">Inicio</h2>
          <p class="text-xs text-slate-500" id="current-module-subtitle">Resumen general de la operación telefónica</p>
        </div>

        <div class="flex items-center gap-4">
          <div class="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-200">
            <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            Sistema en Línea
          </div>

          <div class="text-xs text-slate-500 font-mono bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200" id="live-clock">
            10:15:00 AM
          </div>
        </div>
      </header>

      <!-- Dynamic Module Content -->
      <div class="p-8 flex-1" id="module-content">
        <!-- Renderizado dinámico de Inicio, Llamada, etc. -->
      </div>
    </main>

  </div>

  <script src="{{ asset('js/script.js') }}"></script>
  <script>
    // Inicializar iconos de Lucide
    lucide.createIcons();
  </script>
</body>
</html>
