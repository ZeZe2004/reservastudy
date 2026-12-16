(function () {
  "use strict";

  const rooms = [
    { id: "lounge", name: "Sala Lounge", capacity: 2, features: ["Silêncio", "Luz natural"], icon: "◒" },
    { id: "atelier", name: "Atelier", capacity: 4, features: ["Quadro branco", "Tomadas"], icon: "▤" },
    { id: "norte", name: "Sala Norte", capacity: 6, features: ["Ecrã", "Videoconferência"], icon: "▧" },
    { id: "jardim", name: "Sala Jardim", capacity: 8, features: ["Luz natural", "Mesa ampla"], icon: "⌂" }
  ];
  const domain = window.BookingDomain;
  const admin = window.AdminDomain;
  let account = null;
  const el = (id) => document.getElementById(id);
  const roomList = el("room-list");
  const form = el("booking-form");
  const dateInput = el("booking-date");
  const scheduleDate = el("schedule-date");
  const nameInput = el("student-name");
  const startInput = el("start-time");
  const endInput = el("end-time");
  const message = el("form-message");
  const reservationList = el("reservation-list");
  const countBadge = el("reservation-count");
  const today = localDateString(new Date());
  let bookings = [];
  let selectedRoomId = rooms[0].id;
  let storageAvailable = false;

  function localDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function showDate(value) {
    if (!domain.isCalendarDate(value)) return value;
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
  }

  async function api(path, data) {
    const options = data === undefined ? {} : {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)};
    const response = await fetch("api/" + path, options);
    if (response.status === 401 && account) { signedOut(); }
    const value = await response.json();
    if (!response.ok) throw new Error(value.error || "O pedido falhou.");
    return value;
  }
  async function reload() {
    bookings = await api("bookings");
    storageAvailable = true;
    refresh();
  }
  async function change(path, data = {}) {
    await api(path, data);
    await reload();
  }
  function signedOut() {
    account = null; bookings = []; storageAvailable = false;
    el("edit-dialog").close();
    el("account-bar").hidden = el("student-view").hidden = el("admin-view").hidden = true;
    el("auth-view").hidden = false;
    el("account-password").value = "";
    el("account-code").textContent = "";
    el("account-label").textContent = "";
    reservationList.replaceChildren(); el("admin-table-body").replaceChildren();
    setStudentMessage(""); setAdminMessage("");
  }
  async function session() {
    const result = await api("session");
    if (!result.user) { signedOut(); return; }
    account = result.user;
    await reload();
    el("auth-view").hidden = true;
    el("account-bar").hidden = false;
    el("nav-admin").hidden = account.role !== "admin";
    nameInput.value = account.name;
    el("account-label").textContent = account.name + " · " + (account.role === "admin" ? "Administrador" : "Estudante");
    el("account-code").textContent = account.email + " · " + account.id;
    showView(account.role === "admin" ? "admin" : "student");
  }
  function roomById(id) {
    return rooms.find((room) => room.id === id);
  }

  function tag(name, className, text) {
    const node = document.createElement(name);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function setStudentMessage(text, error = false) {
    message.textContent = text;
    message.classList.toggle("is-error", error);
  }

  function setAdminMessage(text, error = false) {
    const node = el("admin-message");
    node.textContent = text;
    node.classList.toggle("is-error", error);
  }

  function renderRooms() {
    roomList.replaceChildren();
    rooms.forEach((room) => {
      const button = tag("button", `room-card${room.id === selectedRoomId ? " is-selected" : ""}`);
      button.type = "button";
      button.dataset.roomId = room.id;
      button.setAttribute("aria-pressed", String(room.id === selectedRoomId));
      const content = tag("span", "room-content");
      content.append(tag("strong", "", room.name), tag("span", "room-capacity", `Até ${room.capacity} pessoas`),
        tag("span", "room-features", room.features.join(" · ")), tag("span", "room-status"));
      const check = tag("span", "room-check", room.id === selectedRoomId ? "✓" : "");
      check.setAttribute("aria-hidden", "true");
      button.append(content, check);
      button.addEventListener("click", () => {
        selectedRoomId = room.id;
        renderRooms();
        roomList.querySelector(".is-selected").focus();
        updateAvailability();
      });
      roomList.append(button);
    });
  }

  function renderReservations() {
    const visible = bookings.filter((booking) => booking.mine && booking.status === "booked" && booking.date === scheduleDate.value)
      .slice().sort((a, b) => a.start.localeCompare(b.start));
    countBadge.textContent = String(visible.length);
    reservationList.replaceChildren();
    if (!visible.length) {
      const empty = tag("div", "empty-state");
      empty.append(tag("strong", "", "Nenhuma reserva neste dia"));
      reservationList.append(empty);
      return;
    }
    visible.forEach((booking) => {
      const item = tag("article", "reservation-card");
      const info = tag("div", "reservation-main");
      info.append(tag("span", "reservation-time", `${booking.start} — ${booking.end}`),
        tag("strong", "", roomById(booking.roomId)?.name || "Sala indisponível"),
        tag("span", "reservation-student", booking.name));
      const cancel = tag("button", "button-text danger-text", "Cancelar");
      cancel.type = "button";
      cancel.addEventListener("click", async () => {
        try {
          await change("bookings/"+booking.id+"/cancel");
          setStudentMessage("Reserva cancelada com sucesso.");
        } catch (error) { setStudentMessage(error.message, true); }
      });
      item.append(info, cancel);
      reservationList.append(item);
    });
  }

  function updateAvailability() {
    const draft = { date: dateInput.value, start: startInput.value, end: endInput.value, name: "Estudante" };
    const currentDate = localDateString(new Date());
    const canCheck = storageAvailable && domain.validateBooking({ ...draft, roomId: selectedRoomId }, [], rooms, currentDate).valid;
    const availableRooms = new Set();
    for (const button of roomList.children) {
      const roomId = button.dataset.roomId;
      const available = canCheck && domain.validateBooking({ ...draft, roomId }, bookings, rooms, currentDate).valid;
      const status = button.querySelector(".room-status");
      status.textContent = canCheck ? (available ? "Disponível" : "Ocupada") : "";
      status.classList.toggle("is-unavailable", canCheck && !available);
      if (available) availableRooms.add(roomId);
    }
    const selectedRoom = roomById(selectedRoomId).name;
    el("availability-text").textContent = canCheck
      ? `${selectedRoom} · ${availableRooms.has(selectedRoomId) ? "disponível" : "ocupada"} das ${draft.start} às ${draft.end}`
      : "Escolhe uma data e um horário válidos para consultar a disponibilidade.";
  }

  async function submitBooking(event) {
    event.preventDefault();
    if (!storageAvailable) return;
    const candidate = {
      id: window.crypto && typeof window.crypto.randomUUID === "function"
        ? window.crypto.randomUUID() : `booking-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      roomId: selectedRoomId, name: nameInput.value, date: dateInput.value,
      start: startInput.value, end: endInput.value, status: "booked", demo: false
    };
    const validation = domain.validateBooking(candidate, bookings, rooms, localDateString(new Date()));
    if (!validation.valid) {
      const messages = {
        "invalid-name": "Indica um nome válido, até 80 caracteres.",
        "invalid-room": "Escolhe uma sala.", "invalid-date": "Escolhe uma data válida.",
        "past-date": "A data não pode estar no passado.",
        "invalid-time": "A hora de fim tem de ser posterior à de início.",
        "outside-hours": "As reservas são possíveis entre as 08:00 e as 21:00.",
        "room-conflict": "Esta sala já está reservada neste horário."
      };
      setStudentMessage(messages[validation.errors[0]] || "Verifica os dados da reserva.", true);
      return;
    }
    candidate.name = validation.name;
    try {
      await change("bookings", candidate);
      scheduleDate.value = candidate.date;
      renderReservations();
      setStudentMessage(`Reserva confirmada: ${roomById(candidate.roomId).name}, das ${candidate.start} às ${candidate.end}.`);
      nameInput.value = account.name;
      dateInput.value = localDateString(new Date());
      startInput.value = "14:00";
      endInput.value = "15:00";
      updateAvailability();
    } catch (error) { setStudentMessage("Não foi possível guardar a reserva: " + error.message, true); }
  }

  function showView(view) {
    if (!account) return;
    const isAdmin = view === "admin" && account.role === "admin";
    el("student-view").hidden = isAdmin;
    el("admin-view").hidden = !isAdmin;
    el("nav-student").classList.toggle("is-current", !isAdmin);
    el("nav-admin").classList.toggle("is-current", isAdmin);
    el("nav-student").setAttribute("aria-pressed", String(!isAdmin));
    el("nav-admin").setAttribute("aria-pressed", String(isAdmin));
    if (isAdmin) renderAdmin();
    if (window.location.hash !== (isAdmin ? "#admin" : "#estudante")) {
      history.replaceState(null, "", isAdmin ? "#admin" : "#estudante");
    }
    document.title = isAdmin ? "Administração — ReservaStudy" : "ReservaStudy — Salas de estudo";
  }

  function renderAdmin() {
    const stats = admin.getStats(bookings, localDateString(new Date()), rooms);
    el("stat-active").textContent = String(stats.active);
    el("stat-today").textContent = String(stats.today);
    el("stat-cancelled").textContent = String(stats.cancelled);
    el("stat-rooms").textContent = `${stats.usedRooms}/${rooms.length}`;
    el("admin-day-caption").textContent = showDate(localDateString(new Date()));

    const usage = el("room-usage");
    usage.replaceChildren();
    stats.occupancy.forEach((item) => {
      const card = tag("div", "usage-item");
      const header = tag("div", "usage-label");
      header.append(tag("strong", "", item.name), tag("span", "", `${item.percent}%`));
      const track = tag("div", "usage-track");
      const fill = tag("div", "usage-fill");
      fill.style.width = `${item.percent}%`;
      track.append(fill);
      card.append(header, track, tag("div", "usage-meta", `${item.count} ${item.count === 1 ? "reserva" : "reservas"} · ${(item.minutes / 60).toLocaleString("pt-PT", { maximumFractionDigits: 1 })} h`));
      usage.append(card);
    });

    const filtered = admin.filterBookings(bookings, {
      query: el("admin-search").value,
      roomId: el("admin-filter-room").value,
      status: el("admin-filter-status").value,
      date: el("admin-filter-date").value
    });
    el("admin-table-count").textContent = `${filtered.length} ${filtered.length === 1 ? "reserva encontrada" : "reservas encontradas"}`;
    const body = el("admin-table-body");
    body.replaceChildren();
    if (!filtered.length) {
      const row = tag("tr");
      const td = tag("td", "table-empty", "Nenhuma reserva corresponde aos filtros selecionados.");
      td.colSpan = 6;
      row.append(td);
      body.append(row);
    }
    filtered.forEach((booking) => {
      const row = tag("tr");
      const name = tag("td");
      name.append(tag("strong", "student-cell", booking.name), tag("span", "cell-subtle", booking.demo ? "Exemplo de demonstração" : "Reserva do estudante"));
      const status = tag("td");
      status.append(tag("span", booking.status === "booked" ? "status-pill active" : "status-pill cancelled", booking.status === "booked" ? "Ativa" : "Cancelada"));
      const actions = tag("td", "table-actions");
      const edit = tag("button", "table-action", "Editar");
      edit.type = "button";
      edit.addEventListener("click", () => openEdit(booking.id));
      const toggle = tag("button", booking.status === "booked" ? "table-action danger-text" : "table-action success-text", booking.status === "booked" ? "Cancelar" : "Reativar");
      toggle.type = "button";
      toggle.addEventListener("click", () => manageBooking(booking.id, booking.status === "booked" ? "cancel" : "restore"));
      const del = tag("button", "table-action danger-text", "Apagar");
      del.type = "button";
      del.addEventListener("click", () => manageBooking(booking.id, "delete"));
      actions.append(edit, toggle, del);
      row.append(name, tag("td", "", roomById(booking.roomId)?.name || booking.roomId),
        tag("td", "", showDate(booking.date)), tag("td", "mono", `${booking.start} – ${booking.end}`), status, actions);
      body.append(row);
    });
  }

  async function manageBooking(id, action) {
    if (action === "delete" && !window.confirm("Apagar definitivamente esta reserva?")) return;
    try {
      await change("bookings/"+id+"/"+action);
      setAdminMessage("Reserva atualizada.");
    } catch (error) { setAdminMessage(error.message,true); }
  }
  function openEdit(id) {
    const booking = bookings.find((item) => item.id === id);
    if (!booking) return;
    el("edit-id").value = booking.id;
    el("edit-name").value = booking.name;
    el("edit-room").value = booking.roomId;
    el("edit-date").value = booking.date;
    el("edit-start").value = booking.start;
    el("edit-end").value = booking.end;
    el("edit-error").textContent = "";
    el("edit-dialog").showModal();
  }

  async function saveEdit(event) {
    event.preventDefault();
    try {
      await change("bookings/"+el("edit-id").value+"/edit", {
        name:el("edit-name").value, roomId:el("edit-room").value, date:el("edit-date").value,
        start:el("edit-start").value, end:el("edit-end").value
      });
      el("edit-dialog").close();
      setAdminMessage("Alterações guardadas com sucesso.");
    } catch (error) { el("edit-error").textContent = error.message; }
  }

  function exportCsv() {
    try {
      const csv = admin.exportCsv(bookings, rooms);
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `reservastudy-reservas-${localDateString(new Date())}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setAdminMessage("Ficheiro CSV exportado com sucesso.");
    } catch (error) { setAdminMessage(error.message, true); }
  }

  function refresh() {
    renderRooms();
    renderReservations();
    updateAvailability();
    if (account?.role === "admin") renderAdmin();
  }

  function start() {
    dateInput.min = today;
    dateInput.value = today;
    scheduleDate.value = today;
    el("dashboard-date").textContent = new Intl.DateTimeFormat("pt-PT", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
    rooms.forEach((room) => {
      const filterOption = tag("option", "", room.name);
      filterOption.value = room.id;
      el("admin-filter-room").append(filterOption);
      const editOption = tag("option", "", room.name);
      editOption.value = room.id;
      el("edit-room").append(editOption);
    });
    form.addEventListener("submit", submitBooking);
    scheduleDate.addEventListener("change", renderReservations);
    dateInput.addEventListener("change", () => {
      if (!dateInput.value) return;
      scheduleDate.value = dateInput.value;
      renderReservations();
    });
    [dateInput, startInput, endInput].forEach((input) => input.addEventListener("change", updateAvailability));
    el("nav-student").addEventListener("click", () => showView("student"));
    el("nav-admin").addEventListener("click", () => showView("admin"));
    el("admin-new-booking").addEventListener("click", () => {
      showView("student");
      nameInput.focus();
    });
    ["admin-search", "admin-filter-room", "admin-filter-status", "admin-filter-date"].forEach((id) => {
      el(id).addEventListener(id === "admin-search" ? "input" : "change", renderAdmin);
    });
    el("admin-filter-reset").addEventListener("click", () => {
      for (const id of ["admin-search", "admin-filter-room", "admin-filter-status", "admin-filter-date"]) el(id).value = "";
      renderAdmin();
    });
    el("admin-export").addEventListener("click", exportCsv);
    el("edit-form").addEventListener("submit", saveEdit);
    el("edit-cancel").addEventListener("click", () => el("edit-dialog").close());
    let registering = false;
    el("auth-switch").addEventListener("click", () => {
      registering = !registering;
      el("auth-title").textContent = registering ? "Criar conta de estudante" : "Iniciar sessão";
      el("auth-submit").textContent = registering ? "Criar conta" : "Entrar";
      el("auth-switch").textContent = registering ? "Já tenho conta" : "Criar conta de estudante";
      el("name-field").hidden = !registering;
      el("account-name").required = registering;
      el("account-password").autocomplete = registering ? "new-password" : "current-password";
      el("account-password").minLength = registering ? 12 : 1;
      el("auth-message").textContent = registering ? "Usa pelo menos 12 caracteres na palavra-passe." : "";
    });
    el("auth-form").addEventListener("submit", async event => {
      event.preventDefault();
      el("auth-submit").disabled = true;
      try {
        await api(registering ? "register" : "login", {name:el("account-name").value, email:el("account-email").value,password:el("account-password").value});
        el("account-password").value = "";
        if (registering) el("auth-switch").click();
        el("auth-message").textContent = "";
        await session();
      } catch (error) { el("auth-message").textContent = error.message; }
      finally { el("auth-submit").disabled = false; }
    });
    el("logout").addEventListener("click", async () => {
      try { await api("logout",{}); signedOut(); }
      catch (error) { window.alert(error.message); }
    });
    window.addEventListener("focus", () => {
      if (account) reload().catch(error => setStudentMessage(error.message,true));
    });
    session().catch(() => { el("auth-message").textContent = "Abre o site através do servidor ReservaStudy."; });

  }

  start();
})();
