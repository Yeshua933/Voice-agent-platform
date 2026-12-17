// Words on the business's Getting started checklist (billing plan B10).
import { catalogue } from "../lib/i18n";

const en = {
  title: "Getting started",
  testLabel: "Enter the number you’ll call from, including country code. Only that caller can reach the agent for 10 minutes during setup.",
  testButton: "Allow test calls",
  testReady: "Test calls enabled for 10 minutes. Call the agent’s number now with caller ID on.",
  testError: "Check the country code and setup steps, then try again.",
  intro: "A few steps before real callers reach your agent. Each one ticks itself when it is done.",
  progress: (done: number, total: number) => `${done} of ${total} done`,
  steps: {
    business_added: "Your business was added to the platform",
    owner_signed_in: "Sign in to your portal",
    knowledge: "Tell the agent your hours and services, then publish",
    greeting_privacy: "Add your privacy notice to the greeting",
    plan: "Choose a plan (starts with a free trial, no card)",
    phone_number: "Get a phone number for the agent (we assign it)",
    test_call: "Call your agent's number (or your forwarded line) and see the call appear here",
    team: "Add a teammate for follow-ups, or confirm you work alone",
  } as Record<string, string>,
  actions: { setup: "Continue setup", knowledge: "Open Knowledge", billing: "Choose a plan", team: "Add someone", numbers: "See numbers" },
  alone: "I handle follow-ups myself",
  doneBy: (when: string) => `Done ${when}`,
  goLive: "Go live",
  goLiveHelp: "When every check is done, real callers can reach your agent.",
  missing: (steps: string) => `Still missing: ${steps}`,
  ownerGoesLive: "The owner or an admin takes the business live.",
  live: "You're live. Real callers now reach your agent.",
};

const es: typeof en = {
  title: "Primeros pasos",
  testLabel: "Ingresa el número desde el que llamarás, con código de país. Solo ese número podrá llamar al agente durante 10 minutos mientras lo configuras.",
  testButton: "Permitir llamadas de prueba",
  testReady: "Pruebas habilitadas por 10 minutos. Llama al número del agente con el identificador de llamadas activado.",
  testError: "Revisa el código de país y los pasos de configuración e inténtalo de nuevo.",
  intro: "Unos pasos antes de que las llamadas reales lleguen a tu agente. Cada uno se marca solo cuando está listo.",
  progress: (done: number, total: number) => `${done} de ${total} listos`,
  steps: {
    business_added: "Tu negocio se agregó a la plataforma",
    owner_signed_in: "Entra a tu portal",
    knowledge: "Dile al agente tu horario y tus servicios, y publica",
    greeting_privacy: "Agrega tu aviso de privacidad al saludo",
    plan: "Elige un plan (empieza con una prueba gratis, sin tarjeta)",
    phone_number: "Consigue un número para el agente (nosotros lo asignamos)",
    test_call: "Llama al número de tu agente (o a tu línea desviada) y mira la llamada aparecer aquí",
    team: "Agrega a alguien para los seguimientos, o confirma que trabajas solo",
  } as Record<string, string>,
  actions: { setup: "Continuar configuración", knowledge: "Abrir Conocimiento", billing: "Elegir un plan", team: "Agregar a alguien", numbers: "Ver números" },
  alone: "Yo me encargo de los seguimientos",
  doneBy: (when: string) => `Listo ${when}`,
  goLive: "Empezar a atender",
  goLiveHelp: "Cuando todo esté listo, las llamadas reales llegan a tu agente.",
  missing: (steps: string) => `Falta: ${steps}`,
  ownerGoesLive: "El dueño o un administrador pone el negocio en marcha.",
  live: "Ya estás atendiendo. Las llamadas reales llegan a tu agente.",
};

export const onboardingMessages = catalogue(en, es);
