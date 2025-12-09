// Clase que simula un smart contract en memoria para tickets tokenizados,
// con persistencia básica en localStorage para compartir datos entre páginas.
class TrueTicketContract {
  constructor(storageKey = 'trueticket_state_v1') {
    this.storageKey = storageKey;
    this.events = [];
    this.tickets = [];
    this.eventIdCounter = 1;
    this.tokenIdCounter = 1;
    this.cargarEstado();
    if (!this.events.length) {
      this.semillaEventos();
      this.guardarEstado();
    }
  }

  cargarEstado() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      const data = JSON.parse(raw);
      this.events = data.events || [];
      this.tickets = data.tickets || [];
      this.eventIdCounter = data.eventIdCounter || (this.events.at(-1)?.id || 0) + 1;
      this.tokenIdCounter = data.tokenIdCounter || (this.tickets.at(-1)?.tokenId || 0) + 1;
    } catch (e) {
      console.warn('No se pudo cargar el estado, se usará uno nuevo', e);
    }
  }

  guardarEstado() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify({
        events: this.events,
        tickets: this.tickets,
        eventIdCounter: this.eventIdCounter,
        tokenIdCounter: this.tokenIdCounter,
      }));
    } catch (e) {
      console.warn('No se pudo guardar el estado', e);
    }
  }

  semillaEventos() {
    const hoy = new Date().toISOString().split('T')[0];
    this.crearEvento('Real Sociedad vs X', hoy, 'Reale Arena', 39313, false);
    this.crearEvento('Athletic Club vs Y', hoy, 'San Mamés', 53331, false);
    this.crearEvento('Deportivo Alavés vs Z', hoy, 'Mendizorrotza', 19840, false);
    this.crearEvento('Osasuna vs W', hoy, 'El Sadar', 23500, false);
  }

  // Crea un nuevo evento
  crearEvento(nombre, fecha, estadio, aforoMaximo, persist = true) {
    const nuevo = {
      id: this.eventIdCounter++,
      nombre,
      fecha,
      estadio,
      aforoMaximo: Number(aforoMaximo),
      entradasEmitidas: 0,
    };
    this.events.push(nuevo);
    if (persist) this.guardarEstado();
    return nuevo;
  }

  // Emite un ticket (token) para un evento si hay aforo
  emitirTicket(eventId, propietario) {
    const ev = this.events.find(e => e.id === Number(eventId));
    if (!ev) throw new Error('Evento no encontrado');
    if (ev.entradasEmitidas >= ev.aforoMaximo) throw new Error('Aforo completo');
    const ticket = {
      tokenId: this.tokenIdCounter++,
      eventId: ev.id,
      propietario,
      estado: 'activa',
    };
    this.tickets.push(ticket);
    ev.entradasEmitidas += 1;
    this.guardarEstado();
    return ticket;
  }

  // Cambia de propietario un ticket
  transferirTicket(tokenId, nuevoPropietario) {
    const tk = this.tickets.find(t => t.tokenId === Number(tokenId));
    if (!tk) throw new Error('Ticket no encontrado');
    tk.propietario = nuevoPropietario;
    this.guardarEstado();
    return tk;
  }

  // Valida un ticket en el torno
  validarEntrada(tokenId) {
    const tk = this.tickets.find(t => t.tokenId === Number(tokenId));
    if (!tk) throw new Error('Ticket no encontrado');
    if (tk.estado === 'usada') throw new Error('El ticket ya fue usado');
    tk.estado = 'usada';
    this.guardarEstado();
    return tk;
  }

  obtenerTicketsDeUsuario(propietario) {
    return this.tickets.filter(t => t.propietario === propietario);
  }

  obtenerEventos() {
    return [...this.events];
  }

  obtenerDetalleEvento(eventId) {
    return this.events.find(e => e.id === Number(eventId));
  }
}

// --- Estado compartido ---
const contract = new TrueTicketContract();
let usuarioActual = localStorage.getItem('trueticket_user') || 'usuarioDemo@correo.com';
const feedbackEl = document.getElementById('feedback');
const page = document.body.dataset.page || 'landing';

function guardarUsuario(nombre) {
  usuarioActual = nombre;
  localStorage.setItem('trueticket_user', usuarioActual);
}

// --- Helpers de UI ---
function mostrarFeedback(msg, tipo = 'success') {
  if (!feedbackEl) return;
  feedbackEl.textContent = msg;
  feedbackEl.className = `feedback ${tipo}`;
  if (msg) {
    setTimeout(() => { feedbackEl.textContent = ''; feedbackEl.className = 'feedback'; }, 3000);
  }
}

function renderEventos() {
  const list = document.getElementById('eventsList');
  if (!list) return;
  list.innerHTML = '';
  contract.obtenerEventos().forEach(ev => {
    const card = document.createElement('div');
    card.className = 'card';
    const ocupacion = Math.round((ev.entradasEmitidas / ev.aforoMaximo) * 100) || 0;
    card.innerHTML = `
      <h4>${ev.nombre}</h4>
      <p class="muted">${ev.estadio} · ${ev.fecha}</p>
      <div class="stat"><span>Aforo</span><span>${ev.aforoMaximo.toLocaleString('es-ES')}</span></div>
      <div class="stat"><span>Emitidas</span><span>${ev.entradasEmitidas.toLocaleString('es-ES')}</span></div>
      <div class="stat"><span>Ocupación</span><span>${ocupacion}%</span></div>
      <button data-event="${ev.id}">Comprar entrada</button>
    `;
    card.querySelector('button').addEventListener('click', () => {
      try {
        contract.emitirTicket(ev.id, usuarioActual);
        renderEventos();
        renderMisTickets();
        renderClubEventos();
        mostrarFeedback('Entrada emitida correctamente', 'success');
      } catch (err) {
        mostrarFeedback(err.message, 'error');
      }
    });
    list.appendChild(card);
  });
}

function renderMisTickets() {
  const list = document.getElementById('myTickets');
  if (!list) return;
  list.innerHTML = '';
  const tickets = contract.obtenerTicketsDeUsuario(usuarioActual);
  if (!tickets.length) {
    const empty = document.createElement('div');
    empty.className = 'card';
    empty.innerHTML = '<p class="muted">Aún no tienes entradas.</p>';
    list.appendChild(empty);
    return;
  }
  tickets.forEach(tk => {
    const ev = contract.obtenerDetalleEvento(tk.eventId);
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <h4>Ticket #${tk.tokenId}</h4>
      <p class="muted">${ev.nombre} · ${ev.fecha}</p>
      <div class="stat"><span>Estadio</span><span>${ev.estadio}</span></div>
      <div class="stat"><span>Estado</span><span class="tag ${tk.estado === 'usada' ? 'used' : 'active'}">${tk.estado.toUpperCase()}</span></div>
    `;
    list.appendChild(card);
  });
}

function renderClubEventos() {
  const list = document.getElementById('clubEvents');
  if (!list) return;
  list.innerHTML = '';
  contract.obtenerEventos().forEach(ev => {
    const ocupacion = ev.aforoMaximo ? Math.round((ev.entradasEmitidas / ev.aforoMaximo) * 100) : 0;
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <h4>${ev.nombre}</h4>
      <p class="muted">${ev.estadio} · ${ev.fecha}</p>
      <div class="stat"><span>Aforo máx.</span><span>${ev.aforoMaximo.toLocaleString('es-ES')}</span></div>
      <div class="stat"><span>Emitidas</span><span>${ev.entradasEmitidas.toLocaleString('es-ES')}</span></div>
      <div class="stat"><span>Ocupación</span><span>${ocupacion}%</span></div>
    `;
    list.appendChild(card);
  });
}

// --- Inicialización por página ---
function initUsuario() {
  const userInput = document.getElementById('userInput');
  if (userInput) userInput.value = usuarioActual;
  const changeUserBtn = document.getElementById('changeUserBtn');
  changeUserBtn?.addEventListener('click', () => {
    const value = userInput.value.trim() || 'usuarioAnonimo';
    guardarUsuario(value);
    renderMisTickets();
    mostrarFeedback(`Usuario cambiado a ${usuarioActual}`, 'success');
  });
  renderEventos();
  renderMisTickets();
}

function initClub() {
  const eventForm = document.getElementById('eventForm');
  eventForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const nombre = document.getElementById('eventName').value.trim();
    const fecha = document.getElementById('eventDate').value;
    const estadio = document.getElementById('eventStadium').value.trim();
    const aforo = Number(document.getElementById('eventCapacity').value);
    if (!nombre || !fecha || !estadio || !aforo) {
      mostrarFeedback('Completa todos los campos', 'error');
      return;
    }
    contract.crearEvento(nombre, fecha, estadio, aforo);
    e.target.reset();
    renderEventos();
    renderClubEventos();
    mostrarFeedback('Evento creado correctamente', 'success');
  });

  const validateBtn = document.getElementById('validateBtn');
  validateBtn?.addEventListener('click', () => {
    const tokenId = Number(document.getElementById('tokenValidate').value);
    if (!tokenId) {
      mostrarFeedback('Introduce un tokenId válido', 'error');
      return;
    }
    try {
      contract.validarEntrada(tokenId);
      renderMisTickets();
      renderClubEventos();
      mostrarFeedback('Entrada validada en el torno', 'success');
    } catch (err) {
      mostrarFeedback(err.message, 'error');
    }
  });

  renderClubEventos();
}

// Render específico según la página
if (page === 'usuario') {
  initUsuario();
} else if (page === 'club') {
  initClub();
} else {
  // landing: solo garantiza que haya datos iniciales
  contract.guardarEstado();
}
