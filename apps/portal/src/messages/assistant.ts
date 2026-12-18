// Bilingual messages for the agent-first screen-aware assistant (EN / es-MX).
import { catalogue } from "../lib/i18n";

const en = {
  button: "Assistant",
  shortcut: "Ctrl .",
  title: "Agent assistant",
  subtitleOwner: "Platform owner · enabled by default",
  subtitleBusiness: "Business copilot · enabled for this business",
  close: "Close assistant",
  clear: "Clear",
  screenLabel: "Active screen",
  inspectContext: "Inspect context",
  hideContext: "Hide context",
  contextBytes: (chars: number) => `${chars} chars (~${Math.ceil(chars / 4)} tok)`,
  emptyTitle: "Ask about this screen or request an action",
  emptyBody: "Understands the current layout, widgets, and data using compact low-token context. Writes always ask for confirmation.",
  placeholder: "Ask about this screen, navigate, or propose a change…",
  send: "Send",
  thinking: "Thinking…",
  confirmTitle: "Proposed action",
  confirm: "Apply",
  applying: "Applying…",
  dismiss: "Dismiss",
  applied: "Applied",
  dismissed: "Dismissed",
  tokenLine: (model: string, input: number, output: number) =>
    input === 0 && output === 0 ? `${model} · 0 tokens` : `${model} · ${input} in · ${output} out`,
  errorFallback: "Could not complete that request. Try again.",
};

const es: typeof en = {
  button: "Asistente",
  shortcut: "Ctrl .",
  title: "Asistente IA",
  subtitleOwner: "Dueño de la plataforma · activo por defecto",
  subtitleBusiness: "Copiloto del negocio · activado para este negocio",
  close: "Cerrar asistente",
  clear: "Limpiar",
  screenLabel: "Pantalla actual",
  inspectContext: "Ver contexto",
  hideContext: "Ocultar contexto",
  contextBytes: (chars: number) => `${chars} chars (~${Math.ceil(chars / 4)} tok)`,
  emptyTitle: "Pregunta sobre esta pantalla o pide una acción",
  emptyBody: "Entiende el diseño actual, los widgets y los datos con contexto compacto de pocos tokens. Los cambios siempre piden confirmación.",
  placeholder: "Pregunta sobre esta pantalla, navega o propón un cambio…",
  send: "Enviar",
  thinking: "Pensando…",
  confirmTitle: "Acción propuesta",
  confirm: "Aplicar",
  applying: "Aplicando…",
  dismiss: "Descartar",
  applied: "Aplicado",
  dismissed: "Descartado",
  tokenLine: (model: string, input: number, output: number) =>
    input === 0 && output === 0 ? `${model} · 0 tokens` : `${model} · ${input} ent · ${output} sal`,
  errorFallback: "No se pudo completar la solicitud. Inténtalo de nuevo.",
};

export const assistantMessages = catalogue(en, es);
