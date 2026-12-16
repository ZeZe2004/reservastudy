(function (root, factory) {
  const domain = factory();
  if (typeof module === "object" && module.exports) module.exports = domain;
  root.AdminDomain = domain;
})(typeof globalThis === "undefined" ? this : globalThis, function () {
  "use strict";

  function filterBookings(bookings, filters) {
    const query = String(filters.query || "").trim().toLocaleLowerCase("pt-PT");
    return bookings.filter((booking) => {
      const searchable = `${booking.name} ${booking.roomId} ${booking.id}`.toLocaleLowerCase("pt-PT");
      return (!query || searchable.includes(query))
        && (!filters.roomId || booking.roomId === filters.roomId)
        && (!filters.status || booking.status === filters.status)
        && (!filters.date || booking.date === filters.date);
    }).slice().sort((a, b) => b.date.localeCompare(a.date) || a.start.localeCompare(b.start));
  }

  function getStats(bookings, today, rooms) {
    const active = bookings.filter((booking) => booking.status === "booked");
    const todayActive = active.filter((booking) => booking.date === today);
    const usedRooms = new Set(todayActive.map((booking) => booking.roomId));
    const occupancy = rooms.map((room) => {
      const minutes = todayActive.filter((booking) => booking.roomId === room.id).reduce((total, booking) => {
        const [startHours, startMinutes] = booking.start.split(":").map(Number);
        const [endHours, endMinutes] = booking.end.split(":").map(Number);
        return total + Math.max(0, ((endHours * 60 + endMinutes) - (startHours * 60 + startMinutes)));
      }, 0);
      return { roomId: room.id, name: room.name, minutes, percent: Math.min(100, Math.round((minutes / 780) * 100)), count: todayActive.filter((booking) => booking.roomId === room.id).length };
    });
    return { total: bookings.length, active: active.length, today: todayActive.length,
      cancelled: bookings.length - active.length, usedRooms: usedRooms.size, occupancy };
  }

  function cancelBooking(bookings, id) {
    const booking = bookings.find((item) => item.id === id);
    if (!booking || booking.status !== "booked") throw new Error("Esta reserva já não está ativa.");
    return bookings.map((item) => item.id === id ? { ...item, status: "cancelled" } : item);
  }

  function restoreBooking(bookings, id, rooms, today, bookingDomain) {
    const booking = bookings.find((item) => item.id === id);
    if (!booking || booking.status !== "cancelled") throw new Error("Esta reserva não está cancelada.");
    const updated = { ...booking, status: "booked" };
    const other = bookings.filter((item) => item.id !== id);
    const validation = bookingDomain.validateBooking(updated, other, rooms, today);
    if (!validation.valid) throw new Error("Não é possível reativar: "+ validation.errors.join(", ") + ".");
    return bookings.map((item) => item.id === id ? updated : item);
  }

  function updateBooking(bookings, id, values, rooms, today, bookingDomain) {
    const old = bookings.find((item) => item.id === id);
    if (!old) throw new Error("Reserva não encontrada.");
    const updated = { ...old, ...values };
    // Reservas canceladas mantêm o estado quando editadas.
    const validation = bookingDomain.validateBooking(updated, bookings.filter((item) => item.id !== id), rooms, today);
    if (!validation.valid) throw new Error("Não foi possível guardar: "+ validation.errors.join(", ") + ".");
    updated.name = validation.name;
    return bookings.map((item) => item.id === id ? updated : item);
  }

  function removeBooking(bookings, id) {
    if (!bookings.some((item) => item.id === id)) throw new Error("Reserva não encontrada.");
    return bookings.filter((item) => item.id !== id);
  }

  function exportCsv(bookings, rooms) {
    const roomName = new Map(rooms.map((room) => [room.id, room.name]));
    // Impede a execução de fórmulas ao abrir CSV num programa de folhas de cálculo.
    function safe(value) {
      const raw = String(value ?? "");
      const cleaned = /^\s*[=+@-]/.test(raw) ? `'${raw}` : raw;
      return `"${cleaned.replace(/"/g, '""')}"`;
    }
    const rows = [["ID", "Nome", "Sala", "Data", "Inicio", "Fim", "Estado"],
      ...bookings.map((booking) => [booking.id, booking.name, roomName.get(booking.roomId) || booking.roomId,
        booking.date, booking.start, booking.end, booking.status === "booked" ? "Ativa" : "Cancelada"])];
    return "\uFEFF" + rows.map((row) => row.map(safe).join(";")).join("\r\n") + "\r\n";
  }

  return { filterBookings, getStats, cancelBooking, restoreBooking, updateBooking, removeBooking, exportCsv };
});
