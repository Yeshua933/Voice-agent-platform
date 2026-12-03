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
}
