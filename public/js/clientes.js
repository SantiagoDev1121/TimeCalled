async function abrirModuloClientes(contenedor) {
  const panel = document.createElement("div");
  panel.className = "space-y-6";
  panel.innerHTML = `
    <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-bold text-slate-900">Directorio de Clientes</h3>
        <button type="button" class="boton-registro" data-actualizar>Actualizar</button>
      </div>
      <div class="barra-registros" role="group" aria-label="Acciones de Clientes">
        <button type="button" class="boton-registro boton-registro-principal" data-agregar>Agregar</button>
        <button type="button" class="boton-registro" data-editar disabled hidden>Editar</button>
        <button type="button" class="boton-registro boton-registro-borrar" data-eliminar disabled hidden>Eliminar</button>
        ${menuExportacion("clientes")}
      </div>
      <p class="clientes-aviso" data-estado role="status"></p>
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th scope="col" class="p-3"><span class="sr-only">Selección</span></th>
              <th scope="col" class="p-3">ID</th>
              <th scope="col" class="p-3">Identificación</th>
              <th scope="col" class="p-3">Nombre</th>
              <th scope="col" class="p-3">Teléfono</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100"></tbody>
        </table>
      </div>
    </section>
    <section id="casos-cliente" class="rounded-2xl border border-slate-200 bg-white p-6" aria-live="polite" tabindex="-1">
      <h3 class="font-bold text-slate-900">Casos</h3>
      <p class="mt-2 text-sm text-slate-500">Selecciona el nombre de un cliente para consultar sus casos.</p>
    </section>
    <dialog class="modal-registro" aria-labelledby="titulo-form-cliente">
      <header class="flex items-center justify-between gap-3">
        <h3 class="text-lg font-bold" id="titulo-form-cliente">Nuevo cliente</h3>
        <button type="button" class="boton-registro" data-cerrar aria-label="Cerrar">×</button>
      </header>
      <form class="mt-4 grid gap-3">
        <label>Identificación<input name="identificacion" type="text" required maxlength="80" autofocus placeholder="Ej. 1098765432" class="${estiloCampoCaso}"></label>
        <label>Nombre completo<input name="nombre" type="text" required maxlength="255" placeholder="Ej. Roberto Peña" class="${estiloCampoCaso}"></label>
        <label>Teléfono de contacto<input name="telefono_contacto" type="tel" required maxlength="50" placeholder="Ej. +57 300 123 4567" class="${estiloCampoCaso}"></label>
        <p class="clientes-aviso text-rose-700" role="status"></p>
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="boton-registro" data-cancelar>Cancelar</button>
          <button type="submit" class="boton-registro boton-registro-principal">Guardar cliente</button>
        </div>
      </form>
    </dialog>`;
  contenedor.replaceChildren(panel);

  const cuerpo = panel.querySelector("tbody");
  const ficha = panel.querySelector("#casos-cliente");
  const contenidoInicialFicha = ficha.innerHTML;
  const mensaje = panel.querySelector("[data-estado]");
  const editar = panel.querySelector("[data-editar]");
  const eliminar = panel.querySelector("[data-eliminar]");
  const modal = panel.querySelector("dialog");
  const formulario = modal.querySelector("form");
  const aviso = formulario.querySelector("[role=status]");
  const guardar = formulario.querySelector('[type="submit"]');
  const cerrar = modal.querySelector("[data-cerrar]");
  const cancelar = modal.querySelector("[data-cancelar]");
  let clientes = [];
  let seleccionado = null;
  let idEdicion = null;
  let eliminando = false;
  let ultimaConsulta = 0;

  function actualizarSeleccion() {
    for (const fila of cuerpo.querySelectorAll("tr[data-cliente]")) {
      const elegida = fila.dataset.cliente === seleccionado;
      fila.dataset.seleccionada = String(elegida);
      fila.querySelector('input[type="radio"]').checked = elegida;
    }
    editar.disabled = seleccionado === null || eliminando;
    eliminar.disabled = seleccionado === null || eliminando;
  }

  async function cargarClientes() {
    const consulta = ++ultimaConsulta;
    try {
      const datos = await consultarApi("clientes");
      if (consulta !== ultimaConsulta) return;
      clientes = datos.clientes;
      editar.hidden = !datos.permisos.editar;
      eliminar.hidden = !datos.permisos.eliminar;
      if (!clientes.some(cliente => String(cliente.id_cliente) === seleccionado)) seleccionado = null;

      cuerpo.innerHTML = clientes.map(cliente => `
        <tr class="fila-registro" data-cliente="${escaparHtml(cliente.id_cliente)}">
          <td class="p-3">
            <input type="radio" name="cliente-seleccionado" value="${escaparHtml(cliente.id_cliente)}"
              aria-label="Seleccionar a ${escaparHtml(cliente.nombre)}" class="selector-registro">
          </td>
          <td class="p-3 font-mono text-slate-500">${escaparHtml(cliente.id_cliente)}</td>
          <td class="p-3 font-mono">${escaparHtml(cliente.identificacion)}</td>
          <td class="p-3">
            <a href="/clientes/${encodeURIComponent(cliente.id_cliente)}" onclick="seguirEnlaceDetalle(event)"
              class="font-semibold text-blue-700 hover:underline" aria-label="Ver casos de ${escaparHtml(cliente.nombre)}">${escaparHtml(cliente.nombre)}</a>
          </td>
          <td class="p-3 font-mono">${escaparHtml(cliente.telefono_contacto)}</td>
        </tr>`).join("") || '<tr><td colspan="5" class="p-6 text-center text-slate-500">No hay clientes registrados.</td></tr>';
      actualizarSeleccion();
    } catch (error) {
      if (consulta === ultimaConsulta) mensaje.textContent = error.message;
    }
  }

  function abrirModal(cliente = null) {
    idEdicion = cliente?.id_cliente ?? null;
    formulario.reset();
    aviso.textContent = "";
    modal.querySelector("h3").textContent = cliente ? "Editar cliente" : "Nuevo cliente";
    if (cliente) {
      formulario.elements.identificacion.value = cliente.identificacion;
      formulario.elements.nombre.value = cliente.nombre;
      formulario.elements.telefono_contacto.value = cliente.telefono_contacto;
    }
    modal.showModal();
  }

  cuerpo.addEventListener("change", evento => {
    if (evento.target.name !== "cliente-seleccionado") return;
    seleccionado = evento.target.value;
    actualizarSeleccion();
  });
  panel.querySelector("[data-agregar]").addEventListener("click", () => abrirModal());
  panel.querySelector("[data-actualizar]").addEventListener("click", cargarClientes);
  editar.addEventListener("click", () => {
    const cliente = clientes.find(registro => String(registro.id_cliente) === seleccionado);
    if (cliente) abrirModal(cliente);
  });
  eliminar.addEventListener("click", async () => {
    const cliente = clientes.find(registro => String(registro.id_cliente) === seleccionado);
    if (!cliente || !confirm(`¿Eliminar a ${cliente.nombre}?`)) return;

    eliminando = true;
    actualizarSeleccion();
    try {
      const resultado = await consultarApi(`clientes/${cliente.id_cliente}`, "DELETE");
      mensaje.textContent = resultado.message;
      if (panel.isConnected && ficha.dataset.cliente === String(cliente.id_cliente)) {
        delete ficha.dataset.cliente;
        ficha.innerHTML = contenidoInicialFicha;
        actualizarRutaDetalle("Clientes", null);
      }
      await cargarClientes();
    } catch (error) {
      mensaje.textContent = error.message;
    } finally {
      eliminando = false;
      actualizarSeleccion();
    }
  });

  cerrar.addEventListener("click", () => modal.close());
  cancelar.addEventListener("click", () => modal.close());
  modal.addEventListener("cancel", evento => { if (guardar.disabled) evento.preventDefault(); });
  mostrarValidacionDeFormulario(formulario, aviso);
  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    if (guardar.disabled) return;
    guardar.disabled = cerrar.disabled = cancelar.disabled = true;
    aviso.textContent = "";
    try {
      const datos = Object.fromEntries(new FormData(formulario));
      const resultado = await consultarApi(idEdicion ? `clientes/${idEdicion}` : "clientes", idEdicion ? "PUT" : "POST", datos);
      modal.close();
      mensaje.textContent = resultado.message;
      await cargarClientes();
    } catch (error) {
      aviso.textContent = error.message;
    } finally {
      guardar.disabled = cerrar.disabled = cancelar.disabled = false;
    }
  });

  mensaje.textContent = "Cargando clientes...";
  await cargarClientes();
  if (mensaje.textContent === "Cargando clientes...") mensaje.textContent = "";
}
