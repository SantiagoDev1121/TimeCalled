async function abrirModuloUsuarios(contenedor) {
  const panel = document.createElement("div");
  panel.className = "space-y-6";
  panel.innerHTML = `
    <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h3 class="mb-4 font-bold text-slate-900">Lista de usuarios</h3>
      <div class="barra-registros" role="group" aria-label="Acciones de Usuarios">
        <button type="button" class="boton-registro boton-registro-principal" data-agregar>Agregar</button>
        <button type="button" class="boton-registro" data-editar disabled>Editar</button>
        <button type="button" class="boton-registro boton-registro-borrar" data-eliminar disabled>Eliminar</button>
        <button type="button" class="boton-registro ml-auto" data-actualizar>Actualizar</button>
      </div>
      <p class="clientes-aviso" data-aviso-usuarios role="status"></p>
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th scope="col" class="p-3"><span class="sr-only">Selección</span></th>
              <th scope="col" class="p-3">ID</th>
              <th scope="col" class="p-3">Nombre</th>
              <th scope="col" class="p-3">Correo</th>
              <th scope="col" class="p-3">Rol</th>
              <th scope="col" class="p-3">Estado</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr><td colspan="6" class="p-4 text-center text-slate-500">Cargando usuarios...</td></tr>
          </tbody>
        </table>
      </div>
    </section>
    <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div class="mb-4 flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 md:flex-row md:items-center">
        <div>
          <h3 class="font-bold text-slate-900">Roles del sistema</h3>
          <p class="text-xs text-slate-500">Administra los roles disponibles para asignar a los usuarios</p>
        </div>
        <form data-formulario-rol class="flex flex-wrap items-center gap-2">
          <input type="text" name="nombre_rol" required placeholder="Nombre del nuevo rol..." aria-label="Nombre del rol"
            class="w-56 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
          <button type="submit" class="boton-registro boton-registro-principal">Agregar rol</button>
          <button type="button" class="boton-registro" data-cancelar-rol hidden>Cancelar</button>
        </form>
      </div>
      <p class="clientes-aviso" data-aviso-roles role="status"></p>
      <div data-roles class="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
        <p class="text-xs text-slate-500">Cargando roles...</p>
      </div>
    </section>
    <dialog class="modal-registro" aria-labelledby="titulo-form-usuario">
      <header class="flex items-center justify-between gap-3">
        <h3 id="titulo-form-usuario" class="text-lg font-bold">Nuevo usuario</h3>
        <button type="button" class="boton-registro" data-cerrar aria-label="Cerrar">×</button>
      </header>
      <form class="mt-4 grid gap-3">
        <label>Nombre completo<input type="text" name="nombre" required maxlength="255" autofocus autocomplete="name"
          placeholder="Ej. Laura Gómez" class="${estiloCampoCaso}"></label>
        <label>Correo electrónico<input type="email" name="correo" required maxlength="255" autocomplete="email"
          placeholder="Ej. laura@timecalled.com" class="${estiloCampoCaso}"></label>
        <label>Contraseña<input type="password" name="contraseña" required maxlength="72" autocomplete="new-password"
          class="${estiloCampoCaso}" aria-describedby="ayuda-clave-usuario"></label>
        <p id="ayuda-clave-usuario" class="text-xs text-slate-500" data-ayuda-clave hidden>
          Déjala en blanco para conservar la contraseña actual.
        </p>
        <div class="grid gap-3 sm:grid-cols-2">
          <label>Rol<select name="id_rol" required class="${estiloCampoCaso}"><option value="">Cargando roles...</option></select></label>
          <label>Estado<select name="estado" required class="${estiloCampoCaso}">
            <option value="Activo">Activo</option><option value="Inactivo">Inactivo</option>
          </select></label>
        </div>
        <p class="clientes-aviso text-rose-700" role="status"></p>
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="boton-registro" data-cancelar>Cancelar</button>
          <button type="submit" class="boton-registro boton-registro-principal">Guardar usuario</button>
        </div>
      </form>
    </dialog>`;
  contenedor.replaceChildren(panel);

  const cuerpo = panel.querySelector("tbody");
  const aviso = panel.querySelector("[data-aviso-usuarios]");
  const editar = panel.querySelector("[data-editar]");
  const eliminar = panel.querySelector("[data-eliminar]");
  const modal = panel.querySelector("dialog");
  const formulario = modal.querySelector("form");
  const avisoFormulario = formulario.querySelector("[role=status]");
  const guardar = formulario.querySelector('[type="submit"]');
  const cerrar = modal.querySelector("[data-cerrar]");
  const cancelar = modal.querySelector("[data-cancelar]");
  let usuarios = [];
  let seleccionado = null;
  let idEdicion = null;
  let eliminando = false;
  let ultimaConsulta = 0;

  function actualizarSeleccion() {
    for (const fila of cuerpo.querySelectorAll("tr[data-usuario]")) {
      const elegida = fila.dataset.usuario === seleccionado;
      fila.dataset.seleccionada = String(elegida);
      fila.querySelector("input").checked = elegida;
    }
    editar.disabled = eliminar.disabled = seleccionado === null || eliminando;
  }

  async function cargarUsuarios() {
    const consulta = ++ultimaConsulta;
    try {
      const datos = await consultarApi("usuarios");
      if (consulta !== ultimaConsulta) return;
      usuarios = datos.usuarios;
      if (!usuarios.some(usuario => String(usuario.id_usuario) === seleccionado)) seleccionado = null;
      cuerpo.innerHTML = usuarios.map(usuario => `
        <tr class="fila-registro" data-usuario="${escaparHtml(usuario.id_usuario)}">
          <td class="p-3"><input type="radio" name="usuario-seleccionado" value="${escaparHtml(usuario.id_usuario)}"
            class="selector-registro" aria-label="Seleccionar ${escaparHtml(usuario.nombre)} (${escaparHtml(usuario.correo)})"></td>
          <td class="p-3 font-mono text-slate-500">${escaparHtml(usuario.id_usuario)}</td>
          <td class="p-3 font-semibold text-slate-900">${escaparHtml(usuario.nombre)}</td>
          <td class="p-3 text-slate-600">${escaparHtml(usuario.correo)}</td>
          <td class="p-3"><span class="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            ${escaparHtml(usuario.nombre_rol || "Sin rol")}</span></td>
          <td class="p-3"><span class="rounded-full px-2.5 py-0.5 text-xs font-semibold ${usuario.estado === "Activo" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}">
            ${escaparHtml(usuario.estado)}</span></td>
        </tr>`).join("") || '<tr><td colspan="6" class="p-4 text-center text-slate-500">No hay usuarios registrados.</td></tr>';
    } catch (error) {
      if (consulta !== ultimaConsulta) return;
      usuarios = [];
      seleccionado = null;
      cuerpo.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-rose-700">${escaparHtml(error.message)}</td></tr>`;
    }
    actualizarSeleccion();
  }

  function actualizarOpcionesRoles(roles, mensaje = "") {
    const selector = formulario.elements.id_rol;
    const usuario = usuarios.find(registro => registro.id_usuario === idEdicion);
    const valor = selector.value || usuario?.id_rol;
    const opcionVacia = Object.keys(roles).length ? "Selecciona un rol" : "No hay roles disponibles";
    selector.innerHTML = opcionesSelector(roles, null, mensaje || opcionVacia);
    if (modal.open && Object.hasOwn(roles, valor)) selector.value = valor;
  }

  function abrirModal(usuario = null) {
    idEdicion = usuario?.id_usuario ?? null;
    formulario.reset();
    avisoFormulario.textContent = "";
    modal.querySelector("h3").textContent = usuario ? "Editar usuario" : "Nuevo usuario";
    formulario.elements["contraseña"].required = !usuario;
    modal.querySelector("[data-ayuda-clave]").hidden = !usuario;
    if (usuario) {
      formulario.elements.nombre.value = usuario.nombre;
      formulario.elements.correo.value = usuario.correo;
      const rol = formulario.elements.id_rol;
      rol.value = Array.from(rol.options).some(opcion => opcion.value === String(usuario.id_rol))
        ? usuario.id_rol
        : "";
      formulario.elements.estado.value = usuario.estado;
    }
    modal.showModal();
  }

  function usuarioSeleccionado() {
    return usuarios.find(usuario => String(usuario.id_usuario) === seleccionado);
  }

  const cargarRoles = prepararRolesUsuarios(panel, actualizarOpcionesRoles, cargarUsuarios);
  cuerpo.addEventListener("change", evento => {
    if (evento.target.name !== "usuario-seleccionado") return;
    seleccionado = evento.target.value;
    actualizarSeleccion();
  });
  panel.querySelector("[data-agregar]").addEventListener("click", () => abrirModal());
  panel.querySelector("[data-actualizar]").addEventListener("click", async () => {
    aviso.textContent = "";
    await Promise.all([cargarUsuarios(), cargarRoles()]);
  });
  editar.addEventListener("click", () => {
    const usuario = usuarioSeleccionado();
    if (usuario) abrirModal(usuario);
  });
  eliminar.addEventListener("click", async () => {
    const usuario = usuarioSeleccionado();
    if (!usuario || !confirm(`¿Eliminar a ${usuario.nombre}?`)) return;

    eliminando = true;
    actualizarSeleccion();
    try {
      const resultado = await consultarApi(`usuarios/${usuario.id_usuario}`, "DELETE");
      aviso.textContent = resultado.message;
      await cargarUsuarios();
    } catch (error) {
      aviso.textContent = error.message;
    } finally {
      eliminando = false;
      actualizarSeleccion();
    }
  });

  cerrar.addEventListener("click", () => modal.close());
  cancelar.addEventListener("click", () => modal.close());
  modal.addEventListener("cancel", evento => { if (guardar.disabled) evento.preventDefault(); });
  mostrarValidacionDeFormulario(formulario, avisoFormulario);
  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    if (guardar.disabled) return;
    guardar.disabled = cerrar.disabled = cancelar.disabled = true;
    avisoFormulario.textContent = "";
    try {
      const datos = Object.fromEntries(new FormData(formulario));
      const recurso = idEdicion === null ? "usuarios" : `usuarios/${idEdicion}`;
      const resultado = await consultarApi(recurso, idEdicion === null ? "POST" : "PUT", datos);
      modal.close();
      aviso.textContent = resultado.message;
      await cargarUsuarios();
    } catch (error) {
      avisoFormulario.textContent = error.message;
    } finally {
      guardar.disabled = cerrar.disabled = cancelar.disabled = false;
    }
  });

  await Promise.all([cargarUsuarios(), cargarRoles()]);
}

function prepararRolesUsuarios(panel, actualizarOpciones, cargarUsuarios) {
  const listado = panel.querySelector("[data-roles]");
  const formulario = panel.querySelector("[data-formulario-rol]");
  const aviso = panel.querySelector("[data-aviso-roles]");
  const guardar = formulario.querySelector('[type="submit"]');
  const cancelar = formulario.querySelector("[data-cancelar-rol]");
  let roles = [];
  let idEdicion = null;
  let ultimaConsulta = 0;

  async function cargarRoles() {
    const consulta = ++ultimaConsulta;
    try {
      const datos = await consultarApi("roles");
      if (consulta !== ultimaConsulta) return;
      roles = datos.roles;
      actualizarOpciones(Object.fromEntries(roles
        .filter(rol => datos.roles_permitidos.includes(rol.nombre_rol))
        .map(rol => [rol.id_rol, rol.nombre_rol])));
      listado.innerHTML = roles.map(rol => `
        <div class="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5" data-rol="${escaparHtml(rol.id_rol)}">
          <div>
            <div class="font-mono text-[10px] text-slate-500">ID Rol: ${escaparHtml(rol.id_rol)}</div>
            <div class="text-xs font-bold text-slate-800">${escaparHtml(rol.nombre_rol)}</div>
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <button type="button" data-accion-rol="editar" aria-label="Editar rol ${escaparHtml(rol.nombre_rol)}"
              class="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-50">Editar</button>
            <button type="button" data-accion-rol="borrar" aria-label="Borrar rol ${escaparHtml(rol.nombre_rol)}"
              class="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50">Borrar</button>
          </div>
        </div>`).join("") || '<p class="text-xs text-slate-500">No hay roles registrados.</p>';
    } catch (error) {
      if (consulta !== ultimaConsulta) return;
      roles = [];
      actualizarOpciones({}, "Roles no disponibles");
      listado.textContent = error.message;
    }
  }

  function limpiarFormulario() {
    idEdicion = null;
    formulario.reset();
    guardar.textContent = "Agregar rol";
    cancelar.hidden = true;
  }

  cancelar.addEventListener("click", limpiarFormulario);
  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    guardar.disabled = cancelar.disabled = true;
    try {
      const datos = { nombre_rol: formulario.elements.nombre_rol.value.trim() };
      const recurso = idEdicion === null ? "roles" : `roles/${idEdicion}`;
      const respuesta = await consultarApi(recurso, idEdicion === null ? "POST" : "PUT", datos);
      aviso.textContent = respuesta.message;
      limpiarFormulario();
      await Promise.all([cargarRoles(), cargarUsuarios()]);
    } catch (error) {
      aviso.textContent = error.message;
    } finally {
      guardar.disabled = cancelar.disabled = false;
    }
  });

  listado.addEventListener("click", async evento => {
    const boton = evento.target.closest("[data-accion-rol]");
    if (!boton) return;
    const id = boton.closest("[data-rol]").dataset.rol;
    const rol = roles.find(registro => String(registro.id_rol) === id);
    if (!rol) return;
    if (boton.dataset.accionRol === "editar") {
      idEdicion = rol.id_rol;
      formulario.elements.nombre_rol.value = rol.nombre_rol;
      guardar.textContent = "Actualizar rol";
      cancelar.hidden = false;
      formulario.elements.nombre_rol.focus();
      return;
    }

    if (!confirm(`¿Eliminar el rol ${rol.nombre_rol}?`)) return;
    boton.disabled = true;
    try {
      const respuesta = await consultarApi(`roles/${id}`, "DELETE");
      aviso.textContent = respuesta.message;
      if (idEdicion === rol.id_rol) limpiarFormulario();
      await Promise.all([cargarRoles(), cargarUsuarios()]);
    } catch (error) {
      aviso.textContent = error.message;
    } finally {
      boton.disabled = false;
    }
  });

  return cargarRoles;
}
