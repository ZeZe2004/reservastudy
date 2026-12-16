"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const admin = require("../src/admin-domain.js");
const bookingDomain = require("../src/booking-domain.js");

const rooms = [{ id: "lounge", name: "Sala Lounge" }, { id: "norte", name: "Sala Norte" }];
const today = "2099-05-10";
const bookings = [
  { id: "a1", name: "Ana", roomId: "lounge", date: today, start: "10:00", end: "11:30", status: "booked" },
  { id: "b2", name: "Bruno", roomId: "norte", date: "2099-05-11", start: "09:00", end: "10:00", status: "booked" },
  { id: "c3", name: "Carla", roomId: "lounge", date: today, start: "12:00", end: "13:00", status: "cancelled" }
];

test("filtra por texto, sala, estado e data e ordena da data mais recente", () => {
  assert.deepEqual(admin.filterBookings(bookings, {}).map((b) => b.id), ["b2", "a1", "c3"]);
  assert.deepEqual(admin.filterBookings(bookings, { query: "  ANA " }).map((b) => b.id), ["a1"]);
  assert.deepEqual(admin.filterBookings(bookings, { roomId: "lounge", status: "cancelled" }).map((b) => b.id), ["c3"]);
  assert.deepEqual(admin.filterBookings(bookings, { date: "2099-05-11" }).map((b) => b.id), ["b2"]);
});

test("calcula estatísticas e ocupação do dia", () => {
  const stats = admin.getStats(bookings, today, rooms);
  assert.equal(stats.total, 3);
  assert.equal(stats.active, 2);
  assert.equal(stats.cancelled, 1);
  assert.equal(stats.today, 1);
  assert.equal(stats.usedRooms, 1);
  assert.deepEqual(stats.occupancy[0], { roomId: "lounge", name: "Sala Lounge", minutes: 90, percent: 12, count: 1 });
  assert.equal(stats.occupancy[1].minutes, 0);
});

test("cancela e reativa reservas respeitando conflitos", () => {
  const canceladas = admin.cancelBooking(bookings, "a1");
  assert.equal(canceladas.find((b) => b.id === "a1").status, "cancelled");
  assert.throws(() => admin.cancelBooking(bookings, "c3"), /já não está ativa/);
  const reativadas = admin.restoreBooking(bookings, "c3", rooms, today, bookingDomain);
  assert.equal(reativadas.find((b) => b.id === "c3").status, "booked");
  assert.throws(() => admin.restoreBooking(bookings, "a1", rooms, today, bookingDomain), /não está cancelada/);
  const conflito = [...bookings, { ...bookings[0], id: "d4", status: "cancelled" }];
  assert.throws(() => admin.restoreBooking(conflito, "d4", rooms, today, bookingDomain), /room-conflict/);
});

test("edita e remove reservas", () => {
  const editadas = admin.updateBooking(bookings, "a1", { name: "  Ana Maria ", start: "14:00", end: "15:00" }, rooms, today, bookingDomain);
  assert.equal(editadas.find((b) => b.id === "a1").name, "Ana Maria");
  assert.throws(() => admin.updateBooking(bookings, "zz", {}, rooms, today, bookingDomain), /não encontrada/);
  assert.throws(() => admin.updateBooking(bookings, "a1", { start: "20:00", end: "22:00" }, rooms, today, bookingDomain), /outside-hours/);
  assert.deepEqual(admin.removeBooking(bookings, "b2").map((b) => b.id), ["a1", "c3"]);
  assert.throws(() => admin.removeBooking(bookings, "zz"), /não encontrada/);
});

test("exporta CSV com BOM, separador ; e proteção contra fórmulas", () => {
  const csv = admin.exportCsv([{ ...bookings[0], name: "=HYPERLINK(\"x\")" }, { ...bookings[2], roomId: "desconhecida" }], rooms);
  assert.ok(csv.startsWith("﻿\"ID\";\"Nome\""));
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  assert.match(csv, /"Sala Lounge";"2099-05-10";"10:00";"11:30";"Ativa"/);
  assert.match(csv, /"desconhecida";"2099-05-10";"12:00";"13:00";"Cancelada"/);
});
