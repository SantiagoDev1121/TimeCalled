const estiloCampoCaso = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm";
const estiloAccionCaso = "rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white";
let opcionesCasos = null;

function etiquetaEstadoCaso(estado) {
  if (opcionesCasos?.estados[estado]) return opcionesCasos.estados[estado];
  const texto = estado.replaceAll("_", " ");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

async function cargarOpcionesCasos() {
  if (!opcionesCasos) {
    const datos = await consultarApi("casos/opciones");
    opcionesCasos = datos.opciones;
  }
  return opcionesCasos;
}

function opcionesSelector(valores, seleccionado, opcionVacia) {
  return (opcionVacia ? `<option value="">${escaparHtml(opcionVacia)}</option>` : "")
    + Object.entries(valores).map(([valor, texto]) => `
      <option value="${escaparHtml(valor)}" ${valor === String(seleccionado ?? "") ? "selected" : ""}>
        ${escaparHtml(texto)}
      </option>`).join("");
}

function enlaceCaso(caso) {
  return `<a class="font-semibold text-blue-700 hover:underline" href="/casos/${encodeURIComponent(caso.id_caso)}"
    onclick="seguirEnlaceDetalle(event)">${escaparHtml(caso.numero_caso)}</a>`;
}

async function abrirModuloCasos(contenedor, id) {
  const panel = document.createElement("section");
  panel.className = "space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-sm";
  panel.textContent = "Cargando casos...";
  contenedor.replaceChildren(panel);

  try {
    const opciones = await cargarOpcionesCasos();
    if (id) await mostrarDetalleCaso(panel, id, opciones);
    else await mostrarListadoCasos(panel, opciones);
  } catch (error) {
    panel.textContent = error.message;
  }
}

async function mostrarListadoCasos(panel, opciones) {
  const esAdmin = usuarioActual.nombre_rol === "Admin";
  panel.innerHTML = `
    <div class="barra-registros" role="group" aria-label="Acciones de Casos">
      <button type="button" class="boton-registro boton-registro-principal" data-agregar>Agregar</button>
      <button type="button" class="boton-registro" data-ver disabled>Ver detalle</button>
      <button type="button" class="boton-registro" data-editar disabled>Editar</button>
      ${esAdmin ? '<button type="button" class="boton-registro boton-registro-borrar" data-eliminar disabled>Eliminar</button>' : ""}
      <div data-exportacion>${menuExportacion("casos")}</div>
    </div>
    <form class="grid items-end gap-3 sm:grid-cols-4">
      <label>Estado<select name="estado" class="${estiloCampoCaso}">${opcionesSelector(opciones.estados, null, "Todos")}</select></label>
      <label>Prioridad<select name="prioridad" class="${estiloCampoCaso}">${opcionesSelector(opciones.prioridades, null, "Todas")}</select></label>
      <label>Categoría<select name="categoria" class="${estiloCampoCaso}">${opcionesSelector(opciones.categorias, null, "Todas")}</select></label>
      <button class="rounded-lg border border-slate-300 px-3 py-2 font-semibold">Filtrar</button>
    </form>
    <p class="clientes-aviso" data-estado role="status"></p>
    <div data-resultados aria-live="polite"></div>`;
  const filtros = panel.querySelector("form");
  const resultados = panel.querySelector("[data-resultados]");
  const exportacion = panel.querySelector("[data-exportacion]");
  const aviso = panel.querySelector("[data-estado]");
  const ver = panel.querySelector("[data-ver]");
  const editar = panel.querySelector("[data-editar]");
  const eliminar = panel.querySelector("[data-eliminar]");
  const modal = prepararModalCaso(panel);
  let filtrosAplicados = new URLSearchParams();
  let casosVisibles = [];
  let seleccionado = null;
  let eliminando = false;
  let cargando = false;
  let ultimaConsulta = 0;

  function actualizarSeleccion() {
    const caso = casosVisibles.find(registro => String(registro.id_caso) === seleccionado);
    for (const fila of resultados.querySelectorAll("tr[data-caso]")) {
      const elegida = fila.dataset.caso === seleccionado;
      fila.dataset.seleccionada = String(elegida);
      const radio = fila.querySelector('input[type="radio"]');
      radio.checked = elegida;
      radio.disabled = cargando;
    }
    ver.disabled = !caso || eliminando || cargando;
    editar.disabled = !caso || !caso.puede_editar || eliminando || cargando;
    editar.hidden = Boolean(caso && !caso.puede_editar);
    if (eliminar) eliminar.disabled = !caso || eliminando || cargando;
  }

  async function cargarCasos(parametros = filtrosAplicados) {
    const consulta = ++ultimaConsulta;
    cargando = true;
    actualizarSeleccion();
    resultados.setAttribute("aria-busy", "true");

    try {
      const { casos } = await consultarApi(`casos?${parametros}`);
      if (consulta !== ultimaConsulta) return;
      filtrosAplicados = parametros;
      casosVisibles = casos;
      if (!casos.some(caso => String(caso.id_caso) === seleccionado)) seleccionado = null;
      exportacion.innerHTML = menuExportacion("casos", filtrosAplicados);
      if (!casos.length) {
        resultados.textContent = "No hay casos con esos filtros.";
        return;
      }
      resultados.innerHTML = `
        <div class="overflow-x-auto"><table class="w-full text-left">
          <thead class="border-b border-slate-200 bg-slate-50 text-slate-600"><tr>
          <th scope="col" class="p-2"><span class="sr-only">Selección</span></th>
          <th scope="col" class="p-2">Número</th><th scope="col" class="p-2">Asunto</th>
          <th scope="col" class="p-2">Cliente</th><th scope="col" class="p-2">Estado</th><th scope="col" class="p-2">Prioridad</th></tr></thead>
          <tbody class="divide-y">${casos.map(caso => `<tr class="fila-registro" data-caso="${escaparHtml(caso.id_caso)}">
            <td class="p-2"><input type="radio" name="caso-seleccionado" value="${escaparHtml(caso.id_caso)}"
              class="selector-registro" aria-label="Seleccionar ${escaparHtml(caso.numero_caso)}"></td>
            <td class="p-2">${enlaceCaso(caso)}</td>
            <td class="p-2">${escaparHtml(caso.asunto)}</td>
            <td class="p-2">${escaparHtml(caso.cliente.nombre)}</td>
            <td class="p-2">${escaparHtml(etiquetaEstadoCaso(caso.estado))}</td>
            <td class="p-2">${escaparHtml(opciones.prioridades[caso.prioridad])}</td></tr>`).join("")}</tbody>
        </table></div>`;
    } catch (error) {
      if (consulta === ultimaConsulta) aviso.textContent = error.message;
    } finally {
      if (consulta === ultimaConsulta) {
        cargando = false;
        resultados.removeAttribute("aria-busy");
        actualizarSeleccion();
      }
    }
  }

  filtros.addEventListener("submit", evento => {
    evento.preventDefault();
    aviso.textContent = "";
    cargarCasos(new URLSearchParams([...new FormData(filtros)].filter(([, valor]) => valor)));
  });
  resultados.addEventListener("change", evento => {
    if (evento.target.name !== "caso-seleccionado") return;
    seleccionado = evento.target.value;
    actualizarSeleccion();
  });
  const alGuardar = async () => {
    aviso.textContent = "Caso guardado.";
    await cargarCasos();
  };
  panel.querySelector("[data-agregar]").addEventListener("click", () => abrirModalCaso(modal, { alGuardar }));
  ver.addEventListener("click", () => { if (seleccionado) switchModule("Casos", seleccionado); });
  editar.addEventListener("click", async () => {
    const id = seleccionado;
    editar.disabled = true;
    try {
      const { caso, puede_editar: permitido } = await consultarApi(`casos/${id}`);
      if (id !== seleccionado || cargando || !panel.isConnected) return;
      if (!permitido) {
        aviso.textContent = "No tienes permiso para editar este caso.";
        await cargarCasos();
        return;
      }
      await abrirModalCaso(modal, { caso, alGuardar });
    } catch (error) {
      aviso.textContent = error.message;
    } finally {
      actualizarSeleccion();
    }
  });
  eliminar?.addEventListener("click", async () => {
    const caso = casosVisibles.find(registro => String(registro.id_caso) === seleccionado);
    if (!caso || !confirm(`¿Eliminar el caso ${caso.numero_caso}?`)) return;
    eliminando = true;
    actualizarSeleccion();
    try {
      const respuesta = await consultarApi(`casos/${caso.id_caso}`, "DELETE");
      aviso.textContent = respuesta.message;
      await cargarCasos();
    } catch (error) {
      aviso.textContent = error.message;
    } finally {
      eliminando = false;
      actualizarSeleccion();
    }
  });
  await cargarCasos();
}

function prepararModalCaso(panel) {
  const modal = document.createElement("dialog");
  modal.className = "modal-registro modal-caso";
  modal.setAttribute("aria-labelledby", "titulo-modal-caso");
  modal.innerHTML = `
    <header class="mb-3 flex items-center justify-between gap-3">
      <h3 id="titulo-modal-caso" class="text-lg font-bold"></h3>
      <button type="button" class="boton-registro" aria-label="Cerrar">×</button>
    </header>
    <div data-editor-caso></div>`;
  const guardando = () => modal.querySelector('button[type="submit"]')?.disabled;
  modal.querySelector("header button").addEventListener("click", () => { if (!guardando()) modal.close(); });
  modal.addEventListener("cancel", evento => { if (guardando()) evento.preventDefault(); });
  panel.append(modal);
  return modal;
}

async function abrirModalCaso(modal, { caso = null, alGuardar }) {
  if (!modal.isConnected || modal.open) return;
  modal.querySelector("header h3").textContent = caso ? "Editar caso" : "Nuevo caso";
  const formulario = document.createElement("div");
  modal.querySelector("[data-editor-caso]").replaceChildren(formulario);
  modal.showModal();
  await mostrarFormularioCaso(formulario, {
    caso,
    alCancelar: () => modal.close(),
    alGuardar: async guardado => {
      modal.close();
      await alGuardar(guardado);
    },
  });
}

async function mostrarDetalleCaso(panel, id, opciones) {
  const { caso, puede_editar: puedeEditar } = await consultarApi(`casos/${id}`);
  const campos = [
    ["Cliente", caso.cliente.nombre], ["Responsable", caso.responsable?.name ?? "Pendiente de asignación"],
    ["Campaña", caso.campana], ["Categoría", opciones.categorias[caso.categoria]],
    ["Prioridad", opciones.prioridades[caso.prioridad]], ["Estado", etiquetaEstadoCaso(caso.estado)],
    ["Canal de origen", opciones.canales[caso.canal_origen]], ["Línea afectada", caso.numero_linea],
    ["Plan", caso.plan_contratado], ["Marca", caso.equipo_marca], ["Modelo", caso.equipo_modelo],
    ["Apertura", formatearFechaCaso(caso.fecha_creacion)], ["Actualización", formatearFechaCaso(caso.fecha_actualizacion)],
    ["Cierre", caso.fecha_cierre && formatearFechaCaso(caso.fecha_cierre)],
  ];
  if (caso.llamada_id) campos.push(["Llamada de origen", caso.llamada_id]);

  panel.innerHTML = `
    <div class="flex flex-wrap items-center gap-4">
      <a href="/casos" onclick="seguirEnlaceDetalle(event)" class="font-semibold text-blue-700 hover:underline">Todos los casos</a>
      <a href="/clientes/${encodeURIComponent(caso.id_cliente)}" onclick="seguirEnlaceDetalle(event)" class="font-semibold text-blue-700 hover:underline">Volver al cliente</a>
    </div>
    <div><p class="font-semibold text-slate-500">${escaparHtml(caso.numero_caso)}</p>
      <h3 class="text-xl font-bold">${escaparHtml(caso.asunto)}</h3></div>
    <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      ${campos.map(([nombre, valor]) => `<div><dt class="font-semibold">${nombre}</dt><dd>${escaparHtml(valor ?? "—")}</dd></div>`).join("")}
      <div class="sm:col-span-full"><dt class="font-semibold">Descripción</dt><dd class="whitespace-pre-wrap">${escaparHtml(caso.descripcion)}</dd></div>
      <div class="sm:col-span-full"><dt class="font-semibold">Solución</dt><dd class="whitespace-pre-wrap">${escaparHtml(caso.solucion ?? "—")}</dd></div>
    </dl>
    <div class="flex flex-wrap gap-3">
      <button type="button" data-anotar class="rounded-lg border border-slate-300 px-3 py-2 font-semibold">Agregar nota de caso</button>
      ${puedeEditar ? `<button type="button" data-editar class="${estiloAccionCaso}">Editar caso</button>` : ""}
      ${usuarioActual.nombre_rol === "Admin" ? '<button type="button" data-eliminar class="rounded-lg border border-rose-200 px-3 py-2 font-semibold text-rose-700">Eliminar</button>' : ""}
    </div>
    <p data-estado role="status" class="text-rose-700"></p><div data-formulario-nota></div>`;

  const formularioNota = panel.querySelector("[data-formulario-nota]");
  panel.querySelector("[data-anotar]").addEventListener("click", () => mostrarFormularioNota(formularioNota, {
    casoId: caso.id_caso,
    alGuardar: () => {
      const mensaje = document.createElement("p");
      mensaje.setAttribute("role", "status");
      mensaje.textContent = "Nota de caso guardada en tus notas.";
      formularioNota.replaceChildren(mensaje);
    },
  }));
  if (puedeEditar) {
    const modal = prepararModalCaso(panel);
    panel.querySelector("[data-editar]").addEventListener("click", () =>
      abrirModalCaso(modal, { caso, alGuardar: () => switchModule("Casos", id) }));
  }
  panel.querySelector("[data-eliminar]")?.addEventListener("click", async evento => {
    if (!confirm(`¿Eliminar el caso ${caso.numero_caso}?`)) return;
    const boton = evento.currentTarget;
    boton.disabled = true;
    try {
      await consultarApi(`casos/${id}`, "DELETE");
      await switchModule("Casos");
    } catch (error) {
      panel.querySelector("[data-estado]").textContent = error.message;
      boton.disabled = false;
    }
  });
}

async function mostrarFormularioCaso(contenedor, { caso = null, idCliente = null, llamada = null, alGuardar, alCancelar }) {
  contenedor.textContent = "Cargando formulario...";

  try {
    const opciones = await cargarOpcionesCasos();
    const clientes = !caso && !idCliente ? (await consultarApi("clientes")).clientes : [];
    const responsables = Object.fromEntries(opciones.responsables.map(usuario => [usuario.id, usuario.name]));
    const camposTexto = [
      ["campana", "Campaña", 100, caso?.campana ?? "Soporte móvil", true],
      ["asunto", "Asunto", 150, caso?.asunto, true],
      ["numero_linea", "Línea afectada", 30, caso?.numero_linea, true],
      ["plan_contratado", "Plan contratado", 100, caso?.plan_contratado],
      ["equipo_marca", "Marca", 80, caso?.equipo_marca],
      ["equipo_modelo", "Modelo", 80, caso?.equipo_modelo],
    ];
    contenedor.innerHTML = `
      <form class="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
        <h5 class="font-semibold text-slate-900 sm:col-span-2">${caso ? "Editar caso" : "Registrar caso"}</h5>
        ${!caso && !idCliente ? `<label>Cliente<select required name="id_cliente" class="${estiloCampoCaso}">${opcionesSelector(
          Object.fromEntries(clientes.map(cliente => [cliente.id_cliente, cliente.nombre])), null, "Selecciona un cliente"
        )}</select></label>` : ""}
        ${Object.keys(responsables).length ? `<label>Responsable<select name="usuario_id" class="${estiloCampoCaso}">${opcionesSelector(
          responsables, caso?.usuario_id ?? usuarioActual.id_usuario, "Asignación de la sesión"
        )}</select></label>` : ""}
        ${camposTexto.map(([nombre, etiqueta, maximo, valor, requerido]) => `
          <label>${etiqueta}<input name="${nombre}" maxlength="${maximo}" ${requerido ? "required" : ""} class="${estiloCampoCaso}" value="${escaparHtml(valor)}"></label>
        `).join("")}
        <label>Categoría<select required name="categoria" class="${estiloCampoCaso}">${opcionesSelector(opciones.categorias, caso?.categoria, "Selecciona una categoría")}</select></label>
        <label>Prioridad<select name="prioridad" class="${estiloCampoCaso}">${opcionesSelector(opciones.prioridades, caso?.prioridad ?? "media")}</select></label>
        <label>Estado<select name="estado" class="${estiloCampoCaso}">${opcionesSelector(opciones.estados, caso?.estado ?? "abierto")}</select></label>
        <label>Canal<select required name="canal_origen" class="${estiloCampoCaso}" ${llamada && !caso ? "disabled" : ""}>${opcionesSelector(opciones.canales, caso?.canal_origen ?? (llamada ? "llamada" : null), "Selecciona un canal")}</select></label>
        <label class="sm:col-span-2">Descripción<textarea name="descripcion" required maxlength="10000" rows="3" class="${estiloCampoCaso}">${escaparHtml(caso?.descripcion)}</textarea></label>
        <label class="sm:col-span-2">Solución<textarea name="solucion" maxlength="10000" rows="3" class="${estiloCampoCaso}">${escaparHtml(caso?.solucion)}</textarea></label>
        <div class="flex gap-3 sm:col-span-2"><button type="submit" class="${estiloAccionCaso} disabled:opacity-50">Guardar caso</button>
          <button type="button" data-cancelar class="px-2 font-semibold text-slate-600">Cancelar</button></div>
        <p role="status" class="text-rose-700 sm:col-span-2"></p>
      </form>`;

    const formulario = contenedor.querySelector("form");
    const aviso = formulario.querySelector("[role=status]");
    const cancelar = formulario.querySelector("[data-cancelar]");
    mostrarValidacionDeFormulario(formulario, aviso);
    cancelar.addEventListener("click", alCancelar ?? (() => contenedor.replaceChildren()));
    formulario.addEventListener("submit", async evento => {
      evento.preventDefault();
      const boton = formulario.querySelector('[type="submit"]');
      if (boton.disabled) return;
      boton.disabled = cancelar.disabled = true;
      aviso.textContent = "";
      try {
        const datos = Object.fromEntries(new FormData(formulario));
        if (!caso && idCliente) datos.id_cliente = idCliente;
        if (!caso && llamada) {
          datos.llamada_id = llamada.id;
          datos.canal_origen = "llamada";
        }
        const respuesta = await consultarApi(caso ? `casos/${caso.id_caso}` : "casos", caso ? "PUT" : "POST", datos);
        await alGuardar(respuesta.caso);
      } catch (error) {
        aviso.textContent = error.message;
      } finally {
        boton.disabled = cancelar.disabled = false;
      }
    });
  } catch (error) {
    contenedor.textContent = error.message;
  }
}
