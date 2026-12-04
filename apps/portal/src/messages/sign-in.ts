import { catalogue } from "../lib/i18n";
const en = {
  title: "Sign in",
  subtitle: "Use the email your business added you with.",
  product: "Call portal",
  tagline: "Every call your AI agent answers, live: what was said, how it went, and who needs a call back.",
  points: ["Live transcripts as calls happen", "A score and reasons for every call", "Follow-ups your team works through"],
  email: "Email",
  emailPlaceholder: "name@business.com",
  send: "Email me a sign-in link",
  sent: "Check your email for a sign-in link. It works once and expires soon.",
  devHint: "In development the link is printed in the portal's server console.",
  failed: "We couldn't send the link. Check the address and try again.",
  password: "Password",
  signIn: "Sign in",
  wrongPassword: "Wrong email or password.",
  devPasswordNote: "Password sign-in works in development only.",
  orLink: "or",
  dev: "Development",
};

const es: typeof en = {
  title: "Iniciar sesión",
  subtitle: "Usa el correo con el que tu negocio te agregó.",
  product: "Portal de llamadas",
  tagline: "Cada llamada que contesta tu agente de IA, en vivo: qué se dijo, cómo salió y a quién hay que devolverle la llamada.",
  points: ["Transcripciones en vivo mientras ocurren las llamadas", "Una calificación y sus motivos para cada llamada", "Seguimientos que tu equipo va cerrando"],
  email: "Correo",
  emailPlaceholder: "nombre@negocio.com",
  send: "Enviarme un enlace para entrar",
  sent: "Revisa tu correo: te enviamos un enlace para entrar. Funciona una vez y vence pronto.",
  devHint: "En desarrollo, el enlace aparece en la consola del servidor del portal.",
  failed: "No pudimos enviar el enlace. Revisa la dirección e inténtalo de nuevo.",
  password: "Contraseña",
  signIn: "Entrar",
  wrongPassword: "Correo o contraseña incorrectos.",
  devPasswordNote: "Entrar con contraseña solo funciona en desarrollo.",
  orLink: "o",
  dev: "Desarrollo",
};

export const signInMessages = catalogue(en, es);
