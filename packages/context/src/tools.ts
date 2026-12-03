// Tools the agent can be given, turned on per business in its context version.
// Shared by the agent (declares them to OpenAI, runs them) and the portal (the editor's
// checkboxes). Real business tools (e.g. save_service_request) wait for the owner's decisions
// (roadmap phase 3); only a harmless test tool exists today.

export interface ToolDefinition {
  name: string;
  /** Shown in the context editor. */
  label: string;
  /** Told to the model: when to use the tool. */
  description: string;
  /** JSON schema of the arguments. */
  parameters: Record<string, unknown>;
}

export const TOOL_CATALOG: ToolDefinition[] = [
  {
    name: "test_lookup",
    label: "Test tool (looks nothing up; for checking the tool log)",
    description:
      "Herramienta de prueba. Úsala solo si el interlocutor dice exactamente 'prueba de herramienta'. Devuelve un mensaje fijo.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        topic: { type: "string", description: "Tema de la consulta" },
        phone: { type: "string", description: "Teléfono que mencionó el interlocutor, si lo dijo" },
      },
      required: ["topic"],
    },
  },
];

export function enabledToolDefinitions(enabled: readonly string[]): ToolDefinition[] {
  return TOOL_CATALOG.filter((t) => enabled.includes(t.name));
}
