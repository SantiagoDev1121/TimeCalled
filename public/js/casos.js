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
  panel.innerHTML = `
    <button type="button" data-nuevo class="${estiloAccionCaso}">Nuevo caso</button>
    <div data-formulario></div>
    <form class="grid items-end gap-3 sm:grid-cols-4">
      <label>Estado<select name="estado" class="${estiloCampoCaso}">${opcionesSelector(opciones.estados, null, "Todos")}</select></label>
      <label>Prioridad<select name="prioridad" class="${estiloCampoCaso}">${opcionesSelector(opciones.prioridades, null, "Todas")}</select></label>
      <label>Categoría<select name="categoria" class="${estiloCampoCaso}">${opcionesSelector(opciones.categorias, null, "Todas")}</select></label>
      <button class="rounded-lg border border-slate-300 px-3 py-2 font-semibold">Filtrar</button>
    </form>
    <div data-resultados aria-live="polite"></div>`;
  const formulario = panel.querySelector("form");
  const resultados = panel.querySelector("[data-resultados]");
  let ultimaConsulta = 0;

  async function cargarCasos() {
    const consulta = ++ultimaConsulta;
    const parametros = new URLSearchParams([...new FormData(formulario)].filter(([, valor]) => valor));
    resultados.textContent = "Cargando casos...";

    try {
      const { casos } = await consultarApi(`casos?${parametros}`);
      if (consulta !== ultimaConsulta) return;
      if (!casos.length) {
        resultados.textContent = "No hay casos con esos filtros.";
        return;
      }
      resultados.innerHTML = `
        <div class="overflow-x-auto"><table class="w-full text-left">
          <thead class="border-b"><tr><th class="p-2">Número</th><th class="p-2">Asunto</th>
          <th class="p-2">Cliente</th><th class="p-2">Estado</th><th class="p-2">Prioridad</th></tr></thead>
          <tbody class="divide-y">${casos.map(caso => `<tr>
            <td class="p-2">${enlaceCaso(caso)}</td>
            <td class="p-2">${escaparHtml(caso.asunto)}</td>
            <td class="p-2">${escaparHtml(caso.cliente.nombre)}</td>
            <td class="p-2">${escaparHtml(etiquetaEstadoCaso(caso.estado))}</td>
            <td class="p-2">${escaparHtml(opciones.prioridades[caso.prioridad])}</td></tr>`).join("")}</tbody>
        </table></div>`;
    } catch (error) {
      if (consulta === ultimaConsulta) resultados.textContent = error.message;
    }
  }

  formulario.addEventListener("submit", evento => { evento.preventDefault(); cargarCasos(); });
  panel.querySelector("[data-nuevo]").addEventListener("click", () => mostrarFormularioCaso(
    panel.querySelector("[data-formulario]"), { alGuardar: caso => switchModule("Casos", caso.id_caso) }
  ));
  await cargarCasos();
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
  if (caso.llamada_id) campos.push(["Llamada de origen", `#${caso.llamada_id}`]);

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
    <div class="flex gap-3">
      ${puedeEditar ? `<button type="button" data-editar class="${estiloAccionCaso}">Editar caso</button>` : ""}
      ${usuarioActual.nombre_rol === "Admin" ? '<button type="button" data-eliminar class="rounded-lg border border-rose-200 px-3 py-2 font-semibold text-rose-700">Eliminar</button>' : ""}
    </div>
    <p data-estado role="status" class="text-rose-700"></p><div data-formulario></div>`;

  panel.querySelector("[data-editar]")?.addEventListener("click", () => mostrarFormularioCaso(
    panel.querySelector("[data-formulario]"), { caso, alGuardar: () => switchModule("Casos", id) }
  ));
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

async function mostrarFormularioCaso(contenedor, { caso = null, idCliente = null, llamada = null, alGuardar }) {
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
        <div class="flex gap-3 sm:col-span-2"><button class="${estiloAccionCaso}">Guardar caso</button>
          <button type="button" data-cancelar class="px-2 font-semibold text-slate-600">Cancelar</button></div>
        <p role="status" class="text-rose-700 sm:col-span-2"></p>
      </form>`;

    const formulario = contenedor.querySelector("form");
    formulario.querySelector("[data-cancelar]").addEventListener("click", () => contenedor.replaceChildren());
    formulario.addEventListener("submit", async evento => {
      evento.preventDefault();
      const boton = formulario.querySelector("button");
      boton.disabled = true;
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
        formulario.querySelector("[role=status]").textContent = error.message;
      } finally {
        boton.disabled = false;
      }
    });
  } catch (error) {
    contenedor.textContent = error.message;
  }
}
