// Visible text for the call history screen (gate D2).
import { catalogue } from "../lib/i18n";
const en = {
  title: "Calls",
  filters: { status: "Status", from: "From", to: "To", search: "Search", searchPlaceholder: "Topic or last 4 digits", clear: "Clear" },
  status: {
    all: "All",
    ringing: "Ringing",
    live: "Live",
    ended: "Ended",
    failed: "Failed",
    abandoned: "Abandoned",
  } as Record<string, string>,
  columns: { started: "Started", caller: "Caller", status: "Status", duration: "Duration", topic: "Topic" },
  unknownCaller: "Unknown",
  noTopic: "—",
  empty: "No calls match these filters.",
  loading: "Loading calls…",
  count: (n: number) => (n === 1 ? "1 call" : `${n} calls`),
};

const es: typeof en = {
  title: "Llamadas",
  filters: { status: "Estado", from: "Desde", to: "Hasta", search: "Buscar", searchPlaceholder: "Tema o últimos 4 dígitos", clear: "Limpiar" },
  status: {
    all: "Todas",
    ringing: "Sonando",
    live: "En curso",
    ended: "Terminada",
    failed: "Fallida",
    abandoned: "Abandonada",
  } as Record<string, string>,
  columns: { started: "Inicio", caller: "Quién llamó", status: "Estado", duration: "Duración", topic: "Tema" },
  unknownCaller: "Desconocido",
  noTopic: "—",
  empty: "Ninguna llamada coincide con estos filtros.",
  loading: "Cargando llamadas…",
  count: (n: number) => (n === 1 ? "1 llamada" : `${n} llamadas`),
};

export const callsMessages = catalogue(en, es);
