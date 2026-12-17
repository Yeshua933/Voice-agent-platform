// Words on the public sign-up pages (billing plan B13).
import { catalogue } from "../lib/i18n";

const en = {
  title: "Create your account",
  subtitle: "Set up an AI receptionist for your business. Free trial, no card.",
  closed: "Sign-up is by invitation for now. Enter the code your partner gave you.",
  businessName: "Business name",
  email: "Your email",
  phone: "Your business phone",
  phoneHelp: "With country code, e.g. +529981234567. One free trial per phone number.",
  country: "Country",
  inviteCode: "Invite code",
  submit: "Create my account",
  haveAccount: "Already have an account?",
  signIn: "Sign in",
  sent: (email: string) => `We sent a link to ${email}. Open it to create your account; it expires in 24 hours.`,
  reasons: {
    closed: "Sign-up needs an invite code right now. Check the code and try again.",
    unavailable: "Free trials are unavailable. Contact the team to set up a pilot.",
    delivery: "We could not send your verification email. Please try again later.",
    too_many: "Too many attempts. Try again in an hour.",
    has_account: "This email already has an account. Sign in instead.",
    trial_taken: "There is already a free trial for this email domain or phone number. Contact us if you think this is a mistake.",
    link_invalid: "This link is not valid or has expired. Sign up again to get a new one.",
  } as Record<string, string>,
  verifying: "Creating your account…",
  failed: "Something went wrong. Try the link again.",
  countries: { MX: "Mexico", US: "United States", CO: "Colombia", ES: "Spain", AR: "Argentina", CL: "Chile", PE: "Peru" } as Record<string, string>,
};

const es: typeof en = {
  title: "Crea tu cuenta",
  subtitle: "Configura una recepcionista con IA para tu negocio. Prueba gratis, sin tarjeta.",
  closed: "Por ahora el registro es por invitación. Escribe el código que te dio tu socio.",
  businessName: "Nombre del negocio",
  email: "Tu correo",
  phone: "Teléfono de tu negocio",
  phoneHelp: "Con código de país, p. ej. +529981234567. Una prueba gratis por número de teléfono.",
  country: "País",
  inviteCode: "Código de invitación",
  submit: "Crear mi cuenta",
  haveAccount: "¿Ya tienes cuenta?",
  signIn: "Entrar",
  sent: (email: string) => `Enviamos un enlace a ${email}. Ábrelo para crear tu cuenta; vence en 24 horas.`,
  reasons: {
    closed: "Por ahora el registro necesita un código de invitación. Revisa el código e inténtalo de nuevo.",
    unavailable: "Las pruebas gratis no están disponibles. Contacta al equipo para iniciar un piloto.",
    delivery: "No pudimos enviar el correo de verificación. Inténtalo más tarde.",
    too_many: "Demasiados intentos. Inténtalo de nuevo en una hora.",
    has_account: "Este correo ya tiene una cuenta. Mejor entra con él.",
    trial_taken: "Ya hay una prueba gratis para este dominio de correo o este teléfono. Escríbenos si crees que es un error.",
    link_invalid: "Este enlace no es válido o ya venció. Regístrate de nuevo para recibir otro.",
  } as Record<string, string>,
  verifying: "Creando tu cuenta…",
  failed: "Algo salió mal. Intenta abrir el enlace de nuevo.",
  countries: { MX: "México", US: "Estados Unidos", CO: "Colombia", ES: "España", AR: "Argentina", CL: "Chile", PE: "Perú" } as Record<string, string>,
};

export const signUpMessages = catalogue(en, es);
