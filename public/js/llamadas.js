const estiloPanelLlamada = "space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm";
const estiloBotonLlamada = "rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50";
const estiloSecundarioLlamada = "rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50";

function usarFormularioLlamada(formulario, guardar) {
  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    const boton = evento.submitter;
    const aviso = formulario.querySelector("[role=status]");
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
  modulo.className = "grid gap-4 lg:grid-cols-[2fr_1fr]";
  modulo.innerHTML = `
    <section class="${estiloPanelLlamada}" data-atencion></section>
    <section class="${estiloPanelLlamada} self-start">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-bold">Cola de llamadas</h3>
        <button type="button" class="${estiloSecundarioLlamada}" data-actualizar>Actualizar</button>
      </div>
      <div data-cola class="space-y-3" aria-live="polite"></div>
    </section>
    <section class="${estiloPanelLlamada} lg:col-span-2">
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
      const { llamadas, resultados } = await consultarApi("llamadas?estado=en_curso&propias=1");
      activa = llamadas[0] ?? null;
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
      await consultarApi(`llamadas/${boton.dataset.atender}/atender`, "POST");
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

function mostrarLlamadaActiva(panel, llamada, resultados, alFinalizar) {
  panel.innerHTML = `
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div><h3 class="font-bold">Llamada #${llamada.id} <span data-estado>en curso</span></h3>
        <p>Número entrante ${escaparHtml(llamada.telefono)}</p>
        <p class="text-xs text-slate-600">Espera ${formatTimer(llamada.tiempo_espera_segundos ?? 0)}</p></div>
      <p data-reloj class="font-mono text-xl font-bold text-blue-700"></p>
    </div>
    <div class="flex gap-2">
      <button type="button" class="${estiloSecundarioLlamada}" data-pausa aria-pressed="false">Pausar</button>
      <button type="button" class="${estiloSecundarioLlamada}" data-silencio aria-pressed="false">Silenciar</button>
    </div>
    <div data-ficha class="space-y-3 border-y border-slate-200 py-3"></div>
    <form class="space-y-3">
      <label class="block font-semibold">Notas de la atención
        <textarea name="observaciones" maxlength="10000" rows="3" class="${estiloCampoCaso}">${escaparHtml(llamada.observaciones)}</textarea>
      </label>
      <button type="button" data-notas class="${estiloSecundarioLlamada}">Guardar notas</button>
      <label class="block font-semibold">Resultado
        <select name="resultado" required class="${estiloCampoCaso}">${opcionesSelector(resultados, null, "Selecciona un resultado")}</select>
      </label>
      <button class="rounded-lg bg-rose-700 px-3 py-2 font-semibold text-white disabled:opacity-50">Finalizar llamada</button>
      <p role="status" class="text-slate-700"></p>
    </form>`;
  const reloj = panel.querySelector("[data-reloj]");
  const pausa = panel.querySelector("[data-pausa]");
  const inicio = Date.parse(llamada.fecha_inicio);
  const actualizarReloj = () => {
    if (pausa.getAttribute("aria-pressed") === "true") return;
    reloj.textContent = formatTimer(Math.max(0, Math.floor((Date.now() - inicio) / 1000)));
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
      boton.textContent = activo ? inversa : accion;
      if (boton === pausa) {
        panel.querySelector("[data-estado]").textContent = activo ? "en espera" : "en curso";
        actualizarReloj();
      }
    });
  }

  const formulario = panel.querySelector("form");
  formulario.querySelector("[data-notas]").addEventListener("click", async evento => {
    const boton = evento.currentTarget;
    const aviso = formulario.querySelector("[role=status]");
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
    await alFinalizar();
  });
  cargarFichaLlamada(panel.querySelector("[data-ficha]"), llamada.id);
}

async function cargarFichaLlamada(panel, id) {
  panel.textContent = "Cargando ficha del cliente...";
  try {
    const { llamada } = await consultarApi(`llamadas/${id}`);
    if (!llamada.cliente_id) {
      await mostrarClienteDesconocido(panel, llamada);
      return;
    }
    const { cliente } = await consultarApi(`clientes/${llamada.cliente_id}`);
    mostrarClienteEnLlamada(panel, llamada, cliente);
  } catch (error) {
    panel.textContent = error.message;
  }
}

function formularioClienteEnLlamada(contenedor, cliente, telefono, alGuardar) {
  contenedor.innerHTML = `
    <form class="space-y-2 rounded-lg border p-3">
      <label class="block">Documento<input required maxlength="80" name="identificacion" class="${estiloCampoCaso}" value="${escaparHtml(cliente?.identificacion)}"></label>
      <label class="block">Nombre<input required maxlength="255" name="nombre" class="${estiloCampoCaso}" value="${escaparHtml(cliente?.nombre)}"></label>
      <label class="block">Teléfono de contacto<input required maxlength="50" name="telefono_contacto" class="${estiloCampoCaso}" value="${escaparHtml(cliente?.telefono_contacto ?? telefono)}"></label>
      <button class="${estiloBotonLlamada}">Guardar cliente</button>
      <p role="status" class="text-rose-700"></p>
    </form>`;
  usarFormularioLlamada(contenedor.querySelector("form"), async datos => {
    const respuesta = await consultarApi(
      cliente ? `clientes/${cliente.id_cliente}` : "clientes", cliente ? "PUT" : "POST", datos
    );
    await alGuardar(respuesta.id_cliente);
  });
}

async function mostrarClienteDesconocido(panel, llamada) {
  const { clientes } = await consultarApi("clientes");
  panel.innerHTML = `
    <h4 class="font-bold">Cliente no registrado</h4>
    <form class="space-y-2">
      <label class="block">Vincular a un cliente existente<select required name="cliente_id" class="${estiloCampoCaso}">${opcionesSelector(
        Object.fromEntries(clientes.map(cliente => [cliente.id_cliente, `${cliente.nombre} · ${cliente.identificacion}`])),
        null, "Selecciona un cliente"
      )}</select></label>
      <button class="${estiloSecundarioLlamada}">Vincular cliente</button>
      <p role="status" class="text-rose-700"></p>
    </form>
    <details><summary class="cursor-pointer font-semibold">Registrar un cliente nuevo</summary><div data-registrar class="mt-2"></div></details>`;
  const vincular = async clienteId => {
    await consultarApi(`llamadas/${llamada.id}/cliente`, "PUT", { cliente_id: clienteId });
    await cargarFichaLlamada(panel, llamada.id);
  };
  usarFormularioLlamada(panel.querySelector("form"), datos => vincular(datos.cliente_id));
  formularioClienteEnLlamada(panel.querySelector("[data-registrar]"), null, llamada.telefono, vincular);
}

function mostrarClienteEnLlamada(panel, llamada, cliente) {
  panel.innerHTML = `
    <h4 class="font-bold">${escaparHtml(cliente.nombre)}</h4>
    <p>Documento ${escaparHtml(cliente.identificacion)} · Contacto ${escaparHtml(cliente.telefono_contacto)}</p>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="${estiloSecundarioLlamada}" data-editar-cliente>Editar cliente</button>
      <button type="button" class="${estiloSecundarioLlamada}" data-nuevo-caso>Crear caso</button>
      ${llamada.caso ? `<button type="button" class="${estiloSecundarioLlamada}" data-editar-caso>Gestionar ${escaparHtml(llamada.caso.numero_caso)}</button>` : ""}
    </div>
    <div data-editor></div>
    <h5 class="font-semibold">Historial de casos</h5>
    ${cliente.casos.length ? `<ul class="space-y-1">${cliente.casos.map(caso => `
      <li>${enlaceCaso(caso)} · ${escaparHtml(caso.asunto)} · ${escaparHtml(etiquetaEstadoCaso(caso.estado))}</li>`).join("")}</ul>
      <form class="space-y-2">
        <label class="block">Caso gestionado<select name="caso_id" required class="${estiloCampoCaso}">${opcionesSelector(
          Object.fromEntries(cliente.casos.map(caso => [caso.id_caso, `${caso.numero_caso} · ${caso.asunto}`])),
          llamada.caso_id, "Selecciona un caso"
        )}</select></label>
        <button class="${estiloSecundarioLlamada}">Vincular caso</button>
        <p role="status" class="text-rose-700"></p>
      </form>` : "<p>Este cliente aún no tiene casos.</p>"}`;

  const editor = panel.querySelector("[data-editor]");
  const recargar = () => cargarFichaLlamada(panel, llamada.id);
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
    panel.innerHTML = `<h3 class="mb-3 font-bold">${soloNotas ? "Notas de mis llamadas" : "Historial de llamadas"}</h3>`
      + registros.map(llamada => `
        <details class="mb-2 rounded-lg border border-slate-200 p-3 text-sm">
          <summary class="cursor-pointer font-semibold">#${llamada.id} · ${escaparHtml(llamada.cliente?.nombre ?? llamada.telefono)} ·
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
