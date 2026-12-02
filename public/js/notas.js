const estiloTarjetaNota = "space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm";

function tituloDeNota(nota) {
  return nota.caso ? `Nota de caso · ${nota.caso.numero_caso}` : nota.titulo;
}

function mostrarFormularioNota(contenedor, { nota = null, casoId = null, alGuardar }) {
  const deCaso = Boolean(casoId || nota?.caso_id);
  const etiqueta = deCaso ? "Observaciones" : "Contenido";
  const encabezado = nota ? "Editar nota" : (deCaso ? "Nueva nota de caso" : "Nueva nota personal");

  contenedor.innerHTML = `
    <form class="${estiloTarjetaNota}">
      <h3 class="font-bold text-slate-900">${encabezado}</h3>
      ${deCaso ? "" : `<label class="block font-semibold">Título
        <input name="titulo" required maxlength="150" class="${estiloCampoCaso}" value="${escaparHtml(nota?.titulo)}">
      </label>`}
      <label class="block font-semibold">${etiqueta}
        <textarea name="contenido" required maxlength="10000" rows="4" class="${estiloCampoCaso}">${escaparHtml(nota?.contenido)}</textarea>
      </label>
      <p role="status" class="text-rose-700"></p>
      <div class="flex flex-wrap gap-2">
        <button type="submit" class="boton-registro boton-registro-principal">Guardar nota</button>
        <button type="button" data-cancelar class="boton-registro">Cancelar</button>
      </div>
    </form>`;

  const formulario = contenedor.querySelector("form");
  const aviso = formulario.querySelector("[role=status]");
  const guardar = formulario.querySelector('[type="submit"]');
  const cancelar = formulario.querySelector("[data-cancelar]");
  mostrarValidacionDeFormulario(formulario, aviso);
  cancelar.addEventListener("click", () => contenedor.replaceChildren());
  (formulario.elements.titulo ?? formulario.elements.contenido).focus();

  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    if (guardar.disabled) return;
    guardar.disabled = cancelar.disabled = true;
    aviso.textContent = "";
    try {
      const datos = Object.fromEntries(new FormData(formulario));
      if (casoId && !nota) datos.caso_id = casoId;
      const resultado = await consultarApi(nota ? `notas/${nota.id}` : "notas", nota ? "PUT" : "POST", datos);
      await alGuardar(resultado);
    } catch (error) {
      aviso.textContent = error.message;
    } finally {
      guardar.disabled = cancelar.disabled = false;
    }
  });
}

function contenidoNota(nota) {
  return `
    ${nota.caso ? `<p class="text-slate-600">${enlaceCaso(nota.caso)} · ${escaparHtml(nota.nombre_cliente)} · ${escaparHtml(nota.numero_cliente)}</p>` : ""}
    <p class="text-xs text-slate-500">${formatearFechaCaso(nota.created_at)}</p>
    <p class="whitespace-pre-wrap break-words">${escaparHtml(nota.contenido)}</p>`;
}

function tarjetasDeNotas(notas) {
  if (!notas.length) return '<p class="text-sm text-slate-500">Aún no tienes notas de este tipo.</p>';

  return notas.map(nota => `
    <article class="${estiloTarjetaNota}">
      <h4 class="break-words font-bold text-slate-900">${escaparHtml(tituloDeNota(nota))}</h4>
      <p class="text-xs text-slate-500">${formatearFechaCaso(nota.created_at)}</p>
      <p class="break-words">${escaparHtml(nota.contenido.length > 140 ? nota.contenido.slice(0, 140) + "…" : nota.contenido)}</p>
      <div class="flex flex-wrap gap-2" data-nota="${nota.id}">
        <button type="button" class="boton-registro" data-accion="ver">Ver</button>
        <button type="button" class="boton-registro" data-accion="editar">Editar</button>
        <button type="button" class="boton-registro boton-registro-borrar" data-accion="eliminar">Eliminar</button>
      </div>
    </article>`).join("");
}

async function abrirModuloNotas(contenedor) {
  const modulo = document.createElement("div");
  modulo.className = "space-y-4";
  modulo.innerHTML = `
    <div class="flex flex-wrap items-center gap-3">
      <button type="button" data-nueva class="boton-registro boton-registro-principal">Nueva nota personal</button>
      <p data-aviso role="status" class="text-sm"></p>
    </div>
    <div data-editor></div>
    <div data-listas class="space-y-4">
      <section class="space-y-2">
        <h3 class="font-bold">Notas personales</h3>
        <div data-personales class="grid gap-3 md:grid-cols-2">Cargando notas...</div>
      </section>
      <section class="space-y-2">
        <h3 class="font-bold">Notas de caso</h3>
        <div data-casos class="grid gap-3 md:grid-cols-2">Cargando notas...</div>
      </section>
    </div>
    <section class="${estiloTarjetaNota}">
      <h3 class="font-bold">Observaciones de llamadas</h3>
      <div data-observaciones></div>
    </section>`;
  contenedor.replaceChildren(modulo);
  const editor = modulo.querySelector("[data-editor]");
  const aviso = modulo.querySelector("[data-aviso]");
  const personales = modulo.querySelector("[data-personales]");
  const casos = modulo.querySelector("[data-casos]");

  async function cargarNotas() {
    try {
      const { notas } = await consultarApi("notas");
      personales.innerHTML = tarjetasDeNotas(notas.filter(nota => !nota.caso_id));
      casos.innerHTML = tarjetasDeNotas(notas.filter(nota => nota.caso_id));
    } catch (error) {
      aviso.textContent = error.message;
      personales.replaceChildren();
      casos.replaceChildren();
    }
  }

  async function despuesDeGuardar(resultado) {
    editor.replaceChildren();
    aviso.textContent = resultado.message;
    await cargarNotas();
  }

  modulo.querySelector("[data-nueva]").addEventListener("click", () => {
    delete editor.dataset.nota;
    mostrarFormularioNota(editor, { alGuardar: despuesDeGuardar });
  });
  modulo.querySelector("[data-listas]").addEventListener("click", async evento => {
    const boton = evento.target.closest("[data-accion]");
    if (!boton) return;
    const id = boton.closest("[data-nota]").dataset.nota;
    const accion = boton.dataset.accion;
    if (accion === "eliminar" && !confirm("¿Eliminar esta nota?")) return;

    boton.disabled = true;
    aviso.textContent = "";
    try {
      if (accion === "eliminar") {
        const resultado = await consultarApi(`notas/${id}`, "DELETE");
        if (editor.dataset.nota === id) editor.replaceChildren();
        aviso.textContent = resultado.message;
        await cargarNotas();
        return;
      }

      const { nota } = await consultarApi(`notas/${id}`);
      editor.dataset.nota = id;
      if (accion === "editar") {
        mostrarFormularioNota(editor, { nota, alGuardar: despuesDeGuardar });
      } else {
        editor.innerHTML = `<article class="${estiloTarjetaNota}">
          <h3 class="font-bold">${escaparHtml(tituloDeNota(nota))}</h3>
          ${contenidoNota(nota)}
          <button type="button" data-cerrar class="boton-registro">Cerrar detalle</button>
        </article>`;
        const cerrar = editor.querySelector("[data-cerrar]");
        cerrar.addEventListener("click", () => editor.replaceChildren());
        cerrar.focus();
      }
    } catch (error) {
      aviso.textContent = error.message;
    } finally {
      boton.disabled = false;
    }
  });

  await Promise.all([cargarNotas(), mostrarHistorialLlamadas(modulo.querySelector("[data-observaciones]"), true, true)]);
}
