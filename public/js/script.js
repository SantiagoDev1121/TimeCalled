// ============================================================================
// TimeCalled - Controlador JavaScript Frontend
// Conexión Asíncrona (fetch API) a Servidor Node.js + MySQL (Base de Datos: time_called)
// ============================================================================

// URL Base de la API Backend
const API_URL = "/api";

// Estado Global de la Sesión de Usuario
let currentUser = null;
let currentRole = "Admin";
let activeModule = "Inicio";

// Estado de la Llamada Telefónica en Vivo
let isCallActive = false;
let isCallHeld = false;
let isMuted = false;
let callTimerSeconds = 0;
let callTimerInterval = null;
let currentClient = null;
let callStartTime = null;

// Matriz de Accesos por Rol
const ROLE_ACCESS = {
  "Admin": ["Inicio", "Perfil", "Usuarios", "Análisis", "Clientes", "Casos", "Llamada", "Chat", "Mis Notas", "Configuración"],
  "Supervisor": ["Inicio", "Perfil", "Análisis", "Clientes", "Casos", "Llamada", "Chat", "Mis Notas"],
  "Asesor de Soporte": ["Inicio", "Perfil", "Casos", "Llamada", "Chat", "Mis Notas"],
  "Analista de Datos": ["Inicio", "Perfil", "Análisis", "Clientes", "Mis Notas"]
};

// Datos Demo de Cola
let queueCalls = [
  { id: "Q-01", id_cliente: 1, client: "Roberto Peña", phone: "+57 300 123 4567", wait: 142, priority: "Alta", reason: "Falla de servicio de internet" },
  { id: "Q-02", id_cliente: 2, client: "Diana López", phone: "+57 315 987 6543", wait: 87, priority: "Media", reason: "Consulta de saldo y facturación" },
  { id: "Q-03", id_cliente: 3, client: "Camilo Orozco", phone: "+57 312 678 9012", wait: 34, priority: "Baja", reason: "Solicitud de cambio de plan" }
];

// Historial de Gestiones en Memoria
let callHistory = [];

// Inicialización
document.addEventListener("DOMContentLoaded", () => {
  setupRoleSelector();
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

// Selector de Rol Demo en Login
function setupRoleSelector() {
  const buttons = document.querySelectorAll("#role-buttons button");
  const emailInput = document.getElementById("login-email");
  const passwordInput = document.getElementById("login-password");

  // Credenciales demo por defecto según el rol seleccionado
  const demoEmails = {
    "Admin": "admin@timecalled.com",
    "Supervisor": "supervisor@timecalled.com",
    "Asesor de Soporte": "asesor@timecalled.com",
    "Analista de Datos": "analista@timecalled.com"
  };

  const demoPasswords = {
    "Admin": "admin123",
    "Supervisor": "super123",
    "Asesor de Soporte": "asesor123",
    "Analista de Datos": "analista123"
  };

  buttons.forEach(btn => {
    btn.addEventListener("click", () => {
      buttons.forEach(b => {
        b.className = "role-btn px-3 py-1 text-xs rounded-md font-medium transition-all bg-white text-slate-600 border border-slate-200";
      });
      btn.className = "role-btn active px-3 py-1 text-xs rounded-md font-medium transition-all bg-blue-600 text-white shadow-sm";
      currentRole = btn.getAttribute("data-role");
      
      if (emailInput && demoEmails[currentRole]) emailInput.value = demoEmails[currentRole];
      if (passwordInput && demoPasswords[currentRole]) passwordInput.value = demoPasswords[currentRole];
    });
  });
}

// ============================================================================
// CONEXIÓN ASÍNCRONA A MYSQL: AUTENTICACIÓN DE USUARIOS
// ============================================================================
async function handleLoginSubmit() {
  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;
  const submitBtn = document.getElementById("login-submit-btn");

  try {
    // Deshabilitar botón durante el proceso
    if (submitBtn) submitBtn.disabled = true;

    // Enviar solicitud POST al backend Express + MySQL
    const response = await fetch(`${API_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ correo: email, password: password, contrasena: password, "contraseña": password })
    });

    const data = await response.json();

    if (data.success) {
      // Guardar usuario autenticado
      currentUser = data.user;
      currentRole = data.user.nombre_rol || currentRole;

      // Ocultar login y mostrar loader
      document.getElementById("view-login").classList.add("hidden");
      document.getElementById("view-loader").classList.remove("hidden");

      setTimeout(() => {
        document.getElementById("view-loader").classList.add("hidden");
        document.getElementById("view-app").classList.remove("hidden");
        
        // Actualizar nombres en Sidebar
        document.getElementById("sidebar-role-name").textContent = currentUser.nombre_rol;
        document.getElementById("user-role-badge").textContent = currentUser.nombre_rol;
        
        const avatar = document.querySelector("#view-app .font-bold.text-sm");
        if (avatar) avatar.textContent = getInitials(currentUser.nombre);

        const nameEl = document.querySelector("#view-app .font-semibold.text-white");
        if (nameEl) nameEl.textContent = currentUser.nombre;

        renderSidebarNav();
        switchModule("Inicio");
      }, 1000);

    } else {
      alert(`⚠️ Error de Autenticación: ${data.message}`);
    }

  } catch (error) {
    console.warn("API Backend offline o sin responder, usando modo simulación local:", error);
    // Modo Fallback si la API no está corriendo
    currentUser = { id_usuario: 1, nombre: "Usuario Demo", correo: email, nombre_rol: currentRole };
    document.getElementById("view-login").classList.add("hidden");
    document.getElementById("view-loader").classList.remove("hidden");

    setTimeout(() => {
      document.getElementById("view-loader").classList.add("hidden");
      document.getElementById("view-app").classList.remove("hidden");
      renderSidebarNav();
      switchModule("Inicio");
    }, 1000);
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
