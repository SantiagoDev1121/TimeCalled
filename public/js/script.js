// ============================================================================
// TimeCalled - Controlador JavaScript Frontend
// Conexión Asíncrona (fetch API) a Backend Laravel + MySQL (Base de Datos: time_called)
// ============================================================================

// URL Base de la API Backend en Laravel
const API_URL = "/api";

// Estado Global de la Sesión de Usuario (Cargado desde la Base de Datos)
let currentUser = null;
let currentRole = "";
let activeModule = "Inicio";

// Listas en memoria cargadas desde MySQL (Tablas 'users', 'rol' y 'cliente')
let listaUsuariosBD = [];
let listaRolesBD = [];
let listaClientesBD = [];

// Estado de la Llamada Telefónica en Vivo
let isCallActive = false;
let isCallHeld = false;
let isMuted = false;
let callTimerSeconds = 0;
let callTimerInterval = null;
let currentClient = null;
let callStartTime = null;

// Matriz de Accesos por Rol (Tal cual está almacenado en la tabla 'rol' de la BD)
const ROLE_ACCESS = {
  "Admin": ["Inicio", "Perfil", "Usuarios", "Análisis", "Clientes", "Casos", "Llamada", "Chat", "Mis Notas", "Configuración"],
  "Administrador": ["Inicio", "Perfil", "Usuarios", "Análisis", "Clientes", "Casos", "Llamada", "Chat", "Mis Notas", "Configuración"],
  "Supervisor": ["Inicio", "Perfil", "Análisis", "Clientes", "Casos", "Llamada", "Chat", "Mis Notas"],
  "Asesor de Soporte": ["Inicio", "Perfil", "Casos", "Llamada", "Chat", "Mis Notas"],
  "Asesor": ["Inicio", "Perfil", "Casos", "Llamada", "Chat", "Mis Notas"],
  "Analista de Datos": ["Inicio", "Perfil", "Análisis", "Clientes", "Mis Notas"],
  "Analista": ["Inicio", "Perfil", "Análisis", "Clientes", "Mis Notas"]
};

// Datos Demo de Cola
let queueCalls = [
  { id: "Q-01", id_cliente: 1, client: "Roberto Peña", phone: "+57 300 123 4567", wait: 142, priority: "Alta", reason: "Falla de servicio de internet" },
  { id: "Q-02", id_cliente: 2, client: "Diana López", phone: "+57 315 987 6543", wait: 87, priority: "Media", reason: "Consulta de saldo y facturación" },
  { id: "Q-03", id_cliente: 3, client: "Camilo Orozco", phone: "+57 312 678 9012", wait: 34, priority: "Baja", reason: "Solicitud de cambio de plan" }
];

// Historial de Gestiones en Memoria
let callHistory = [];

// Inicialización al cargar la página
document.addEventListener("DOMContentLoaded", () => {
  updateLiveClock();
  setInterval(updateLiveClock, 1000);
});

// Reloj en tiempo real
function updateLiveClock() {
  const clock = document.getElementById("live-clock");
  if (clock) {
    const now = new Date();
    clock.textContent = now.toLocaleTimeString();
  }
}

// Botón de alternancia de contraseña (Eye / EyeOff)
function togglePasswordVisibility() {
  const input = document.getElementById("login-password");
  const icon = document.getElementById("eye-icon");
  if (input.type === "password") {
    input.type = "text";
    icon.setAttribute("data-lucide", "eye-off");
  } else {
    input.type = "password";
    icon.setAttribute("data-lucide", "eye");
  }
  lucide.createIcons();
}

// ============================================================================
// CONEXIÓN ASÍNCRONA A MYSQL: AUTENTICACIÓN DE USUARIOS (Sin usuarios quemados)
// ============================================================================
async function handleLoginSubmit() {
  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;
  const submitBtn = document.getElementById("login-submit-btn");

  try {
    if (submitBtn) submitBtn.disabled = true;

    const response = await fetch(`${API_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ correo: email, password: password, contrasena: password, "contraseña": password })
    });

    const data = await response.json();

    if (data.success) {
      // Guardar usuario y rol exacto como vienen de la Base de Datos
      currentUser = data.user;
      currentRole = data.user.nombre_rol;

      // Ocultar login y mostrar loader
      document.getElementById("view-login").classList.add("hidden");
      document.getElementById("view-loader").classList.remove("hidden");

      setTimeout(() => {
        document.getElementById("view-loader").classList.add("hidden");
        document.getElementById("view-app").classList.remove("hidden");

        // Actualizar datos reales del usuario autenticado en el Sidebar
        document.getElementById("sidebar-role-name").textContent = currentUser.nombre_rol;
        document.getElementById("user-role-badge").textContent = currentUser.nombre_rol;

        const avatar = document.getElementById("sidebar-user-avatar");
        if (avatar) avatar.textContent = getInitials(currentUser.nombre);

        const nameEl = document.getElementById("sidebar-user-name");
        if (nameEl) nameEl.textContent = currentUser.nombre;

        renderSidebarNav();
        switchModule("Inicio");
      }, 800);

    } else {
      alert(`⚠️ Error de Autenticación: ${data.message}`);
    }

  } catch (error) {
    alert("❌ No se pudo conectar con el servidor Laravel / MySQL. Verifica que la base de datos esté activa.");
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

// Iniciales de usuario para avatar
function getInitials(name) {
  if (!name) return "US";
  const parts = name.trim().split(" ");
  return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();
}

// Cerrar sesión
function handleLogout() {
  currentUser = null;
  document.getElementById("view-app").classList.add("hidden");
  document.getElementById("view-login").classList.remove("hidden");
}

// Renderizar Menú de Navegación Lateral
function renderSidebarNav() {
  const nav = document.getElementById("sidebar-nav");
  const allowed = ROLE_ACCESS[currentRole] || ROLE_ACCESS["Admin"];

  const iconMap = {
    "Inicio": "home",
    "Perfil": "user",
    "Usuarios": "users",
    "Análisis": "bar-chart-3",
    "Clientes": "users-round",
    "Casos": "folder-kanban",
    "Llamada": "phone-call",
    "Chat": "message-square",
    "Mis Notas": "notebook-pen",
    "Configuración": "settings"
  };

  nav.innerHTML = allowed.map(mod => `
    <button onclick="switchModule('${mod}')" class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all ${activeModule === mod ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-800'}">
      <i data-lucide="${iconMap[mod] || 'circle'}" class="w-4 h-4"></i>
      <span>${mod}</span>
    </button>
  `).join("");

  lucide.createIcons();
}

// Cambiar de módulo
async function switchModule(mod) {
  activeModule = mod;
  renderSidebarNav();

  document.getElementById("current-module-title").textContent = mod;
  const subtitles = {
    "Inicio": "Resumen general de la operación telefónica en tiempo real",
    "Llamada": "Softphone interactivo y captura de métricas de atención (HU-001)",
    "Análisis": "Reportes de rendimiento, TMO y cálculo de comisiones",
    "Casos": "Gestión y seguimiento de tickets de atención",
    "Clientes": "Directorio de clientes y ficha 360°",
    "Usuarios": "Administración de usuarios y asignación de roles",
    "Chat": "Canal de mensajería interna con supervisores y equipo",
    "Mis Notas": "Bloc de notas personal de trabajo",
    "Perfil": "Configuración de la cuenta personal",
    "Configuración": "Parámetros globales del sistema y telefonía"
  };
  document.getElementById("current-module-subtitle").textContent = subtitles[mod] || "";

  const container = document.getElementById("module-content");
  
  if (mod === "Inicio") {
    container.innerHTML = renderInicioModule();
    fetchDashboardData();
  } else if (mod === "Llamada") {
    container.innerHTML = renderLlamadaModule();
  } else if (mod === "Usuarios") {
    container.innerHTML = renderizarModuloUsuarios();
    await cargarDatosUsuariosYRoles();
  } else if (mod === "Clientes") {
    container.innerHTML = renderizarModuloClientes();
    await cargarClientesBD();
  } else {
    container.innerHTML = renderGenericModule(mod);
  }

  lucide.createIcons();
}

// Cargar métricas en tiempo real desde MySQL para Inicio
async function fetchDashboardData() {
  try {
    const res = await fetch(`${API_URL}/dashboard`);
    const data = await res.json();
    if (data.success && data.metrics) {
      const { total_llamadas, tmo_promedio, atenciones_recientes } = data.metrics;

      const totalEl = document.getElementById("kpi-total-calls");
      if (totalEl) totalEl.textContent = total_llamadas || 0;

      const tmoEl = document.getElementById("kpi-tmo");
      if (tmoEl) tmoEl.textContent = formatTimer(tmo_promedio || 0);

      if (atenciones_recientes && atenciones_recientes.length > 0) {
        callHistory = atenciones_recientes.map(g => ({
          id: `GEST-${g.id_gestion}`,
          client: g.nombre_cliente || "Cliente General",
          duration: formatTimer(g.tiempo_espera || 0),
          time: new Date(g.fecha_inicio).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          status: g.resultado_gestion || "Resuelto"
        }));
        const tbody = document.getElementById("history-table-body");
        if (tbody) {
          tbody.innerHTML = callHistory.map(h => `
            <tr class="hover:bg-slate-50/50">
              <td class="p-3 font-mono font-bold text-blue-600">${h.id}</td>
              <td class="p-3 font-medium text-slate-900">${h.client}</td>
              <td class="p-3 font-mono">${h.duration}</td>
              <td class="p-3 text-slate-500">${h.time}</td>
              <td class="p-3"><span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold text-[10px]">${h.status}</span></td>
            </tr>
          `).join("");
        }
      }
    }
  } catch (e) {
    console.log("Servidor local no disponible para métricas dinámicas.");
  }
}

// Renderizado de Módulos
function renderInicioModule() {
  return `
    <div class="space-y-6">
      <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div class="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
            <i data-lucide="phone-incoming" class="w-6 h-6"></i>
          </div>
          <div>
            <div class="text-xs text-slate-500 font-medium">Llamadas Hoy</div>
            <div class="text-2xl font-extrabold text-slate-900" id="kpi-total-calls">1,247</div>
          </div>
        </div>

        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div class="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <i data-lucide="clock" class="w-6 h-6"></i>
          </div>
          <div>
            <div class="text-xs text-slate-500 font-medium">TMO Promedio</div>
            <div class="text-2xl font-extrabold text-emerald-600" id="kpi-tmo">04:32</div>
          </div>
        </div>

        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div class="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
            <i data-lucide="hourglass" class="w-6 h-6"></i>
          </div>
          <div>
            <div class="text-xs text-slate-500 font-medium">En Cola Ahora</div>
            <div class="text-2xl font-extrabold text-amber-600">${queueCalls.length}</div>
          </div>
        </div>

        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div class="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
            <i data-lucide="check-circle-2" class="w-6 h-6"></i>
          </div>
          <div>
            <div class="text-xs text-slate-500 font-medium">Nivel de Servicio</div>
            <div class="text-2xl font-extrabold text-purple-600">92.4%</div>
          </div>
        </div>
      </div>

      <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <h3 class="font-bold text-slate-900 text-lg mb-4">Atenciones Recientes del Día (MySQL Tabla: gestion)</h3>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <th class="p-3">Código Gestión</th>
                <th class="p-3">Cliente</th>
                <th class="p-3">Duración</th>
                <th class="p-3">Hora</th>
                <th class="p-3">Resultado</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100" id="history-table-body">
              ${callHistory.map(h => `
                <tr class="hover:bg-slate-50/50">
                  <td class="p-3 font-mono font-bold text-blue-600">${h.id}</td>
                  <td class="p-3 font-medium text-slate-900">${h.client}</td>
                  <td class="p-3 font-mono">${h.duration}</td>
                  <td class="p-3 text-slate-500">${h.time}</td>
                  <td class="p-3"><span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold text-[10px]">${h.status}</span></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderLlamadaModule() {
  return `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2 space-y-6">
        <div class="bg-slate-900 text-white p-8 rounded-3xl shadow-xl border border-slate-800 relative overflow-hidden">
          <div class="flex items-center justify-between mb-8">
            <div class="flex items-center gap-3">
              <div class="w-12 h-12 rounded-2xl ${isCallActive ? 'bg-emerald-500/20 border border-emerald-500/30 text-emerald-400' : 'bg-blue-600/20 border border-blue-500/30 text-blue-400'} flex items-center justify-center">
                <i data-lucide="phone" class="w-6 h-6"></i>
              </div>
              <div>
                <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full ${isCallActive ? (isCallHeld ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30') : 'bg-slate-800 text-slate-400'}">
                  ${isCallActive ? (isCallHeld ? 'En Espera' : 'En Llamada Activa') : 'Softphone Listo (Disponible)'}
                </span>
                <h3 class="text-xl font-bold mt-1">${currentClient ? currentClient.client : 'Esperando asignación de llamada...'}</h3>
              </div>
            </div>
            <div class="text-right">
              <div class="text-xs text-slate-400">Duración Interacción</div>
              <div class="text-3xl font-mono font-bold text-blue-400" id="call-timer-display">
                ${formatTimer(callTimerSeconds)}
              </div>
            </div>
          </div>

          <div class="flex items-center justify-center gap-4 pt-4 border-t border-slate-800">
            ${isCallActive ? `
              <button onclick="toggleHoldCall()" class="px-5 py-3 rounded-2xl ${isCallHeld ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-200'} hover:opacity-90 font-medium text-xs flex items-center gap-2 transition-all">
                <i data-lucide="pause-circle" class="w-4 h-4"></i>
                <span>${isCallHeld ? 'Reanudar' : 'Pausar / Hold'}</span>
              </button>

              <button onclick="toggleMuteCall()" class="px-5 py-3 rounded-2xl ${isMuted ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-200'} hover:opacity-90 font-medium text-xs flex items-center gap-2 transition-all">
                <i data-lucide="${isMuted ? 'mic-off' : 'mic'}" class="w-4 h-4"></i>
                <span>${isMuted ? 'Silenciado' : 'Micrófono'}</span>
              </button>

              <button onclick="endCall()" class="px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-2 transition-all shadow-lg shadow-rose-600/30">
                <i data-lucide="phone-off" class="w-4 h-4"></i>
                <span>Finalizar Llamada</span>
              </button>
            ` : `
              <div class="text-xs text-slate-400 italic">Selecciona una llamada de la cola de espera para iniciar la atención.</div>
            `}
          </div>
        </div>

        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h4 class="font-bold text-slate-900 mb-4">Registro y Tipificación de Gestión (HU-001)</h4>
          <div class="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label class="block text-xs font-semibold text-slate-600 mb-1">Motivo de Consulta</label>
              <select id="typification-reason" class="w-full p-2.5 rounded-lg border border-slate-200 text-xs bg-slate-50 outline-none">
                <option value="Falla de servicio de internet">Falla de servicio de internet</option>
                <option value="Consulta de saldo y facturación">Consulta de saldo y facturación</option>
                <option value="Solicitud de cambio de plan">Solicitud de cambio de plan</option>
                <option value="Soporte técnico avanzado">Soporte técnico avanzado</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-600 mb-1">Resultado de la Gestión</label>
              <select id="typification-result" class="w-full p-2.5 rounded-lg border border-slate-200 text-xs bg-slate-50 outline-none">
                <option value="Resuelto">Resuelto en primer contacto</option>
                <option value="Escalado">Escalado a Nivel 2</option>
                <option value="Pendiente Cliente">Pendiente información cliente</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-600 mb-1">Notas de la Atención</label>
            <textarea id="typification-notes" rows="3" placeholder="Escribe aquí las observaciones relevantes..." class="w-full p-3 rounded-lg border border-slate-200 text-xs bg-slate-50 outline-none"></textarea>
          </div>
        </div>
      </div>

      <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h4 class="font-bold text-slate-900">Cola de Llamadas</h4>
          <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-xs font-bold">${queueCalls.length} en espera</span>
        </div>

        <div class="space-y-3">
          ${queueCalls.map(q => `
            <div class="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:shadow-md transition-all space-y-2">
              <div class="flex items-center justify-between">
                <span class="font-bold text-sm text-slate-900">${q.client}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${q.priority === 'Alta' ? 'bg-rose-100 text-rose-700' : q.priority === 'Media' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}">${q.priority}</span>
              </div>
              <div class="text-xs text-slate-500 font-mono">${q.phone}</div>
              <div class="flex items-center justify-between text-xs pt-1">
                <span class="text-slate-400">Espera: <strong class="text-slate-700">${q.wait}s</strong></span>
                <button onclick="answerCall('${q.id}')" ${isCallActive ? 'disabled' : ''} class="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg font-semibold text-xs transition-all">
                  Atender
                </button>
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    </div>
  `;
}

function renderGenericModule(title) {
  return `
    <div class="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm space-y-4 text-center py-16">
      <div class="w-16 h-16 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-2">
        <i data-lucide="folder-kanban" class="w-8 h-8"></i>
      </div>
      <h3 class="text-2xl font-bold text-slate-900">Módulo ${title}</h3>
      <p class="text-slate-500 text-sm max-w-md mx-auto">Conectado a la base de datos MySQL 'time_called'.</p>
    </div>
  `;
}

// ============================================================================
// MÓDULO INTERACTIVO: GESTIÓN DE CLIENTES (CRUD CON MYSQL)
// ============================================================================

function renderizarModuloClientes() {
  return `
    <div class="space-y-6">
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">

        <!-- Formulario para Crear o Editar Cliente -->
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm h-fit">
          <div class="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
            <h3 class="font-bold text-slate-900 text-base" id="titulo-form-cliente">Nuevo Cliente</h3>
            <button type="button" id="btn-cancelar-cliente" onclick="limpiarFormularioCliente()" class="hidden text-xs text-slate-500 hover:text-slate-800 underline">
              Cancelar
            </button>
          </div>

          <form id="form-cliente" onsubmit="event.preventDefault(); guardarCliente();" class="space-y-3.5">
            <input type="hidden" id="cliente-id" value="">

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Identificación</label>
              <input type="text" id="cliente-identificacion" required placeholder="Ej: 1098765432" class="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-slate-50 outline-none focus:border-blue-600">
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Nombre completo</label>
              <input type="text" id="cliente-nombre" required placeholder="Ej: Roberto Peña" class="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-slate-50 outline-none focus:border-blue-600">
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Teléfono de contacto</label>
              <input type="text" id="cliente-telefono" required placeholder="Ej: +57 300 123 4567" class="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-slate-50 outline-none focus:border-blue-600">
            </div>

            <button type="submit" id="btn-guardar-cliente" class="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg transition-all shadow-sm">
              Guardar Cliente
            </button>
          </form>
        </div>

        <!-- Tabla de Clientes Registrados en MySQL -->
        <div class="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h3 class="font-bold text-slate-900 text-base">Directorio de Clientes</h3>
              <p class="text-xs text-slate-500">Clientes registrados y consultados desde MySQL</p>
            </div>
            <button onclick="cargarClientesBD()" class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all">
              <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
              <span>Actualizar</span>
            </button>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th class="p-3">ID</th>
                  <th class="p-3">Identificación</th>
                  <th class="p-3">Nombre</th>
                  <th class="p-3">Teléfono</th>
                  <th class="p-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody id="tabla-clientes-body" class="divide-y divide-slate-100">
                <tr>
                  <td colspan="5" class="p-4 text-center text-slate-400">Cargando clientes desde MySQL...</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  `;
}

async function cargarClientesBD() {
  try {
    const res = await fetch(`${API_URL}/clientes`);
    const data = await res.json();

    if (data.success) {
      listaClientesBD = data.clientes || [];
      pintarTablaClientes();
    }

    lucide.createIcons();
  } catch (error) {
    console.error("Error al cargar clientes desde MySQL:", error);
  }
}

function pintarTablaClientes() {
  const tbody = document.getElementById("tabla-clientes-body");
  if (!tbody) return;

  if (listaClientesBD.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-slate-400">No hay clientes registrados en la base de datos.</td></tr>`;
    return;
  }

  tbody.innerHTML = listaClientesBD.map(c => `
    <tr class="hover:bg-slate-50/70">
      <td class="p-3 font-mono text-slate-500">#${c.id_cliente}</td>
      <td class="p-3 font-mono text-slate-700">${c.identificacion}</td>
      <td class="p-3 font-semibold text-slate-900">${c.nombre}</td>
      <td class="p-3 font-mono text-slate-600">${c.telefono_contacto}</td>
      <td class="p-3 text-right space-x-1">
        <button onclick="prepararEdicionCliente(${c.id_cliente})" class="px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 font-medium text-[11px] transition-all">
          Editar
        </button>
        <button onclick="eliminarCliente(${c.id_cliente})" class="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium text-[11px] transition-all">
          Eliminar
        </button>
      </td>
    </tr>
  `).join("");
}

async function guardarCliente() {
  const id = document.getElementById("cliente-id").value;
  const identificacion = document.getElementById("cliente-identificacion").value.trim();
  const nombre = document.getElementById("cliente-nombre").value.trim();
  const telefono_contacto = document.getElementById("cliente-telefono").value.trim();

  const esEdicion = Boolean(id);
  const url = esEdicion ? `${API_URL}/clientes/${id}` : `${API_URL}/clientes`;
  const metodo = esEdicion ? "PUT" : "POST";

  try {
    const res = await fetch(url, {
      method: metodo,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identificacion, nombre, telefono_contacto })
    });

    const data = await res.json();

    if (data.success) {
      alert(data.message);
      limpiarFormularioCliente();
      await cargarClientesBD();
    } else {
      alert(`⚠️ ${data.message}`);
    }
  } catch (error) {
    alert("Error de conexión con el servidor al guardar cliente.");
  }
}

function prepararEdicionCliente(idCliente) {
  const cliente = listaClientesBD.find(c => c.id_cliente == idCliente);
  if (!cliente) return;

  document.getElementById("cliente-id").value = cliente.id_cliente;
  document.getElementById("cliente-identificacion").value = cliente.identificacion;
  document.getElementById("cliente-nombre").value = cliente.nombre;
  document.getElementById("cliente-telefono").value = cliente.telefono_contacto;

  document.getElementById("titulo-form-cliente").textContent = "Editar Cliente";
  document.getElementById("btn-guardar-cliente").textContent = "Actualizar Cliente";
  document.getElementById("btn-cancelar-cliente").classList.remove("hidden");
}

function limpiarFormularioCliente() {
  document.getElementById("cliente-id").value = "";
  document.getElementById("cliente-identificacion").value = "";
  document.getElementById("cliente-nombre").value = "";
  document.getElementById("cliente-telefono").value = "";

  document.getElementById("titulo-form-cliente").textContent = "Nuevo Cliente";
  document.getElementById("btn-guardar-cliente").textContent = "Guardar Cliente";
  document.getElementById("btn-cancelar-cliente").classList.add("hidden");
}

async function eliminarCliente(idCliente) {
  if (!confirm("¿Seguro que deseas eliminar este cliente?")) return;

  try {
    const res = await fetch(`${API_URL}/clientes/${idCliente}`, {
      method: "DELETE"
    });
    const data = await res.json();

    if (data.success) {
      alert(data.message);
      await cargarClientesBD();
    } else {
      alert(`⚠️ ${data.message}`);
    }
  } catch (error) {
    alert("Error de conexión al intentar eliminar el cliente.");
  }
}

// ============================================================================
// MÓDULO CRUD DE USUARIOS Y ROLES (Conectado a MySQL tablas 'usuario' y 'rol')
// ============================================================================

// 1. Estructura visual HTML del módulo de Usuarios y Roles
function renderizarModuloUsuarios() {
  return `
    <div class="space-y-8">

      <!-- SECCIÓN 1: GESTIÓN DE USUARIOS (CRUD COMPLETO) -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        <!-- Formulario Crear / Editar Usuario -->
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm h-fit">
          <div class="flex items-center justify-between mb-4">
            <h3 id="titulo-form-usuario" class="font-bold text-slate-900 text-base">Registrar Nuevo Usuario</h3>
            <button type="button" id="btn-cancelar-edicion" onclick="limpiarFormularioUsuario()" class="hidden text-xs text-slate-500 hover:text-slate-800 underline">
              Cancelar edición
            </button>
          </div>

          <form id="form-usuario" onsubmit="event.preventDefault(); guardarUsuario();" class="space-y-4">
            <input type="hidden" id="usuario-id" value="">

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Nombre completo</label>
              <input type="text" id="usuario-nombre" required placeholder="Ej: Laura Gómez" class="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-slate-50 outline-none focus:border-blue-600">
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Correo electrónico</label>
              <input type="email" id="usuario-correo" required placeholder="Ej: laura@timecalled.com" class="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-slate-50 outline-none focus:border-blue-600">
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">
                Contraseña <span id="ayuda-password" class="text-[11px] font-normal text-slate-400"></span>
              </label>
              <input type="password" id="usuario-password" required placeholder="Ingresa la contraseña" class="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-slate-50 outline-none focus:border-blue-600">
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Rol</label>
                <select id="usuario-rol" required class="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-slate-50 outline-none focus:border-blue-600">
                  <option value="">Cargando...</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Estado</label>
                <select id="usuario-estado" required class="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-slate-50 outline-none focus:border-blue-600">
                  <option value="Activo">Activo</option>
                  <option value="Inactivo">Inactivo</option>
                </select>
              </div>
            </div>

            <button type="submit" id="btn-guardar-usuario" class="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg transition-all shadow-sm">
              Guardar Usuario
            </button>
          </form>
        </div>

        <!-- Tabla de Usuarios Registrados en MySQL -->
        <div class="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h3 class="font-bold text-slate-900 text-base">Lista de Usuarios (Tabla: usuario)</h3>
              <p class="text-xs text-slate-500">Datos consultados directamente desde la base de datos MySQL</p>
            </div>
            <button onclick="cargarDatosUsuariosYRoles()" class="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all">
              <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
              <span>Actualizar</span>
            </button>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th class="p-3">ID</th>
                  <th class="p-3">Nombre</th>
                  <th class="p-3">Correo</th>
                  <th class="p-3">Rol</th>
                  <th class="p-3">Estado</th>
                  <th class="p-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody id="tabla-usuarios-body" class="divide-y divide-slate-100">
                <tr>
                  <td colspan="6" class="p-4 text-center text-slate-400">Cargando usuarios desde MySQL...</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- SECCIÓN 2: GESTIÓN DE ROLES (CRUD TABLA 'rol') -->
      <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4 border-b border-slate-100 pb-4">
          <div>
            <h3 class="font-bold text-slate-900 text-base">Roles del Sistema (Tabla: rol)</h3>
            <p class="text-xs text-slate-500">Administra los roles disponibles para asignar a los usuarios</p>
          </div>

          <form onsubmit="event.preventDefault(); guardarRol();" class="flex items-center gap-2">
            <input type="hidden" id="rol-id" value="">
            <input type="text" id="rol-nombre" required placeholder="Nombre del nuevo rol..." class="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-slate-50 outline-none focus:border-blue-600 w-56">
            <button type="submit" id="btn-guardar-rol" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg transition-all">
              Agregar Rol
            </button>
            <button type="button" id="btn-cancelar-rol" onclick="limpiarFormularioRol()" class="hidden px-3 py-2 bg-slate-200 text-slate-700 text-xs rounded-lg">
              Cancelar
            </button>
          </form>
        </div>

        <div id="lista-roles-contenedor" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <div class="text-xs text-slate-400">Cargando roles...</div>
        </div>
      </div>

    </div>
  `;
}

// 2. Consultar Usuarios y Roles al Backend Laravel
async function cargarDatosUsuariosYRoles() {
  try {
    const [resRoles, resUsuarios] = await Promise.all([
      fetch(`${API_URL}/roles`),
      fetch(`${API_URL}/usuarios`)
    ]);

    const dataRoles = await resRoles.json();
    const dataUsuarios = await resUsuarios.json();

    if (dataRoles.success) {
      listaRolesBD = dataRoles.roles || [];
      actualizarSelectRoles();
      pintarTarjetasRoles();
    }

    if (dataUsuarios.success) {
      listaUsuariosBD = dataUsuarios.usuarios || [];
      pintarTablaUsuarios();
    }

    lucide.createIcons();
  } catch (error) {
    console.error("Error al cargar usuarios y roles desde MySQL:", error);
  }
}

// 3. Llenar el <select> de roles con los datos reales de la tabla 'rol'
function actualizarSelectRoles() {
  const selectRol = document.getElementById("usuario-rol");
  if (!selectRol) return;

  if (listaRolesBD.length === 0) {
    selectRol.innerHTML = `<option value="">Sin roles en BD</option>`;
    return;
  }

  selectRol.innerHTML = listaRolesBD.map(r => `
    <option value="${r.id_rol}">${r.nombre_rol}</option>
  `).join("");
}

// 4. Pintar las filas de la tabla de usuarios
function pintarTablaUsuarios() {
  const tbody = document.getElementById("tabla-usuarios-body");
  if (!tbody) return;

  if (listaUsuariosBD.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="p-6 text-center text-slate-400">No hay usuarios registrados en la tabla 'usuario'.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = listaUsuariosBD.map(u => `
    <tr class="hover:bg-slate-50/80 transition-all">
      <td class="p-3 font-mono font-bold text-slate-600">#${u.id_usuario}</td>
      <td class="p-3 font-semibold text-slate-900">${u.nombre}</td>
      <td class="p-3 text-slate-600">${u.correo}</td>
      <td class="p-3">
        <span class="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium text-[11px] border border-blue-200">
          ${u.nombre_rol || 'Sin rol'}
        </span>
      </td>
      <td class="p-3">
        <span class="px-2.5 py-0.5 rounded-full font-semibold text-[10px] ${u.estado === 'Activo' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">
          ${u.estado}
        </span>
      </td>
      <td class="p-3 text-right space-x-1">
        <button onclick="prepararEdicionUsuario(${u.id_usuario})" class="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-md font-medium text-[11px] transition-all">
          Editar
        </button>
        <button onclick="eliminarUsuario(${u.id_usuario})" class="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-md font-medium text-[11px] transition-all">
          Eliminar
        </button>
      </td>
    </tr>
  `).join("");
}

// 5. Crear o Actualizar un Usuario (POST o PUT a /api/usuarios)
async function guardarUsuario() {
  const idUsuario = document.getElementById("usuario-id").value;
  const nombre = document.getElementById("usuario-nombre").value.trim();
  const correo = document.getElementById("usuario-correo").value.trim();
  const password = document.getElementById("usuario-password").value.trim();
  const idRol = document.getElementById("usuario-rol").value;
  const estado = document.getElementById("usuario-estado").value;

  const esEdicion = idUsuario !== "";
  const url = esEdicion ? `${API_URL}/usuarios/${idUsuario}` : `${API_URL}/usuarios`;
  const metodo = esEdicion ? "PUT" : "POST";

  try {
    const respuesta = await fetch(url, {
      method: metodo,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nombre: nombre,
        correo: correo,
        contraseña: password,
        id_rol: idRol,
        estado: estado
      })
    });

    const resultado = await respuesta.json();

    if (resultado.success) {
      alert(`✅ ${resultado.message}`);
      limpiarFormularioUsuario();
      await cargarDatosUsuariosYRoles();
    } else {
      alert(`⚠️ ${resultado.message}`);
    }
  } catch (error) {
    alert("❌ Error al comunicarse con el servidor Laravel.");
  }
}

// 6. Cargar los datos de un usuario en el formulario para editarlo
function prepararEdicionUsuario(idUsuario) {
  const usuario = listaUsuariosBD.find(u => u.id_usuario == idUsuario);
  if (!usuario) return;

  document.getElementById("usuario-id").value = usuario.id_usuario;
  document.getElementById("usuario-nombre").value = usuario.nombre;
  document.getElementById("usuario-correo").value = usuario.correo;
  document.getElementById("usuario-rol").value = usuario.id_rol;
  document.getElementById("usuario-estado").value = usuario.estado;

  // En edición la contraseña es opcional
  const inputPassword = document.getElementById("usuario-password");
  inputPassword.value = "";
  inputPassword.required = false;
  document.getElementById("ayuda-password").textContent = "(Opcional: déjala en blanco para no cambiarla)";

  document.getElementById("titulo-form-usuario").textContent = `Editar Usuario #${usuario.id_usuario}`;
  document.getElementById("btn-guardar-usuario").textContent = "Actualizar Usuario";
  document.getElementById("btn-cancelar-edicion").classList.remove("hidden");
}

// 7. Limpiar el formulario de usuario y volver a modo creación
function limpiarFormularioUsuario() {
  document.getElementById("usuario-id").value = "";
  document.getElementById("usuario-nombre").value = "";
  document.getElementById("usuario-correo").value = "";

  const inputPassword = document.getElementById("usuario-password");
  inputPassword.value = "";
  inputPassword.required = true;
  document.getElementById("ayuda-password").textContent = "";

  document.getElementById("usuario-estado").value = "Activo";
  document.getElementById("titulo-form-usuario").textContent = "Registrar Nuevo Usuario";
  document.getElementById("btn-guardar-usuario").textContent = "Guardar Usuario";
  document.getElementById("btn-cancelar-edicion").classList.add("hidden");
}

// 8. Eliminar un usuario de la base de datos (DELETE /api/usuarios/{id})
async function eliminarUsuario(idUsuario) {
  if (!confirm(`¿Estás seguro de que deseas eliminar al usuario #${idUsuario}?`)) {
    return;
  }

  try {
    const respuesta = await fetch(`${API_URL}/usuarios/${idUsuario}`, {
      method: "DELETE"
    });
    const resultado = await respuesta.json();

    if (resultado.success) {
      alert(`✅ ${resultado.message}`);
      await cargarDatosUsuariosYRoles();
    } else {
      alert(`⚠️ ${resultado.message}`);
    }
  } catch (error) {
    alert("❌ Error al intentar eliminar el usuario.");
  }
}

// 9. Pintar las tarjetas de roles y botones de editar/eliminar rol
function pintarTarjetasRoles() {
  const contenedor = document.getElementById("lista-roles-contenedor");
  if (!contenedor) return;

  if (listaRolesBD.length === 0) {
    contenedor.innerHTML = `<div class="text-xs text-slate-400">No hay roles registrados en la base de datos.</div>`;
    return;
  }

  contenedor.innerHTML = listaRolesBD.map(r => `
    <div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
      <div>
        <div class="text-[10px] font-mono text-slate-400">ID Rol: #${r.id_rol}</div>
        <div class="text-xs font-bold text-slate-800">${r.nombre_rol}</div>
      </div>
      <div class="flex items-center gap-1">
        <button onclick="prepararEdicionRol(${r.id_rol})" class="px-2 py-1 text-[11px] bg-white border border-slate-200 hover:bg-amber-50 text-amber-700 rounded-md font-medium">
          Editar
        </button>
        <button onclick="eliminarRol(${r.id_rol})" class="px-2 py-1 text-[11px] bg-white border border-slate-200 hover:bg-rose-50 text-rose-700 rounded-md font-medium">
          Borrar
        </button>
      </div>
    </div>
  `).join("");
}

// 10. Crear o Actualizar un Rol (POST o PUT a /api/roles)
async function guardarRol() {
  const idRol = document.getElementById("rol-id").value;
  const nombreRol = document.getElementById("rol-nombre").value.trim();

  const esEdicion = idRol !== "";
  const url = esEdicion ? `${API_URL}/roles/${idRol}` : `${API_URL}/roles`;
  const metodo = esEdicion ? "PUT" : "POST";

  try {
    const respuesta = await fetch(url, {
      method: metodo,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre_rol: nombreRol })
    });

    const resultado = await respuesta.json();

    if (resultado.success) {
      alert(`✅ ${resultado.message}`);
      limpiarFormularioRol();
      await cargarDatosUsuariosYRoles();
    } else {
      alert(`⚠️ ${resultado.message}`);
    }
  } catch (error) {
    alert("❌ Error al guardar el rol.");
  }
}

// 11. Preparar edición de un rol
function prepararEdicionRol(idRol) {
  const rol = listaRolesBD.find(r => r.id_rol == idRol);
  if (!rol) return;

  document.getElementById("rol-id").value = rol.id_rol;
  document.getElementById("rol-nombre").value = rol.nombre_rol;
  document.getElementById("btn-guardar-rol").textContent = "Actualizar Rol";
  document.getElementById("btn-cancelar-rol").classList.remove("hidden");
}

// 12. Limpiar formulario de rol
function limpiarFormularioRol() {
  document.getElementById("rol-id").value = "";
  document.getElementById("rol-nombre").value = "";
  document.getElementById("btn-guardar-rol").textContent = "Agregar Rol";
  document.getElementById("btn-cancelar-rol").classList.add("hidden");
}

// 13. Eliminar un rol (DELETE /api/roles/{id})
async function eliminarRol(idRol) {
  if (!confirm(`¿Deseas eliminar el rol #${idRol}?`)) return;

  try {
    const respuesta = await fetch(`${API_URL}/roles/${idRol}`, {
      method: "DELETE"
    });
    const resultado = await respuesta.json();

    if (resultado.success) {
      alert(`✅ ${resultado.message}`);
      await cargarDatosUsuariosYRoles();
    } else {
      alert(`⚠️ ${resultado.message}`);
    }
  } catch (error) {
    alert("❌ Error al eliminar el rol.");
  }
}

// Formato de temporizador
function formatTimer(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

// Iniciar Llamada
function answerCall(id) {
  const found = queueCalls.find(q => q.id === id);
  if (!found) return;

  currentClient = found;
  isCallActive = true;
  isCallHeld = false;
  isMuted = false;
  callTimerSeconds = 0;
  callStartTime = new Date();

  queueCalls = queueCalls.filter(q => q.id !== id);

  callTimerInterval = setInterval(() => {
    if (!isCallHeld) {
      callTimerSeconds++;
      const timerDisplay = document.getElementById("call-timer-display");
      if (timerDisplay) timerDisplay.textContent = formatTimer(callTimerSeconds);
    }
  }, 1000);

  switchModule("Llamada");
}

function toggleHoldCall() {
  isCallHeld = !isCallHeld;
  switchModule("Llamada");
}

function toggleMuteCall() {
  isMuted = !isMuted;
  switchModule("Llamada");
}

// ============================================================================
// CONEXIÓN ASÍNCRONA A MYSQL: GUARDAR ATENCIÓN / GESTIÓN (HU-001)
// ============================================================================
async function endCall() {
  clearInterval(callTimerInterval);
  callTimerInterval = null;

  const reasonEl = document.getElementById("typification-reason");
  const resultEl = document.getElementById("typification-result");

  const motivo_consulta = reasonEl ? reasonEl.value : (currentClient ? currentClient.reason : "Consulta General");
  const resultado_gestion = resultEl ? resultEl.value : "Resuelto";

  const callEndTime = new Date();

  try {
    // Petición POST para insertar en la tabla 'gestion' de MySQL
    const res = await fetch(`${API_URL}/gestion`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id_usuario: currentUser ? currentUser.id_usuario : 1,
        id_cliente: currentClient ? currentClient.id_cliente : 1,
        tiempo_espera: currentClient ? currentClient.wait : 0,
        motivo_consulta: motivo_consulta,
        resultado_gestion: resultado_gestion,
        fecha_inicio: callStartTime,
        fecha_fin: callEndTime
      })
    });

    const data = await res.json();
    if (data.success) {
      console.log(`✅ Gestión #${data.id_gestion} guardada exitosamente en MySQL tabla 'gestion'.`);
    }
  } catch (e) {
    console.warn("API de gestión offline, guardando en memoria local.");
  }

  isCallActive = false;
  isCallHeld = false;
  currentClient = null;

  switchModule("Llamada");
}
