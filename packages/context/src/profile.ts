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
}
