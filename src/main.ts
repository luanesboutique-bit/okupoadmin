const API_URL = "http://127.0.0.1:5001";

interface Colaborador {
  id: number;
  usuario_id: number;
  telefono: string;
  estado_verificacion: string;
  ine_frontal: string | null;
  ine_trasera: string | null;
  comprobante_domicilio: string | null;
  foto_selfie_ine: string | null;
}

let colaboradoresPendientes: Colaborador[] = [];
let colaboradorSeleccionado: Colaborador | null = null;
let authToken: string | null = localStorage.getItem("auth_token");

// Elementos del DOM
const loginSection = document.getElementById("login-section")!;
const dashboardSection = document.getElementById("dashboard-section")!;
const loginForm = document.getElementById("login-form") as HTMLFormElement;
const loginError = document.getElementById("login-error")!;
const tablaColaboradores = document.getElementById("tabla-colaboradores")!;
const tablaSolicitudes = document.getElementById("tabla-solicitudes")!;
const modalVerificacion = document.getElementById("modal-verificacion")!;
const closeButton = document.querySelector(".close-button")!;
const authStatus = document.getElementById("auth-status") || document.createElement('div');
const btnLogout = document.getElementById("btn-logout")!;

// Navegación
const navLinks = document.querySelectorAll(".nav-link");
const contentSections = document.querySelectorAll(".content-section");

// SQL Console
const sqlInput = document.getElementById("sql-input") as HTMLTextAreaElement;
const btnRunSql = document.getElementById("btn-run-sql")!;
const btnClearSql = document.getElementById("btn-clear-sql")!;
const sqlResultsContainer = document.getElementById("sql-results-container")!;

// Imágenes del modal
const imgIneFrontal = document.getElementById("img-ine-frontal") as HTMLImageElement;
const imgIneTrasera = document.getElementById("img-ine-trasera") as HTMLImageElement;
const imgComprobante = document.getElementById("img-comprobante") as HTMLImageElement;
const imgSelfie = document.getElementById("img-selfie") as HTMLImageElement;

// Elementos para gestión de precios
const selectCategoria = document.getElementById("select-categoria") as HTMLSelectElement;
const selectSubcategoria = document.getElementById("select-subcategoria") as HTMLSelectElement;
const inputPrecioNormal = document.getElementById("input-precio-normal") as HTMLInputElement;
const inputPrecioNocturno = document.getElementById("input-precio-nocturno") as HTMLInputElement;
const inputPrecioUrgente = document.getElementById("input-precio-urgente") as HTMLInputElement;
const btnGuardarPrecio = document.getElementById("btn-guardar-precio")!;

function parseJwt(token: string) {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));

    return JSON.parse(jsonPayload);
  } catch (e) {
    return null;
  }
}

async function login(event: Event) {
  event.preventDefault();
  const email = (document.getElementById("email") as HTMLInputElement).value;
  const password = (document.getElementById("password") as HTMLInputElement).value;

  loginError.classList.add("hidden");

  try {
    const response = await fetch(`${API_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ correo: email, contrasenna: password })
    });

    if (!response.ok) {
      throw new Error("Credenciales inválidas");
    }

    const token = await response.json();
    const payload = parseJwt(token);

    if (payload && payload.rol === "admin") {
      authToken = token;
      localStorage.setItem("auth_token", token);
      showDashboard();
    } else {
      throw new Error("No tienes permisos de administrador");
    }
  } catch (error: any) {
    loginError.textContent = error.message;
    loginError.classList.remove("hidden");
  }
}

function logout() {
  authToken = null;
  localStorage.removeItem("auth_token");
  showLogin();
}

function showLogin() {
  loginSection.classList.remove("hidden");
  dashboardSection.classList.add("hidden");
}

function showDashboard() {
  loginSection.classList.add("hidden");
  dashboardSection.classList.remove("hidden");
  switchSection("lista-pendientes");
}

function switchSection(sectionId: string) {
  contentSections.forEach(section => {
    section.classList.add("hidden");
  });
  document.getElementById(sectionId)?.classList.remove("hidden");

  navLinks.forEach(link => {
    link.classList.toggle("active", link.getAttribute("data-section") === sectionId);
  });

  if (sectionId === "lista-pendientes") {
    cargarPendientes();
  } else if (sectionId === "lista-solicitudes") {
    cargarSolicitudes();
  } else if (sectionId === "infrastructure-info") {
    cargarInfraestructura();
  }
}

async function cargarSolicitudes() {
  if (!authToken) return;
  tablaSolicitudes.innerHTML = "<div class='results-placeholder'>Cargando solicitudes...</div>";

  try {
    const response = await fetch(`${API_URL}/solicitudes`, {
      headers: { "Authorization": `Bearer ${authToken}` }
    });
    
    if (!response.ok) throw new Error("Error al cargar solicitudes");

    const solicitudes = await response.json();
    renderizarSolicitudes(solicitudes);
  } catch (error: any) {
    tablaSolicitudes.innerHTML = `<div style="color: #dc2626; padding: 1rem;">Error: ${error.message}</div>`;
  }
}

function renderizarSolicitudes(solicitudes: any[]) {
  if (solicitudes.length === 0) {
    tablaSolicitudes.innerHTML = "<div class='results-placeholder'>No hay solicitudes registradas.</div>";
    return;
  }

  tablaSolicitudes.innerHTML = solicitudes.map(sol => {
    let desgloseHtml = "";
    if (sol.detalles_adicionales) {
      try {
        const detalles = JSON.parse(sol.detalles_adicionales);
        if (detalles.desglose_financiero) {
          const d = detalles.desglose_financiero;
          
          // Cálculo de retenciones específicas para el técnico
          const isr_tecnico = d.total * 0.01; 
          const imss_tecnico = d.total * 0.015;
          const a_pagar_tecnico = d.reparto.tecnico - isr_tecnico - imss_tecnico;

          desgloseHtml = `
            <div class="financial-breakdown">
              <p style="font-size: 0.8rem; color: #666; margin-bottom: 10px;">
                * Los impuestos ISR/IMSS son retenciones que se pagan por cuenta del prestador al SAT/IMSS.
              </p>
              
              <p>💰 <b>Total Cobrado al Cliente: $${d.total.toFixed(2)}</b></p>
              <p style="color: #c2410c;">💳 Gasto Conekta: -$${d.gasto_conekta.toFixed(2)}</p>
              <p>✅ <b>Base para Reparto: $${d.base_reparto.toFixed(2)}</b></p>
              
              <div class="technician-detail" style="margin: 10px 0; padding: 10px; background: #e0f2fe; border-radius: 6px;">
                <p>👉 <b>Técnico (75%): $${d.reparto.tecnico.toFixed(2)}</b></p>
                <p style="margin-left: 15px; font-size: 0.85rem;">├─ ⚠️ RETENER ISR (1%): -$${isr_tecnico.toFixed(2)}</p>
                <p style="margin-left: 15px; font-size: 0.85rem;">└─ ⚠️ RETENER IMSS (1.5%): -$${imss_tecnico.toFixed(2)}</p>
                <p style="margin-left: 15px; font-weight: bold; color: #065f46;">└─ ✅ A PAGAR AL TÉCNICO: $${a_pagar_tecnico.toFixed(2)}</p>
              </div>

              <p>🏢 Empresa (15%): $${d.reparto.empresa.toFixed(2)}</p>
              <p>💎 D'Mayoral (5%): $${d.reparto.mayoral.toFixed(2)}</p>
              <p>🤝 Socio (5%): $${d.reparto.socio.toFixed(2)}</p>
              <hr>
              <p style="margin-bottom: 5px;">🧾 <b>Impuestos Globales: $${d.impuestos.total_impuestos.toFixed(2)}</b></p>
              <div style="margin-left: 15px; font-size: 0.85rem; color: #444;">
                <p>├─ 🏦 <b>SAT</b> (Se paga al Servicio de Administración Tributaria):</p>
                <p style="margin-left: 15px;">IVA (8%): $${d.impuestos.iva.toFixed(2)} | ISR: $${d.impuestos.isr.toFixed(2)} → <b>Total SAT: $${(d.impuestos.iva + d.impuestos.isr).toFixed(2)}</b></p>
                <p>└─ 🏥 <b>IMSS</b> (Se paga al Seguro Social): $${d.impuestos.imss.toFixed(2)}</p>
              </div>
              
              <p style="margin-top: 15px; font-size: 0.8rem; background: #fef3c7; padding: 8px; border-radius: 4px;">
                ℹ️ <b>LIQUIDACIÓN:</b> ${detalles.metodo_pago === 'tarjeta' ? 'Tarjetas → Se libera en 2 días hábiles' : 'Efectivo/SPEI → Disponible más rápido'}
              </p>
            </div>
          `;
        }
      } catch (e) {
        desgloseHtml = "<p><i>Detalles financieros no disponibles</i></p>";
      }
    }

    return `
      <div class="solicitud-card">
        <div class="solicitud-header">
          <span class="status-badge ${sol.estado.toLowerCase()}">${sol.estado}</span>
          <strong>Solicitud #${sol.id}</strong>
          <span class="fecha">${new Date(sol.fecha_creacion).toLocaleString()}</span>
        </div>
        <div class="solicitud-body">
          <p>📍 <b>Ubicación:</b> ${sol.calle || ''} ${sol.numero || ''}, ${sol.colonia || ''}</p>
          <p>📝 <b>Descripción:</b> ${sol.descripcion_detallada}</p>
          ${desgloseHtml}
        </div>
      </div>
    `;
  }).join("");
}

async function cargarInfraestructura() {
  if (!authToken) return;
  const infraContainer = document.getElementById("infrastructure-results")!;
  infraContainer.innerHTML = "<div class='results-placeholder'>Cargando estructura...</div>";

  try {
    // Consulta para obtener todas las tablas y sus columnas en MySQL
    const sql = `
      SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE 
      FROM information_schema.COLUMNS 
      WHERE TABLE_SCHEMA = 'finit'
      ORDER BY TABLE_NAME, ORDINAL_POSITION;
    `;

    const response = await fetch(`${API_URL}/admin/query`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "Authorization": `Bearer ${authToken}`
      },
      body: JSON.stringify({ sql })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.Error || "Error al cargar");

    renderInfraestructura(data);
  } catch (error: any) {
    infraContainer.innerHTML = `<div style="color: #dc2626; padding: 1rem;">Error: ${error.message}</div>`;
  }
}

function renderInfraestructura(data: any[]) {
  const infraContainer = document.getElementById("infrastructure-results")!;
  if (!data.length) {
    infraContainer.innerHTML = "<div class='results-placeholder'>No se encontró información.</div>";
    return;
  }

  // Agrupar por tabla
  const tables: Record<string, any[]> = {};
  data.forEach(row => {
    if (!tables[row.TABLE_NAME]) tables[row.TABLE_NAME] = [];
    tables[row.TABLE_NAME].push(row);
  });

  let html = "";
  for (const tableName in tables) {
    html += `
      <div class="table-card">
        <h3>${tableName}</h3>
        <div class="column-list">
          ${tables[tableName].map(col => `
            <div class="column-item">
              <span class="column-name">${col.COLUMN_NAME}</span>
              <span class="column-type">${col.DATA_TYPE}</span>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }
  infraContainer.innerHTML = html;
}

async function cargarPendientes() {
  if (!authToken) return;

  try {
    authStatus.textContent = "Cargando...";
    const response = await fetch(`${API_URL}/admin/colaboradores/pendientes`, {
      headers: { "Authorization": `Bearer ${authToken}` }
    });
    
    if (!response.ok) {
      if (response.status === 401) {
        authStatus.textContent = "🔴 Sesión expirada";
        logout();
      } else {
        authStatus.textContent = `🔴 Error: ${response.status}`;
      }
      return;
    }

    colaboradoresPendientes = await response.json();
    renderizarTabla();
    authStatus.textContent = "🟢 Conectado";
  } catch (error) {
    console.error("Error al cargar pendientes:", error);
    authStatus.textContent = "🔴 Error de conexión";
  }
}

function renderizarTabla() {
  if (colaboradoresPendientes.length === 0) {
    tablaColaboradores.innerHTML = "<p style='padding: 1rem;'>No hay colaboradores pendientes.</p>";
    return;
  }

  tablaColaboradores.innerHTML = colaboradoresPendientes.map(colab => `
    <div class="colaborador-card">
      <div class="colaborador-info">
        <h3>Colaborador #${colab.id}</h3>
        <p>Tel: ${colab.telefono} | Usuario ID: ${colab.usuario_id}</p>
      </div>
      <button class="btn-primary" onclick="window.verDetalle(${colab.id})">Ver Documentos</button>
    </div>
  `).join("");
}

(window as any).verDetalle = (id: number) => {
  colaboradorSeleccionado = colaboradoresPendientes.find(c => c.id === id) || null;
  if (!colaboradorSeleccionado) return;

  const fullUrl = (path: string | null) => path ? `${API_URL}${path}` : "https://via.placeholder.com/250?text=No+disponible";
  
  imgIneFrontal.src = fullUrl(colaboradorSeleccionado.ine_frontal);
  imgIneTrasera.src = fullUrl(colaboradorSeleccionado.ine_trasera);
  imgComprobante.src = fullUrl(colaboradorSeleccionado.comprobante_domicilio);
  imgSelfie.src = fullUrl(colaboradorSeleccionado.foto_selfie_ine);

  modalVerificacion.classList.remove("hidden");
};

async function procesarVerificacion(estado: "verificado" | "rechazado") {
  if (!colaboradorSeleccionado || !authToken) return;

  try {
    const response = await fetch(`${API_URL}/colaboradores/${colaboradorSeleccionado.id}/verificar`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "Authorization": `Bearer ${authToken}`
      },
      body: JSON.stringify({ 
        estado, 
        comentario: estado === "verificado" ? "Aprobado por administración" : "Documentación insuficiente" 
      })
    });

    if (response.ok) {
      modalVerificacion.classList.add("hidden");
      await cargarPendientes();
      alert(`Colaborador ${estado} con éxito.`);
    } else {
      alert("Error al procesar la verificación.");
    }
  } catch (error) {
    console.error("Error:", error);
    alert("Error de conexión al procesar.");
  }
}

async function runSqlQuery() {
  const sql = sqlInput.value.trim();
  if (!sql || !authToken) return;

  sqlResultsContainer.innerHTML = "<div class='results-placeholder'>Ejecutando consulta...</div>";

  try {
    const response = await fetch(`${API_URL}/admin/query`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "Authorization": `Bearer ${authToken}`
      },
      body: JSON.stringify({ sql })
    });

    const result = await response.json();

    if (!response.ok) {
      sqlResultsContainer.innerHTML = `<div style="color: #dc2626; padding: 1rem; background: #fee2e2; border-radius: 6px;">Error: ${result.Error || result.error || JSON.stringify(result)}</div>`;
      return;
    }

    renderSqlResults(result);
  } catch (error: any) {
    sqlResultsContainer.innerHTML = `<div style="color: #dc2626; padding: 1rem;">Error de conexión: ${error.message}</div>`;
  }
}

function renderSqlResults(data: any) {
  if (Array.isArray(data)) {
    if (data.length === 0) {
      sqlResultsContainer.innerHTML = "<div class='results-placeholder'>Consulta ejecutada. 0 filas devueltas.</div>";
      return;
    }

    const columns = Object.keys(data[0]);
    let html = "<table class='sql-table'><thead><tr>";
    columns.forEach(col => html += `<th>${col}</th>`);
    html += "</tr></thead><tbody>";

    data.forEach(row => {
      html += "<tr>";
      columns.forEach(col => {
        const val = row[col];
        html += `<td>${val === null ? '<em style="color:#ccc">null</em>' : val}</td>`;
      });
      html += "</tr>";
    });

    html += "</tbody></table>";
    sqlResultsContainer.innerHTML = html;
  } else {
    // Es una operacion (Insert/Update/Delete)
    sqlResultsContainer.innerHTML = `
      <div style="padding: 1rem; background: #f0fdf4; color: #166534; border-radius: 6px;">
        <strong>Operación exitosa</strong><br>
        Filas afectadas: ${data.filas_afectadas}<br>
        Último ID: ${data.ultimo_id_insertado}
      </div>
    `;
  }
}

const inputSubcatNombre = document.getElementById("input-subcat-nombre") as HTMLInputElement;
const btnCrearSubcat = document.getElementById("btn-crear-subcat")!;
const btnEditarSubcat = document.getElementById("btn-editar-subcat")!;
const btnEliminarSubcat = document.getElementById("btn-eliminar-subcat")!;

btnCrearSubcat.addEventListener("click", async () => {
    const categoria_id = parseInt(selectCategoria.value);
    const nombre = inputSubcatNombre.value;
    if (!categoria_id || !nombre) return alert("Selecciona categoría y nombre.");
    
    await fetch(`${API_URL}/subcategorias`, {
        method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${authToken}` },
        body: JSON.stringify({ categoria_id, nombre })
    });
    alert("Subcategoría creada.");
    cargarCategorias();
});

btnEditarSubcat.addEventListener("click", async () => {
    const id = parseInt(selectSubcategoria.value);
    const nombre = inputSubcatNombre.value;
    if (!id || !nombre) return alert("Selecciona subcategoría y nuevo nombre.");
    
    await fetch(`${API_URL}/subcategorias/${id}`, {
        method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${authToken}` },
        body: JSON.stringify({ nombre })
    });
    alert("Subcategoría actualizada.");
});

btnEliminarSubcat.addEventListener("click", async () => {
    const id = parseInt(selectSubcategoria.value);
    if (!id || !confirm("¿Seguro?")) return;
    
    await fetch(`${API_URL}/subcategorias/${id}/eliminar`, {
        method: "POST", headers: { "Authorization": `Bearer ${authToken}` }
    });
    alert("Subcategoría eliminada.");
    selectSubcategoria.innerHTML = "";
});

navLinks.forEach(link => {
  link.addEventListener("click", () => {
    const section = link.getAttribute("data-section");
    if (section) switchSection(section);
  });
});

async function cargarCategorias() {
    try {
        console.log("DEBUG: Intentando cargar categorías desde:", `${API_URL}/categorias`);
        const response = await fetch(`${API_URL}/categorias`);
        if (!response.ok) throw new Error(`Error HTTP: ${response.status}`);
        const cats = await response.json();
        console.log("DEBUG: Categorías recibidas:", cats);
        const catsFiltradas = cats.filter((c: any) => c.nombre.toLowerCase() !== 'otros servicios');
        selectCategoria.innerHTML = '<option value="">Selecciona categoría</option>' + 
            catsFiltradas.map((c: any) => `<option value="${c.id}">${c.nombre}</option>`).join("");
    } catch (error) { console.error("DEBUG: Error cargando categorías:", error); }
}

window.addEventListener("DOMContentLoaded", () => {
  cargarCategorias();

  selectCategoria.addEventListener("change", async () => {
      const catId = selectCategoria.value;
      console.log("DEBUG: Categoría seleccionada:", catId);
      if (!catId) { selectSubcategoria.innerHTML = ""; return; }
      try {
          const response = await fetch(`${API_URL}/categorias/${catId}/subcategorias`);
          console.log("DEBUG: Respuesta subcategorías:", response.status);
          const subcats = await response.json();
          console.log("DEBUG: Subcategorías recibidas:", subcats);
          selectSubcategoria.innerHTML = '<option value="">Selecciona subcategoría</option>' + 
              subcats.map((s: any) => `<option value="${s.id}">${s.nombre}</option>`).join("");
      } catch (error) {
          console.error("DEBUG: Error cargando subcategorías:", error);
      }
  });

  if (authToken) {
    const payload = parseJwt(authToken);
    if (payload && payload.rol === "admin" && payload.exp > Date.now() / 1000) {
      showDashboard();
    } else {
      logout();
    }
  } else {
    showLogin();
  }
  
  loginForm.addEventListener("submit", login);
  
  btnGuardarPrecio.addEventListener("click", async () => {
      const id = selectSubcategoria.value;
      if (!id) return alert("Selecciona subcategoría.");

      const precios = {
          normal: parseFloat(inputPrecioNormal.value),
          medio: parseFloat(inputPrecioNocturno.value),
          urgente: parseFloat(inputPrecioUrgente.value)
      };

      // Guardar en Flask (backend local)
      await fetch(`http://127.0.0.1:3000/api/precios`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ [id]: precios })
      });
      alert("Precios actualizados en Okupo.");
  });
});
