import type { AgentLanguage, AgentStyle } from "./style.js";

/** The facts the agent may say about a business. Stored as `context_versions.profile`. */
export interface BusinessProfile {
  businessId: string;
  name: string;
  location: string;
  website: string;
  publicPhone: string;
  publishedHours: string;
  services: readonly string[];
  sectors: readonly string[];
  /** Answers the owner gave to questions callers ask (often from the gaps list). Optional. */
  faqs?: ReadonlyArray<{ question: string; answer: string }>;
  /**
   * Said in the greeting, e.g. that the call is transcribed and where the privacy notice is.
   * The wording is the owner's to approve (gate H2). Empty: the greeting is unchanged.
   */
  greetingDisclosure?: string;
  /** The language the agent speaks on calls. Empty: Mexican Spanish ("es-MX"). */
  language?: AgentLanguage;
  englishOnRequest?: boolean;
  /** How the agent talks (see STYLE_WORDS). Empty: "professional", the original agent. */
  style?: AgentStyle;
  /** The type of business, e.g. "pest_control": picks its answer templates (K3). Not sent to the agent. */
  industry?: string;
}
