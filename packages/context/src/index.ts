// Business context shared by the agent (prompt it sends) and the portal (preview in the context editor).
export type { BusinessProfile } from "./profile.js";
export { buildInstructions, greeting, greetingText } from "./prompt.js";
export { fumifaster } from "./fumifaster.js";
export { TOOL_CATALOG, enabledToolDefinitions, type ToolDefinition } from "./tools.js";
