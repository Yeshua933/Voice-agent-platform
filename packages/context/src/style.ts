// The agent's spoken language and style (how it talks to callers). Both are per business and
// stored in the Knowledge profile. The words here are what callers hear, so they live beside the
// prompt, in the agent's language, not in the portal's messages files.
import type { BusinessProfile } from "./profile.js";

export const AGENT_LANGUAGES = ["es-MX", "en-US"] as const;
export type AgentLanguage = (typeof AGENT_LANGUAGES)[number];
/** Mexican Spanish unless the business chose otherwise. */
export const DEFAULT_AGENT_LANGUAGE: AgentLanguage = "es-MX";

export const AGENT_STYLES = ["professional", "warm", "brief", "services"] as const;
export type AgentStyle = (typeof AGENT_STYLES)[number];
/** The original agent: "professional" adds nothing to the instructions. */
export const DEFAULT_AGENT_STYLE: AgentStyle = "professional";

export const agentLanguage = (p: Pick<BusinessProfile, "language">): AgentLanguage =>
  p.language && (AGENT_LANGUAGES as readonly string[]).includes(p.language) ? p.language : DEFAULT_AGENT_LANGUAGE;
export const agentStyle = (p: Pick<BusinessProfile, "style">): AgentStyle =>
  p.style && (AGENT_STYLES as readonly string[]).includes(p.style) ? p.style : DEFAULT_AGENT_STYLE;

/** The speech-to-text language code for the caller's audio. */
export const transcriptionLanguage = (language: AgentLanguage): string => (language === "en-US" ? "en" : "es");

interface StyleWords {
  /** Added to the instructions; empty for the default style. */
  instruction: string;
  greeting: (name: string, disclosure: string) => string;
  /** A sample exchange shown in the portal: the same question for every style. */
  sample: (firstService: string) => { question: string; answer: string };
}

const join = (...parts: string[]) => parts.filter(Boolean).join(" ");

export const STYLE_WORDS: Record<AgentLanguage, Record<AgentStyle, StyleWords>> = {
  "es-MX": {
    professional: {
      instruction: "",
      greeting: (name, d) => join(`Hola, gracias por llamar a ${name}. Soy el asistente virtual.`, d, "¿En qué le puedo ayudar?"),
      sample: () => ({ question: "¿Cuánto cuesta el servicio?", answer: "No tengo precios confirmados. Para una cotización, le recomiendo llamar al teléfono publicado del negocio." }),
    },
    warm: {
      instruction: "Estilo: cálido y cercano. Habla con amabilidad, muestra empatía si la persona tiene un problema y trátala de usted.",
      greeting: (name, d) => join(`¡Hola! Qué gusto que llame a ${name}. Soy el asistente virtual.`, d, "Cuénteme, ¿en qué le puedo ayudar?"),
      sample: () => ({ question: "¿Cuánto cuesta el servicio?", answer: "¡Con gusto le ayudo! No tengo los precios a la mano, pero si llama a nuestro teléfono publicado, ahí le dan su cotización." }),
    },
    brief: {
      instruction: "Estilo: breve y directo. Contesta en una o dos frases cortas, sin rodeos, y trata a la persona de usted.",
      greeting: (name, d) => join(`Gracias por llamar a ${name}. Habla el asistente virtual.`, d, "¿En qué le ayudo?"),
      sample: () => ({ question: "¿Cuánto cuesta el servicio?", answer: "No tengo precios. Para cotizar, llame al teléfono publicado." }),
    },
    services: {
      instruction:
        "Estilo: orientado a servicios. Cuando venga al caso, menciona el servicio anunciado que mejor responde a lo que la persona necesita e invítala a comunicarse al teléfono publicado. Nunca presiones ni inventes ofertas, descuentos o precios. Trata a la persona de usted.",
      greeting: (name, d) => join(`¡Hola! Gracias por llamar a ${name}. Soy el asistente virtual.`, d, "¿Qué servicio está buscando?"),
      sample: (service) => ({
        question: "¿Cuánto cuesta el servicio?",
        answer: `No tengo precios confirmados, pero por lo que me cuenta, nuestro servicio de ${service.toLowerCase()} podría ser lo que busca. Llame al teléfono publicado y ahí le dan su cotización.`,
      }),
    },
  },
  "en-US": {
    professional: {
      instruction: "",
      greeting: (name, d) => join(`Hello, thank you for calling ${name}. I'm the virtual assistant.`, d, "How can I help you?"),
      sample: () => ({ question: "How much does the service cost?", answer: "I don't have confirmed prices. For a quote, please call the business's published phone number." }),
    },
    warm: {
      instruction: "Style: warm and friendly. Be kind, show empathy when the caller has a problem, and stay polite.",
      greeting: (name, d) => join(`Hi there! Thanks so much for calling ${name}. I'm the virtual assistant.`, d, "What can I help you with today?"),
      sample: () => ({ question: "How much does the service cost?", answer: "Happy to help! I don't have prices on hand, but if you call our published number they'll give you a quote." }),
    },
    brief: {
      instruction: "Style: brief and direct. Answer in one or two short sentences, without filler.",
      greeting: (name, d) => join(`Thanks for calling ${name}. This is the virtual assistant.`, d, "How can I help?"),
      sample: () => ({ question: "How much does the service cost?", answer: "I don't have prices. Please call the published number for a quote." }),
    },
    services: {
      instruction:
        "Style: service-focused. When it fits, mention the advertised service that best matches what the caller needs and invite them to call the published phone number. Never pressure the caller or make up offers, discounts or prices.",
      greeting: (name, d) => join(`Hi! Thanks for calling ${name}. I'm the virtual assistant.`, d, "What service are you looking for?"),
      sample: (service) => ({
        question: "How much does the service cost?",
        answer: `I don't have confirmed prices, but from what you describe, our ${service.toLowerCase()} service may be what you need. Call our published number and they'll give you a quote.`,
      }),
    },
  },
};

/** What the agent would answer to a sample question, in the business's language and style. */
export function styleSample(profile: Pick<BusinessProfile, "services">, language: AgentLanguage, style: AgentStyle) {
  const first = profile.services.find((s) => s.trim() && !/^pendiente/i.test(s.trim())) ?? (language === "en-US" ? "Pest control" : "Fumigación");
  return STYLE_WORDS[language][style].sample(first.trim());
}
