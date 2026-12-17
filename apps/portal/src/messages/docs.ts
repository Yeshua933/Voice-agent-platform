// Visible text for Customer Help Center (`/help`) and Admin Documentation Hub (`/console/docs`).
import { catalogue } from "../lib/i18n";
import type { DocCategory } from "../server/docs";

const en = {
  help: {
    title: "Help & guides",
    subtitle: "Step-by-step guides for setting up your AI receptionist, forwarding calls, and improving answers.",
  },
  console: {
    title: "Project documentation",
    subtitle: "All project Markdown docs rendered live as HTML. Switch between HTML and Markdown or export standalone HTML anytime.",
    syncHint: "Source: plain .md files in docs/ (run `npm run docs:sync` to pull Vault updates).",
  },
  searchPlaceholder: "Filter documents…",
  emptyList: "No matching documents.",
  selectPrompt: "Select a document from the list.",
  loading: "Loading document…",
  viewHtml: "HTML",
  viewMarkdown: "Markdown",
  copyMarkdown: "Copy Markdown",
  copied: "Markdown copied to clipboard.",
  exportHtml: "Export HTML",
  exported: "Downloaded standalone HTML file.",
  print: "Print",
  sources: {
    vault: "Vault",
    repo: "Repo",
    help: "Customer Help",
  },
  categories: {
    overview: "Start here & roadmap",
    business: "Business model",
    product: "Product & capabilities",
    design: "Design & brand",
    marketing: "Marketing & sales",
    operations: "Operations, demos & pilots",
    legal: "Legal & compliance",
    financials: "Financials & server costs",
    technical: "Technical reference",
    customer_help: "Customer help guides",
  } as Record<DocCategory, string>,
};

const es: typeof en = {
  help: {
    title: "Ayuda y guías",
    subtitle: "Guías paso a paso para configurar tu recepcionista con IA, desviar llamadas y mejorar respuestas.",
  },
  // Console stays English (gate G6), but catalogue test checks every key in es.
  console: en.console,
  searchPlaceholder: "Buscar documentos…",
  emptyList: "Sin documentos que coincidan.",
  selectPrompt: "Elige un documento de la lista.",
  loading: "Cargando documento…",
  viewHtml: "HTML",
  viewMarkdown: "Markdown",
  copyMarkdown: "Copiar Markdown",
  copied: "Markdown copiado al portapapeles.",
  exportHtml: "Exportar HTML",
  exported: "Archivo HTML descargado.",
  print: "Imprimir",
  sources: {
    vault: "Vault",
    repo: "Repo",
    help: "Ayuda cliente",
  },
  categories: {
    overview: "Inicio y hoja de ruta",
    business: "Modelo de negocio",
    product: "Producto y capacidades",
    design: "Diseño y marca",
    marketing: "Marketing y ventas",
    operations: "Operaciones, demos y pilotos",
    legal: "Legal y cumplimiento",
    financials: "Finanzas y costos",
    technical: "Referencia técnica",
    customer_help: "Guías de ayuda para clientes",
  },
};

export const docsMessages = catalogue(en, es);
