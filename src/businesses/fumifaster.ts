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

export const fumifaster: BusinessProfile = {
  businessId: "fumifaster",
  name: "Fumifaster",
  location: "Ejido Norte, lote 1, manzana 42, Playa del Carmen, Quintana Roo, México",
  website: "https://fumifaster.com/",
  publicPhone: "+52 998 400 8805",
  publishedHours: "lunes a sábado, 07:00–20:00 (horario publicado, pendiente de confirmar)",
  services: ["control integral de plagas", "fumigación residencial y comercial", "desinfección"],
  sectors: ["hogares", "comercios", "hoteles", "escuelas", "hospitales", "edificios", "agricultura", "industria"],
};
