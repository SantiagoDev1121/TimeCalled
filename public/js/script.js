// ============================================================================
// TimeCalled: navegación y módulos de la interfaz.
// ============================================================================

// URL Base de la API Backend en Laravel
const API_URL = "/api";

let usuarioActual = null;
let moduloActivo = "";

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

function mostrarValidacionDeFormulario(formulario, aviso) {
  formulario.addEventListener("invalid", evento => {
    if (formulario.querySelector(":invalid") !== evento.target) return;

    const etiqueta = evento.target.labels?.[0]?.firstChild?.textContent.trim();
    aviso.textContent = etiqueta ? `Revisa el campo «${etiqueta}».` : "Revisa los campos obligatorios.";
  }, true);
  formulario.addEventListener("input", () => { aviso.textContent = ""; });
}

function menuExportacion(recurso, filtros = new URLSearchParams()) {
  const formatos = { csv: "CSV", excel: "Excel", pdf: "PDF" };

  return `<details class="relative text-sm">
    <summary class="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700">Exportar</summary>
    <div class="absolute right-0 z-10 mt-1 w-52 space-y-1 rounded-lg border border-slate-200 bg-white p-2 shadow-md">
      ${Object.entries(formatos).map(([formato, etiqueta]) => {
        const parametros = new URLSearchParams(filtros);
        parametros.set("formato", formato);
        const enlace = `${API_URL}/${recurso}/exportar?${parametros}`;
        const ventana = formato === "pdf" ? 'target="_blank" rel="noopener"' : "";
        return `<a href="${escaparHtml(enlace)}" ${ventana} class="block rounded px-3 py-2 text-slate-700 hover:bg-blue-50">${etiqueta}</a>`;
      }).join("")}
    </div>
  </details>`;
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
  if (inicioLlamadaMenu !== null) pintarIndicadorLlamada();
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
  window.lucide?.createIcons();
}

// ============================================================================
// Inicio de sesión.
// ============================================================================
async function handleLoginSubmit() {
  const correo = document.getElementById("login-email").value;
  const contraseña = document.getElementById("login-password").value;
  const boton = document.getElementById("login-submit-btn");
  const avisoLimite = document.getElementById("aviso-limite-acceso");
  avisoLimite.textContent = "";

  try {
    boton.disabled = true;

    const respuesta = await solicitarApi(`${API_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ correo, contraseña })
    });
    const datos = await respuesta.json();

    if (respuesta.status === 429) {
      avisoLimite.textContent = datos.message;
      return;
    }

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
  document.getElementById("sidebar-user-avatar").textContent = obtenerIniciales(usuario.nombre);
  document.getElementById("sidebar-user-name").textContent = usuario.nombre;
  mostrarRutaActual();
  if (usuario.modulos.includes("Llamada") && moduloActivo !== "Llamada") {
    consultarAtencionPropia().catch(() => console.warn("No se pudo consultar la llamada activa."));
  }
}

// Iniciales de usuario para avatar
function obtenerIniciales(nombre) {
  const palabras = (nombre ?? "").trim().split(/\s+/).filter(Boolean);
  if (!palabras.length) return "US";

  const iniciales = palabras.length === 1 ? palabras[0].slice(0, 2) : palabras[0][0] + palabras[1][0];
  return iniciales.toUpperCase();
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
    <button type="button" onclick="switchModule('${mod}')" ${mod === "Llamada" ? "data-menu-llamada" : ""} class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all ${moduloActivo === mod ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-800'}">
      <i data-lucide="${iconMap[mod] || 'circle'}" class="w-4 h-4"></i>
      <span>${mod}</span>
      ${mod === "Llamada" ? '<span data-contador-llamada aria-hidden="true" hidden></span>' : ""}
    </button>
  `).join("");

  window.lucide?.createIcons();
  pintarIndicadorLlamada();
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
  } else if (mod === "Análisis") {
    const panel = document.createElement("section");
    panel.className = "rounded-2xl border border-slate-200 bg-white p-6";
    container.replaceChildren(panel);
    await mostrarHistorialLlamadas(panel);
  } else if (mod === "Notas" || mod === "Mis notas") {
    await abrirModuloNotas(container);
  } else if (mod === "Usuarios") {
    await abrirModuloUsuarios(container);
  } else if (mod === "Clientes") {
    const directorio = abrirModuloClientes(container);
    await Promise.all([directorio, id ? mostrarCasosCliente(id) : null]);
  } else if (mod === "Casos") {
    await abrirModuloCasos(container, id);
  } else {
    container.innerHTML = renderGenericModule(mod);
  }

  window.lucide?.createIcons();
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

function formatearFechaCaso(fecha) {
  return new Date(fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });
}

async function mostrarCasosCliente(idCliente) {
  const ficha = document.getElementById("casos-cliente");
  if (!ficha) return;

  ficha.dataset.cliente = idCliente;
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

// Formato de temporizador
function formatTimer(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}
