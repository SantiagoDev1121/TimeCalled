const estiloPanelLlamada = "space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm";
const estiloBotonLlamada = "rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50";
const estiloSecundarioLlamada = "rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50";

let inicioLlamadaMenu = null;
let versionLlamadaMenu = 0;

function formatearTiempoTranscurrido(inicio) {
  return formatTimer(Math.max(0, Math.floor((Date.now() - inicio) / 1000)));
}

function pintarIndicadorLlamada() {
  const boton = document.querySelector("[data-menu-llamada]");
  if (!boton) return;

  const contador = boton.querySelector("[data-contador-llamada]");
  const activa = Number.isFinite(inicioLlamadaMenu);
  boton.toggleAttribute("data-llamada-activa", activa);
  boton.setAttribute("aria-label", activa ? "Llamada activa" : "Llamada");
  contador.hidden = !activa;
  contador.textContent = activa
    ? formatearTiempoTranscurrido(inicioLlamadaMenu)
    : "";
}

function fijarLlamadaMenu(llamada) {
  versionLlamadaMenu++;
  inicioLlamadaMenu = llamada?.fecha_inicio ? Date.parse(llamada.fecha_inicio) : null;
  pintarIndicadorLlamada();
}

async function consultarAtencionPropia() {
  const version = ++versionLlamadaMenu;
  const datos = await consultarApi("llamadas?estado=en_curso&propias=1");
  // Una respuesta anterior no debe sobrescribir un cambio de estado más reciente.
  if (version === versionLlamadaMenu) fijarLlamadaMenu(datos.llamadas[0] ?? null);
  return datos;
}

function usarFormularioLlamada(formulario, guardar, aviso = formulario.querySelector("[role=status]")) {
  mostrarValidacionDeFormulario(formulario, aviso);
  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    const boton = evento.submitter;
    if (boton) boton.disabled = true;
    aviso.textContent = "";
    try {
      await guardar(Object.fromEntries(new FormData(formulario)), aviso);
    } catch (error) {
      aviso.textContent = error.message;
    } finally {
      if (boton) boton.disabled = false;
    }
  });
}

async function abrirModuloLlamada(contenedor) {
  const modulo = document.createElement("div");
  modulo.className = "llamada-modulo";
  modulo.innerHTML = `
    <section class="${estiloPanelLlamada}" data-atencion></section>
    <section class="${estiloPanelLlamada} self-start">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-bold">Cola de llamadas</h3>
        <button type="button" class="${estiloSecundarioLlamada}" data-actualizar>Actualizar</button>
      </div>
      <div data-cola class="space-y-3" aria-live="polite"></div>
    </section>
    <section class="${estiloPanelLlamada} llamada-historial">
      <button type="button" class="${estiloSecundarioLlamada}" data-historial>Ver mi historial</button>
      <div data-lista-historial></div>
    </section>`;
  contenedor.replaceChildren(modulo);
  const cola = modulo.querySelector("[data-cola]");
  const atencion = modulo.querySelector("[data-atencion]");
  let activa = null;
  let ultimaCola = 0;

  async function cargarCola() {
    const numeroConsulta = ++ultimaCola;
    cola.textContent = "Cargando cola...";
    try {
      const { llamadas } = await consultarApi("llamadas/cola");
      if (numeroConsulta !== ultimaCola) return;
      if (!llamadas.length) {
        cola.textContent = "No hay llamadas en espera.";
        return;
      }

      cola.innerHTML = `<p class="text-slate-600">${llamadas.length} en espera</p>`
        + llamadas.map(llamada => `
          <article class="space-y-2 rounded-xl border border-slate-200 p-3">
            <p class="font-semibold">${escaparHtml(llamada.cliente?.nombre ?? "Cliente no registrado")}</p>
            <p>${escaparHtml(llamada.telefono)} · Ingreso ${formatearFechaCaso(llamada.fecha_ingreso_cola)}</p>
            ${llamada.cliente ? `<p class="text-xs text-slate-600">Documento ${escaparHtml(llamada.cliente.identificacion)}
              · Contacto ${escaparHtml(llamada.cliente.telefono_contacto)}</p>` : ""}
            <button type="button" class="${estiloBotonLlamada}" data-atender="${llamada.id}" ${activa ? "disabled" : ""}>Atender</button>
          </article>`).join("") + '<p data-aviso-cola role="status" class="text-rose-700"></p>';
    } catch (error) {
      if (numeroConsulta === ultimaCola) cola.textContent = error.message;
    }
  }

  async function cargarAtencion() {
    atencion.textContent = "Consultando atención...";
    try {
      const { llamadas, resultados } = await consultarAtencionPropia();
      activa = llamadas[0] ?? null;
      modulo.classList.toggle("llamada-modulo-activo", Boolean(activa));
      if (!activa) {
        atencion.innerHTML = '<h3 class="font-bold">Atención</h3><p>Selecciona una llamada de la cola para empezar.</p>';
        return;
      }
      mostrarLlamadaActiva(atencion, activa, resultados, async () => {
        await cargarAtencion();
        await cargarCola();
        const historial = modulo.querySelector("[data-lista-historial]");
        if (historial.hasChildNodes()) await mostrarHistorialLlamadas(historial, true);
      });
    } catch (error) {
      atencion.textContent = error.message;
    }
  }

  modulo.querySelector("[data-actualizar]").addEventListener("click", cargarCola);
  modulo.querySelector("[data-historial]").addEventListener("click", () =>
    mostrarHistorialLlamadas(modulo.querySelector("[data-lista-historial]"), true));
  cola.addEventListener("click", async evento => {
    const boton = evento.target.closest("[data-atender]");
    if (!boton || activa) return;
    for (const accion of cola.querySelectorAll("[data-atender]")) accion.disabled = true;
    let aviso = "";
    try {
      const { llamada } = await consultarApi(`llamadas/${boton.dataset.atender}/atender`, "POST");
      fijarLlamadaMenu(llamada);
    } catch (error) {
      aviso = error.message;
    }
    await cargarAtencion();
    await cargarCola();
    if (aviso) {
      const mensaje = document.createElement("p");
      mensaje.className = "text-rose-700";
      mensaje.setAttribute("role", "status");
      mensaje.textContent = aviso;
      cola.prepend(mensaje);
    }
  });

  await cargarAtencion();
  await cargarCola();
}

function botonCircularLlamada(accion, icono, etiqueta, atributos = "") {
  return `<button type="button" class="llamada-control" data-${accion} ${atributos}>
    <span class="llamada-control-icono" aria-hidden="true"><i data-lucide="${icono}"></i></span>
    <span data-etiqueta>${etiqueta}</span>
  </button>`;
}

function mostrarLlamadaActiva(panel, llamada, resultados, alFinalizar) {
  panel.innerHTML = `
    <section class="llamada-activa" aria-label="Llamada en curso">
      <div class="llamada-escenario">
        <header class="llamada-barra-superior">
          <div>
            <span class="llamada-estado" data-estado>En llamada</span>
            <h3 class="llamada-nombre" data-participante></h3>
            <p class="llamada-meta">Llamada ${llamada.id} · Espera ${formatTimer(llamada.tiempo_espera_segundos ?? 0)}</p>
          </div>
          <div class="llamada-tiempo">
            <span>Duración</span>
            <p data-reloj aria-label="Tiempo transcurrido"></p>
          </div>
        </header>
        <div class="llamada-participante">
          <div class="llamada-avatar" aria-hidden="true">
            <span data-iniciales hidden></span>
            <span data-avatar-icono><i data-lucide="user-round"></i></span>
          </div>
          <p data-contacto></p>
        </div>
        <div class="llamada-controles" aria-label="Controles de llamada">
          ${botonCircularLlamada("silencio", "mic-off", "Silenciar", 'aria-pressed="false"')}
          ${botonCircularLlamada("pausa", "pause", "Pausar", 'aria-pressed="false"')}
          ${botonCircularLlamada("ver-notas", "notebook-pen", "Notas", 'aria-controls="notas-atencion" aria-expanded="false"')}
          ${botonCircularLlamada("ver-caso", "folder-open", "Caso", 'aria-controls="ficha-atencion"')}
          <button type="button" class="llamada-finalizar" data-ver-cierre aria-controls="cierre-atencion" aria-expanded="false">
            <i data-lucide="phone-off" aria-hidden="true"></i> Finalizar llamada
          </button>
        </div>
      </div>
      <div class="llamada-paneles">
        <section data-ficha id="ficha-atencion" class="llamada-tarjeta" tabindex="-1" aria-label="Datos del cliente y casos"></section>
        <form class="llamada-registro">
          <section id="notas-atencion" class="llamada-tarjeta" hidden>
            <h4>Notas de la atención</h4>
            <label>Observaciones
              <textarea name="observaciones" maxlength="10000" rows="4" class="${estiloCampoCaso}" placeholder="Escribe lo acordado con el cliente…">${escaparHtml(llamada.observaciones)}</textarea>
            </label>
            <button type="button" data-notas class="${estiloBotonLlamada}">Guardar notas</button>
            <p data-aviso-notas role="status" class="llamada-aviso"></p>
          </section>
          <section id="cierre-atencion" class="llamada-tarjeta" hidden>
            <h4>Cerrar atención</h4>
            <label>Resultado
              <select name="resultado" required class="${estiloCampoCaso}">${opcionesSelector(resultados, null, "Selecciona un resultado")}</select>
            </label>
            <button type="submit" class="llamada-finalizar">Confirmar y finalizar</button>
            <p role="status" class="llamada-aviso"></p>
          </section>
        </form>
      </div>
    </section>`;
  const reloj = panel.querySelector("[data-reloj]");
  const pausa = panel.querySelector("[data-pausa]");
  const inicio = Date.parse(llamada.fecha_inicio);
  const actualizarReloj = () => {
    if (pausa.getAttribute("aria-pressed") === "true") return;
    reloj.textContent = formatearTiempoTranscurrido(inicio);
  };
  actualizarReloj();
  const intervalo = setInterval(() => {
    if (reloj.isConnected) actualizarReloj();
    else clearInterval(intervalo);
  }, 1000);
  for (const [selector, accion, inversa] of [
    ["[data-pausa]", "Pausar", "Reanudar"], ["[data-silencio]", "Silenciar", "Activar micrófono"]
  ]) {
    panel.querySelector(selector).addEventListener("click", evento => {
      const boton = evento.currentTarget;
      const activo = boton.getAttribute("aria-pressed") !== "true";
      boton.setAttribute("aria-pressed", String(activo));
      boton.querySelector("[data-etiqueta]").textContent = activo ? inversa : accion;
      if (boton === pausa) {
        const estado = panel.querySelector("[data-estado]");
        estado.textContent = activo ? "En espera" : "En llamada";
        estado.classList.toggle("llamada-estado-pausada", activo);
        actualizarReloj();
      }
    });
  }

  const formulario = panel.querySelector(".llamada-registro");
  const ficha = panel.querySelector("[data-ficha]");
  const notas = formulario.querySelector("#notas-atencion");
  const cierre = formulario.querySelector("#cierre-atencion");
  panel.querySelector("[data-ver-notas]").addEventListener("click", evento => {
    notas.hidden = !notas.hidden;
    evento.currentTarget.setAttribute("aria-expanded", String(!notas.hidden));
    if (!notas.hidden) formulario.elements.observaciones.focus();
  });
  panel.querySelector("[data-ver-caso]").addEventListener("click", () => ficha.focus());
  panel.querySelector("[data-ver-cierre]").addEventListener("click", evento => {
    cierre.hidden = false;
    evento.currentTarget.setAttribute("aria-expanded", "true");
    formulario.elements.resultado.focus();
  });
  formulario.querySelector("[data-notas]").addEventListener("click", async evento => {
    const boton = evento.currentTarget;
    const aviso = formulario.querySelector("[data-aviso-notas]");
    boton.disabled = true;
    try {
      const datos = { observaciones: formulario.elements.observaciones.value };
      const respuesta = await consultarApi(`llamadas/${llamada.id}/notas`, "PUT", datos);
      aviso.textContent = respuesta.message;
    } catch (error) {
      aviso.textContent = error.message;
    } finally {
      boton.disabled = false;
    }
  });
  usarFormularioLlamada(formulario, async datos => {
    await consultarApi(`llamadas/${llamada.id}/finalizar`, "POST", datos);
    fijarLlamadaMenu(null);
    await alFinalizar();
  }, cierre.querySelector("[role=status]"));
  function actualizarParticipante(cliente) {
    panel.querySelector("[data-participante]").textContent = cliente?.nombre ?? llamada.telefono;
    panel.querySelector("[data-contacto]").textContent = cliente ? llamada.telefono : "Cliente no registrado";
    const iniciales = panel.querySelector("[data-iniciales]");
    iniciales.hidden = !cliente;
    iniciales.textContent = cliente ? obtenerIniciales(cliente.nombre) : "";
    panel.querySelector("[data-avatar-icono]").hidden = Boolean(cliente);
  }

  actualizarParticipante(llamada.cliente);
  window.lucide?.createIcons();
  cargarFichaLlamada(ficha, llamada.id, actualizarParticipante);
}

async function cargarFichaLlamada(panel, id, actualizarParticipante) {
  panel.textContent = "Cargando ficha del cliente...";
  try {
    const { llamada } = await consultarApi(`llamadas/${id}`);
    const recargar = () => cargarFichaLlamada(panel, id, actualizarParticipante);
    if (!llamada.cliente_id) {
      actualizarParticipante(null);
      await mostrarClienteDesconocido(panel, llamada, recargar);
      return;
    }
    const { cliente } = await consultarApi(`clientes/${llamada.cliente_id}`);
    actualizarParticipante(cliente);
    mostrarClienteEnLlamada(panel, llamada, cliente, recargar);
  } catch (error) {
    panel.textContent = error.message;
  }
}

function formularioClienteEnLlamada(contenedor, cliente, telefono, alGuardar) {
  contenedor.innerHTML = `
    <form class="llamada-formulario">
      <h5>${cliente ? "Editar datos de contacto" : "Registrar cliente"}</h5>
      <label class="llamada-campo-completo">Nombre completo<input required maxlength="255" name="nombre" class="${estiloCampoCaso}" value="${escaparHtml(cliente?.nombre)}"></label>
      <label>Documento<input required maxlength="80" name="identificacion" class="${estiloCampoCaso}" value="${escaparHtml(cliente?.identificacion)}"></label>
      <label>Teléfono de contacto<input type="tel" required maxlength="50" name="telefono_contacto" class="${estiloCampoCaso}" value="${escaparHtml(cliente?.telefono_contacto ?? telefono)}"></label>
      <div class="llamada-campo-completo"><button class="${estiloBotonLlamada}">Guardar cliente</button></div>
      <p role="status" class="llamada-aviso llamada-campo-completo"></p>
    </form>`;
  usarFormularioLlamada(contenedor.querySelector("form"), async datos => {
    const respuesta = await consultarApi(
      cliente ? `clientes/${cliente.id_cliente}` : "clientes", cliente ? "PUT" : "POST", datos
    );
    await alGuardar(respuesta.id_cliente);
  });
}

async function mostrarClienteDesconocido(panel, llamada, recargar) {
  const { clientes } = await consultarApi("clientes");
  panel.innerHTML = `
    <h4>Cliente no registrado</h4>
    <form class="llamada-formulario">
      <label class="llamada-campo-completo">Vincular a un cliente existente<select required name="cliente_id" class="${estiloCampoCaso}">${opcionesSelector(
        Object.fromEntries(clientes.map(cliente => [cliente.id_cliente, `${cliente.nombre} · ${cliente.identificacion}`])),
        null, "Selecciona un cliente"
      )}</select></label>
      <div class="llamada-campo-completo"><button class="${estiloSecundarioLlamada}">Vincular cliente</button></div>
      <p role="status" class="llamada-aviso llamada-campo-completo"></p>
    </form>
    <details><summary class="cursor-pointer font-semibold text-blue-700">Registrar un cliente nuevo</summary><div data-registrar class="mt-3"></div></details>`;
  const vincular = async clienteId => {
    await consultarApi(`llamadas/${llamada.id}/cliente`, "PUT", { cliente_id: clienteId });
    await recargar();
  };
  usarFormularioLlamada(panel.querySelector("form"), datos => vincular(datos.cliente_id));
  formularioClienteEnLlamada(panel.querySelector("[data-registrar]"), null, llamada.telefono, vincular);
}

function mostrarClienteEnLlamada(panel, llamada, cliente, recargar) {
  panel.innerHTML = `
    <h4>${escaparHtml(cliente.nombre)}</h4>
    <dl class="llamada-datos">
      <div><dt>Documento</dt><dd>${escaparHtml(cliente.identificacion)}</dd></div>
      <div><dt>Teléfono de contacto</dt><dd>${escaparHtml(cliente.telefono_contacto)}</dd></div>
    </dl>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="${estiloSecundarioLlamada}" data-editar-cliente>Editar cliente</button>
      <button type="button" class="${estiloBotonLlamada}" data-nuevo-caso>Crear caso</button>
      ${llamada.caso ? `<button type="button" class="${estiloSecundarioLlamada}" data-editar-caso>Gestionar ${escaparHtml(llamada.caso.numero_caso)}</button>` : ""}
    </div>
    <div data-editor></div>
    <h5>Historial de casos</h5>
    ${cliente.casos.length ? `<ul class="llamada-lista-casos">${cliente.casos.map(caso => `
      <li>${enlaceCaso(caso)} <span>${escaparHtml(caso.asunto)}</span> <small>${escaparHtml(etiquetaEstadoCaso(caso.estado))}</small></li>`).join("")}</ul>
      <form class="llamada-formulario">
        <label class="llamada-campo-completo">Caso gestionado<select name="caso_id" required class="${estiloCampoCaso}">${opcionesSelector(
          Object.fromEntries(cliente.casos.map(caso => [caso.id_caso, `${caso.numero_caso} · ${caso.asunto}`])),
          llamada.caso_id, "Selecciona un caso"
        )}</select></label>
        <div class="llamada-campo-completo"><button class="${estiloSecundarioLlamada}">Vincular caso</button></div>
        <p role="status" class="llamada-aviso llamada-campo-completo"></p>
      </form>` : "<p>Este cliente aún no tiene casos.</p>"}`;

  const editor = panel.querySelector("[data-editor]");
  panel.querySelector("[data-editar-cliente]").addEventListener("click", () =>
    formularioClienteEnLlamada(editor, cliente, llamada.telefono, recargar));
  panel.querySelector("[data-nuevo-caso]").addEventListener("click", () =>
    mostrarFormularioCaso(editor, { idCliente: cliente.id_cliente, llamada, alGuardar: recargar }));
  panel.querySelector("[data-editar-caso]")?.addEventListener("click", async () => {
    try {
      const { caso, puede_editar: puedeEditar } = await consultarApi(`casos/${llamada.caso_id}`);
      if (!puedeEditar) throw new Error("No tienes permiso para editar este caso.");
      await mostrarFormularioCaso(editor, { caso, alGuardar: recargar });
    } catch (error) {
      editor.textContent = error.message;
    }
  });
  const formulario = panel.querySelector("form");
  if (formulario) usarFormularioLlamada(formulario, async datos => {
    await consultarApi(`llamadas/${llamada.id}/caso`, "PUT", datos);
    await recargar();
  });
}

async function mostrarHistorialLlamadas(panel, propias = false, soloNotas = false) {
  panel.textContent = soloNotas ? "Cargando notas..." : "Cargando historial...";
  try {
    const { llamadas, resultados } = await consultarApi(propias ? "llamadas?propias=1" : "llamadas");
    const registros = soloNotas ? llamadas.filter(llamada => llamada.observaciones) : llamadas;
    if (!registros.length) {
      panel.textContent = soloNotas ? "Aún no hay notas guardadas." : "Aún no hay llamadas atendidas.";
      return;
    }
    panel.innerHTML = (soloNotas ? "" : '<h3 class="mb-3 font-bold">Historial de llamadas</h3>')
      + registros.map(llamada => `
        <details class="mb-2 rounded-lg border border-slate-200 p-3 text-sm">
          <summary class="cursor-pointer font-semibold">${llamada.id} · ${escaparHtml(llamada.cliente?.nombre ?? llamada.telefono)} ·
            ${llamada.estado === "finalizada" ? "Finalizada" : "En curso"}</summary>
          <dl class="mt-2 grid gap-2 sm:grid-cols-2">
            <div><dt class="font-semibold">Número entrante</dt><dd>${escaparHtml(llamada.telefono)}</dd></div>
            <div><dt class="font-semibold">Asesor</dt><dd>${escaparHtml(llamada.asesor?.name ?? "—")}</dd></div>
            <div><dt class="font-semibold">Inicio</dt><dd>${formatearFechaCaso(llamada.fecha_inicio)}</dd></div>
            <div><dt class="font-semibold">Fin</dt><dd>${llamada.fecha_fin ? formatearFechaCaso(llamada.fecha_fin) : "—"}</dd></div>
            <div><dt class="font-semibold">Espera / duración</dt><dd>${formatTimer(llamada.tiempo_espera_segundos ?? 0)} /
              ${llamada.duracion_segundos === null ? "—" : formatTimer(llamada.duracion_segundos)}</dd></div>
            <div><dt class="font-semibold">Resultado</dt><dd>${escaparHtml(resultados[llamada.resultado] ?? "—")}</dd></div>
            <div><dt class="font-semibold">Caso</dt><dd>${llamada.caso ? enlaceCaso(llamada.caso) : "—"}</dd></div>
            <div class="whitespace-pre-wrap sm:col-span-2"><dt class="font-semibold">Observaciones</dt><dd>${escaparHtml(llamada.observaciones ?? "—")}</dd></div>
          </dl>
        </details>`).join("");
  } catch (error) {
    panel.textContent = error.message;
  }
}
