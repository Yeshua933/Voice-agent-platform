// Words for choosing the agent's spoken language and style (Knowledge and onboarding wizard).
// The samples themselves are what callers hear, so they come from @vap/context in the agent's language.
import { catalogue } from "../lib/i18n";

const en = {
  englishOnRequest: "Switch to English when the caller asks",
  language: "Language the agent speaks",
  languageHelp: "Callers hear this language, whatever language this portal shows.",
  languages: { "es-MX": "Spanish (Mexico)", "en-US": "English (US)" } as Record<string, string>,
  style: "How the agent talks",
  styleHelp: "Every style follows the same rules: no invented prices, appointments or availability.",
  styles: {
    professional: { name: "Professional", description: "Polite and clear. The original agent." },
    warm: { name: "Warm", description: "Friendly and caring, for callers with a problem." },
    brief: { name: "Brief", description: "Short answers, for busy callers." },
    services: { name: "Service-focused", description: "Points callers to the service that fits their need." },
  } as Record<string, { name: string; description: string }>,
  sampleGreeting: "Greeting",
  sampleQuestion: "Caller",
  sampleAnswer: "Agent",
  chosen: "Chosen",
};

const es: typeof en = {
  englishOnRequest: "Cambiar a inglés si la persona lo pide",
  language: "Idioma en que habla el agente",
  languageHelp: "Quien llama escucha este idioma, sin importar el idioma de este portal.",
  languages: { "es-MX": "Español (México)", "en-US": "Inglés (EE. UU.)" },
  style: "Cómo habla el agente",
  styleHelp: "Todos los estilos siguen las mismas reglas: no inventan precios, citas ni disponibilidad.",
  styles: {
    professional: { name: "Profesional", description: "Amable y claro. El agente original." },
    warm: { name: "Cálido", description: "Cercano y empático, para quien llama con un problema." },
    brief: { name: "Breve", description: "Respuestas cortas, para quien tiene prisa." },
    services: { name: "Orientado a servicios", description: "Guía a quien llama al servicio que le conviene." },
  },
  sampleGreeting: "Saludo",
  sampleQuestion: "Cliente",
  sampleAnswer: "Agente",
  chosen: "Elegido",
};

export const agentStyleMessages = catalogue(en, es);
