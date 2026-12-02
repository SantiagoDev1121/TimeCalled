// ============================================================================
// TimeCalled: navegación y módulos de la interfaz.
// ============================================================================

// URL Base de la API Backend en Laravel
const API_URL = "/api";

let usuarioActual = null;
let moduloActivo = "";

// Datos cargados desde la API para los formularios de edición.
let listaUsuariosBD = [];
let listaRolesBD = [];
let listaClientesBD = [];
let rolesPermitidos = [];

// Las plantillas usan innerHTML. Los valores de la API se insertan como texto.
function escaparHtml(valor) {
  return String(valor ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function solicitarApi(url, opciones = {}) {
  const token = document.querySelector('meta[name="csrf-token"]').content;

  return fetch(url, {
    ...opciones,
    headers: {
      Accept: "application/json",
      "X-CSRF-TOKEN": token,
      ...opciones.headers
    }
  });
}

async function consultarListado(recurso) {
  const respuesta = await solicitarApi(`${API_URL}/${recurso}`);
  const datos = await respuesta.json();

  if (!respuesta.ok || !datos.success) {
    throw new Error(`No se pudo cargar el listado de ${recurso}.`);
  }

  return datos;
}

async function consultarApi(recurso, metodo = "GET", datos = null) {
  const opciones = { method: metodo };
  if (datos !== null) {
    opciones.headers = { "Content-Type": "application/json" };
    opciones.body = JSON.stringify(datos);
  }

  const respuesta = await solicitarApi(`${API_URL}/${recurso}`, opciones);
  const contenido = await respuesta.json();
  if (!respuesta.ok) throw new Error(contenido.message || "No se pudo completar la solicitud.");
  return contenido;
}

function mostrarAvisoEnTabla(id, columnas, mensaje) {
  const cuerpo = document.getElementById(id);
  if (!cuerpo) return;

  cuerpo.innerHTML = `<tr><td colspan="${columnas}" class="p-4 text-center text-slate-500">${escaparHtml(mensaje)}</td></tr>`;
}

// Inicialización al cargar la página
document.addEventListener("DOMContentLoaded", () => {
  updateLiveClock();
  setInterval(updateLiveClock, 1000);
  recuperarSesion();
});

window.addEventListener("popstate", mostrarRutaActual);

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
// Inicio de sesión.
// ============================================================================
async function handleLoginSubmit() {
  const correo = document.getElementById("login-email").value;
  const contraseña = document.getElementById("login-password").value;
  const boton = document.getElementById("login-submit-btn");

  try {
    boton.disabled = true;

    const respuesta = await solicitarApi(`${API_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ correo, contraseña })
    });
    const datos = await respuesta.json();

    if (!respuesta.ok || !datos.success) {
      alert(datos.message || "No se pudo iniciar sesión.");
      return;
    }

    // Laravel renueva el token al iniciar sesión.
    document.querySelector('meta[name="csrf-token"]').content = datos.token_csrf;
    document.getElementById("login-password").value = "";
    document.getElementById("view-login").classList.add("hidden");
    document.getElementById("view-loader").classList.remove("hidden");
    await new Promise(resolver => setTimeout(resolver, 800));
    mostrarSesion(datos.user);
  } catch (error) {
    alert("No se pudo conectar con el servidor para iniciar sesión.");
  } finally {
    boton.disabled = false;
  }
}

async function recuperarSesion() {
  try {
    const respuesta = await solicitarApi(`${API_URL}/sesion`);
    if (!respuesta.ok || usuarioActual) return;

    const datos = await respuesta.json();
    if (datos.success) mostrarSesion(datos.user);
  } catch (error) {
    console.warn("No se pudo consultar la sesión.");
  }
}

function mostrarSesion(usuario) {
  usuarioActual = usuario;
  document.getElementById("view-login").classList.add("hidden");
  document.getElementById("view-loader").classList.add("hidden");
  document.getElementById("view-app").classList.remove("hidden");
  document.getElementById("sidebar-role-name").textContent = usuario.nombre_rol;
  document.getElementById("user-role-badge").textContent = usuario.nombre_rol;
  document.getElementById("sidebar-user-avatar").textContent = getInitials(usuario.nombre);
  document.getElementById("sidebar-user-name").textContent = usuario.nombre;
  mostrarRutaActual();
}

// Iniciales de usuario para avatar
function getInitials(name) {
  if (!name) return "US";
  const parts = name.trim().split(" ");
  return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();
}

// Cerrar sesión
async function handleLogout() {
  try {
    const respuesta = await solicitarApi(`${API_URL}/sesion/cerrar`, { method: "POST" });
    const datos = await respuesta.json();
    if (respuesta.ok && datos.success) {
      window.location.reload();
      return;
    }

    alert(datos.message || "No se pudo cerrar la sesión.");
  } catch (error) {
    alert("No se pudo conectar con el servidor para cerrar la sesión.");
  }
}

// Renderizar Menú de Navegación Lateral
function renderSidebarNav() {
  const nav = document.getElementById("sidebar-nav");
  const modulos = usuarioActual.modulos;

  const iconMap = {
    "Inicio": "home",
    "Perfil": "user",
    "Usuarios": "users",
    "Análisis": "bar-chart-3",
    "Clientes": "users-round",
    "Casos": "folder-kanban",
    "Llamada": "phone-call",
    "Chat": "message-square",
    "Mis notas": "notebook-pen",
    "Notas": "notebook-pen",
    "Configuración": "settings"
  };

  nav.innerHTML = modulos.map(mod => `
    <button onclick="switchModule('${mod}')" class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all ${moduloActivo === mod ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-800'}">
      <i data-lucide="${iconMap[mod] || 'circle'}" class="w-4 h-4"></i>
      <span>${mod}</span>
    </button>
  `).join("");

  lucide.createIcons();
}

function leerRutaDetalle(ruta) {
  if (ruta === "/casos") return { modulo: "Casos", id: null };

  const detalle = ruta.match(/^\/(clientes|casos)\/(\d+)\/?$/);
  if (!detalle) return null;

  return { modulo: detalle[1] === "clientes" ? "Clientes" : "Casos", id: detalle[2] };
}

function mostrarRutaActual() {
  if (!usuarioActual) return;

  const detalle = leerRutaDetalle(window.location.pathname);
  const modulo = detalle?.modulo ?? usuarioActual.modulos[0];
  return switchModule(modulo, detalle?.id ?? null, false);
}

function actualizarRutaDetalle(modulo, id) {
  const recurso = modulo === "Casos" ? "/casos" : (modulo === "Clientes" && id ? "/clientes" : "");
  const ruta = recurso && id ? `${recurso}/${id}` : recurso || "/";
  if (window.location.pathname !== ruta) window.history.pushState(null, "", ruta);
}

function seguirEnlaceDetalle(evento) {
  // Conserva el comportamiento del enlace al abrirlo en otra pestaña.
  if (evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;

  const detalle = leerRutaDetalle(evento.currentTarget.pathname);
  if (!detalle || !usuarioActual?.modulos.includes(detalle.modulo)) return;

  evento.preventDefault();
  if (detalle.modulo === "Clientes" && moduloActivo === "Clientes") {
    actualizarRutaDetalle(detalle.modulo, detalle.id);
    return mostrarCasosCliente(detalle.id);
  }

  return switchModule(detalle.modulo, detalle.id);
}

// Cambiar de módulo
async function switchModule(mod, id = null, actualizarRuta = true) {
  if (!usuarioActual?.modulos.includes(mod)) return;

  if (actualizarRuta) actualizarRutaDetalle(mod, id);
  moduloActivo = mod;
  renderSidebarNav();

  document.getElementById("current-module-title").textContent = mod;
  const subtitles = {
    "Inicio": "Resumen general de la operación telefónica en tiempo real",
    "Llamada": "Cola de llamadas y registro de la atención",
    "Análisis": "Historial de llamadas atendidas",
    "Casos": "Gestión y seguimiento de tickets de atención",
    "Clientes": "Directorio de clientes y ficha 360°",
    "Usuarios": "Administración de usuarios y asignación de roles",
    "Chat": "Canal de mensajería interna con supervisores y equipo",
    "Mis notas": "Bloc de notas personal de trabajo",
    "Notas": "Bloc de notas personal de trabajo",
    "Perfil": "Configuración de la cuenta personal",
    "Configuración": "Parámetros globales del sistema y telefonía"
  };
  document.getElementById("current-module-subtitle").textContent = subtitles[mod] || "";

  const container = document.getElementById("module-content");
  
  if (mod === "Inicio") {
    container.innerHTML = renderInicioModule();
    fetchDashboardData();
  } else if (mod === "Llamada") {
    await abrirModuloLlamada(container);
  } else if (mod === "Análisis" || mod === "Notas" || mod === "Mis notas") {
    const panel = document.createElement("section");
    panel.className = "rounded-2xl border border-slate-200 bg-white p-6";
    container.replaceChildren(panel);
    await mostrarHistorialLlamadas(panel, mod !== "Análisis", mod !== "Análisis");
  } else if (mod === "Usuarios") {
    container.innerHTML = renderizarModuloUsuarios();
    await cargarDatosUsuariosYRoles();
  } else if (mod === "Clientes") {
    container.innerHTML = renderizarModuloClientes();
    await Promise.all([cargarClientesBD(), id ? mostrarCasosCliente(id) : null]);
  } else if (mod === "Casos") {
    await abrirModuloCasos(container, id);
  } else {
    container.innerHTML = renderGenericModule(mod);
  }

  lucide.createIcons();
}

// Cargar las métricas disponibles para Inicio.
async function fetchDashboardData() {
  try {
    const respuesta = await solicitarApi(`${API_URL}/dashboard`);
    const datos = await respuesta.json();
    if (!respuesta.ok || !datos.success || !datos.metrics) {
      throw new Error("Las métricas no están disponibles.");
    }

    const { total_llamadas, tmo_promedio, atenciones_recientes, llamadas_en_cola } = datos.metrics;
    const total = document.getElementById("kpi-total-calls");
    if (total) total.textContent = total_llamadas || 0;

    const promedio = document.getElementById("kpi-tmo");
    if (promedio) promedio.textContent = formatTimer(tmo_promedio || 0);

    const enCola = document.getElementById("kpi-en-cola");
    if (enCola) enCola.textContent = llamadas_en_cola ?? 0;

    const historial = document.getElementById("history-table-body");
    if (!historial) return;
    if (!atenciones_recientes?.length) {
      mostrarAvisoEnTabla("history-table-body", 5, "No hay atenciones registradas.");
      return;
    }

    historial.innerHTML = atenciones_recientes.map(atencion => `
      <tr class="hover:bg-slate-50/50">
        <td class="p-3 font-mono font-bold text-blue-600">GEST-${escaparHtml(atencion.id_gestion)}</td>
        <td class="p-3 font-medium text-slate-900">${escaparHtml(atencion.nombre_cliente || "Cliente general")}</td>
        <td class="p-3 font-mono">${formatTimer(atencion.tiempo_espera || 0)}</td>
        <td class="p-3 text-slate-500">${new Date(atencion.fecha_inicio).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td>
        <td class="p-3"><span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold text-[10px]">${escaparHtml(atencion.resultado_gestion || "Resuelto")}</span></td>
      </tr>
    `).join("");
  } catch (error) {
    mostrarAvisoEnTabla("history-table-body", 5, "No se pudieron cargar las métricas y las atenciones recientes.");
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
            <div class="text-xs text-slate-500 font-medium">Gestiones anteriores</div>
            <div class="text-2xl font-extrabold text-slate-900" id="kpi-total-calls">—</div>
          </div>
        </div>

        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div class="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <i data-lucide="clock" class="w-6 h-6"></i>
          </div>
          <div>
            <div class="text-xs text-slate-500 font-medium">TMO Promedio</div>
            <div class="text-2xl font-extrabold text-emerald-600" id="kpi-tmo">—</div>
          </div>
        </div>

        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div class="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
            <i data-lucide="hourglass" class="w-6 h-6"></i>
          </div>
          <div>
            <div class="text-xs text-slate-500 font-medium">Llamadas en cola</div>
            <div class="text-2xl font-extrabold text-amber-600" id="kpi-en-cola">—</div>
          </div>
        </div>

        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div class="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
            <i data-lucide="check-circle-2" class="w-6 h-6"></i>
          </div>
          <div>
            <div class="text-xs text-slate-500 font-medium">Nivel de Servicio</div>
            <div class="text-2xl font-extrabold text-purple-600">—</div>
          </div>
        </div>
      </div>

      <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <h3 class="font-bold text-slate-900 text-lg mb-4">Atenciones recientes</h3>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <th class="p-3">Código Gestión</th>
                <th class="p-3">Cliente</th>
                <th class="p-3">Tiempo de espera</th>
                <th class="p-3">Hora</th>
                <th class="p-3">Resultado</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100" id="history-table-body">
              <tr><td colspan="5" class="p-4 text-center text-slate-500">Cargando atenciones...</td></tr>
            </tbody>
          </table>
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
      <h3 class="text-2xl font-bold text-slate-900">Módulo ${escaparHtml(title)}</h3>
      <p class="text-slate-500 text-sm max-w-md mx-auto">Este módulo está pendiente de implementación.</p>
    </div>
  `;
}

// ============================================================================
// Gestión de clientes.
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

        <!-- Directorio de clientes -->
        <div class="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h3 class="font-bold text-slate-900 text-base">Directorio de Clientes</h3>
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
                  <td colspan="5" class="p-4 text-center text-slate-400">Cargando clientes...</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

      </div>
      <section id="casos-cliente" class="rounded-2xl border border-slate-200 bg-white p-6" aria-live="polite" tabindex="-1">
        <h3 class="font-bold text-slate-900">Casos</h3>
        <p class="mt-2 text-sm text-slate-500">Selecciona «Ver casos» en el directorio.</p>
      </section>
    </div>
  `;
}

async function cargarClientesBD() {
  try {
    const datos = await consultarListado("clientes");
    listaClientesBD = datos.clientes;
    pintarTablaClientes();
    lucide.createIcons();
  } catch (error) {
    mostrarAvisoEnTabla("tabla-clientes-body", 5, "No se pudieron cargar los clientes.");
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
      <td class="p-3 font-mono text-slate-500">#${escaparHtml(c.id_cliente)}</td>
      <td class="p-3 font-mono text-slate-700">${escaparHtml(c.identificacion)}</td>
      <td class="p-3 font-semibold text-slate-900">${escaparHtml(c.nombre)}</td>
      <td class="p-3 font-mono text-slate-600">${escaparHtml(c.telefono_contacto)}</td>
      <td class="p-3 text-right space-x-1">
        <a href="/clientes/${encodeURIComponent(c.id_cliente)}" onclick="seguirEnlaceDetalle(event)" class="inline-block rounded bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100">
          Ver casos
        </a>
        <button onclick="prepararEdicionCliente(${Number(c.id_cliente)})" class="px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 font-medium text-[11px] transition-all">
          Editar
        </button>
        <button onclick="eliminarCliente(${Number(c.id_cliente)})" class="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium text-[11px] transition-all">
          Eliminar
        </button>
      </td>
    </tr>
  `).join("");
}

function formatearFechaCaso(fecha) {
  return new Date(fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });
}

async function mostrarCasosCliente(idCliente) {
  const ficha = document.getElementById("casos-cliente");
  if (!ficha) return;

  ficha.innerHTML = '<h3 class="font-bold text-slate-900">Casos</h3><div class="mt-3 text-sm text-slate-600">Cargando casos...</div>';
  // Cada consulta actualiza su propio bloque aunque se seleccione otro cliente.
  const contenido = ficha.lastElementChild;
  ficha.focus({ preventScroll: true });
  ficha.scrollIntoView({ block: "nearest" });

  try {
    const respuesta = await solicitarApi(`${API_URL}/clientes/${idCliente}`);
    const datos = await respuesta.json();
    if (!respuesta.ok) {
      contenido.textContent = datos.message || "No se pudieron cargar los casos.";
      return;
    }

    const cliente = datos.cliente;
    contenido.innerHTML = `<p class="mb-3 font-medium">${escaparHtml(cliente.nombre)}</p>`;
    if (!cliente.casos.length) {
      contenido.insertAdjacentHTML("beforeend", "<p>Este cliente aún no tiene casos asociados.</p>");
      return;
    }

    contenido.insertAdjacentHTML("beforeend", `
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-slate-200 text-slate-500">
            <tr><th class="p-2">Número</th><th class="p-2">Estado</th><th class="p-2">Fecha</th><th class="p-2">Asunto</th></tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${cliente.casos.map(caso => `
              <tr>
                <td class="p-2">
                  <a href="/casos/${encodeURIComponent(caso.id_caso)}" onclick="seguirEnlaceDetalle(event)" class="font-semibold text-blue-700 hover:underline">
                    ${escaparHtml(caso.numero_caso)}
                  </a>
                </td>
                <td class="p-2">${escaparHtml(etiquetaEstadoCaso(caso.estado))}</td>
                <td class="p-2">${formatearFechaCaso(caso.fecha_creacion)}</td>
                <td class="p-2">${escaparHtml(caso.asunto)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `);
  } catch (error) {
    contenido.textContent = "No se pudieron cargar los casos.";
  }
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
    const res = await solicitarApi(url, {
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
    const res = await solicitarApi(`${API_URL}/clientes/${idCliente}`, {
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
// Gestión de usuarios y roles.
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

        <!-- Listado de usuarios -->
        <div class="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h3 class="font-bold text-slate-900 text-base">Lista de usuarios</h3>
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
                  <td colspan="6" class="p-4 text-center text-slate-400">Cargando usuarios...</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Gestión de roles -->
      <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4 border-b border-slate-100 pb-4">
          <div>
            <h3 class="font-bold text-slate-900 text-base">Roles del sistema</h3>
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

async function cargarDatosUsuariosYRoles() {
  // Cada listado se actualiza aunque el otro falle.
  const [roles, usuarios] = await Promise.allSettled([
    consultarListado("roles"),
    consultarListado("usuarios")
  ]);

  if (roles.status === "fulfilled") {
    listaRolesBD = roles.value.roles;
    rolesPermitidos = roles.value.roles_permitidos;
    actualizarSelectRoles();
    pintarTarjetasRoles();
  } else {
    listaRolesBD = [];
    rolesPermitidos = [];
    actualizarSelectRoles("Roles no disponibles");
    const contenedor = document.getElementById("lista-roles-contenedor");
    if (contenedor) contenedor.textContent = "No se pudieron cargar los roles.";
  }

  if (usuarios.status === "fulfilled") {
    listaUsuariosBD = usuarios.value.usuarios;
    pintarTablaUsuarios();
  } else {
    mostrarAvisoEnTabla("tabla-usuarios-body", 6, "No se pudieron cargar los usuarios.");
  }

  lucide.createIcons();
}

function actualizarSelectRoles(aviso = "No hay roles disponibles") {
  const selectRol = document.getElementById("usuario-rol");
  if (!selectRol) return;

  const rolesAsignables = listaRolesBD.filter(rol => rolesPermitidos.includes(rol.nombre_rol));
  if (rolesAsignables.length === 0) {
    selectRol.innerHTML = `<option value="">${escaparHtml(aviso)}</option>`;
    return;
  }

  selectRol.innerHTML = rolesAsignables.map(r => `
    <option value="${escaparHtml(r.id_rol)}">${escaparHtml(r.nombre_rol)}</option>
  `).join("");
}

// 4. Pintar las filas de la tabla de usuarios
function pintarTablaUsuarios() {
  const tbody = document.getElementById("tabla-usuarios-body");
  if (!tbody) return;

  if (listaUsuariosBD.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="p-6 text-center text-slate-400">No hay usuarios registrados.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = listaUsuariosBD.map(u => `
    <tr class="hover:bg-slate-50/80 transition-all">
      <td class="p-3 font-mono font-bold text-slate-600">#${escaparHtml(u.id_usuario)}</td>
      <td class="p-3 font-semibold text-slate-900">${escaparHtml(u.nombre)}</td>
      <td class="p-3 text-slate-600">${escaparHtml(u.correo)}</td>
      <td class="p-3">
        <span class="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium text-[11px] border border-blue-200">
          ${escaparHtml(u.nombre_rol || "Sin rol")}
        </span>
      </td>
      <td class="p-3">
        <span class="px-2.5 py-0.5 rounded-full font-semibold text-[10px] ${u.estado === 'Activo' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">
          ${escaparHtml(u.estado)}
        </span>
      </td>
      <td class="p-3 text-right space-x-1">
        <button onclick="prepararEdicionUsuario(${Number(u.id_usuario)})" class="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-md font-medium text-[11px] transition-all">
          Editar
        </button>
        <button onclick="eliminarUsuario(${Number(u.id_usuario)})" class="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-md font-medium text-[11px] transition-all">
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
    const respuesta = await solicitarApi(url, {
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
    const respuesta = await solicitarApi(`${API_URL}/usuarios/${idUsuario}`, {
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
        <div class="text-[10px] font-mono text-slate-400">ID Rol: #${escaparHtml(r.id_rol)}</div>
        <div class="text-xs font-bold text-slate-800">${escaparHtml(r.nombre_rol)}</div>
      </div>
      <div class="flex items-center gap-1">
        <button onclick="prepararEdicionRol(${Number(r.id_rol)})" class="px-2 py-1 text-[11px] bg-white border border-slate-200 hover:bg-amber-50 text-amber-700 rounded-md font-medium">
          Editar
        </button>
        <button onclick="eliminarRol(${Number(r.id_rol)})" class="px-2 py-1 text-[11px] bg-white border border-slate-200 hover:bg-rose-50 text-rose-700 rounded-md font-medium">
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
    const respuesta = await solicitarApi(url, {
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
    const respuesta = await solicitarApi(`${API_URL}/roles/${idRol}`, {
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
