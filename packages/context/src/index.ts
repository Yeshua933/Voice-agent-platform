// Business context shared by the agent (prompt it sends) and the portal (preview in the context editor).
export type { BusinessProfile } from "./profile.js";
export { buildInstructions, goodbyeForLength, greeting, greetingText } from "./prompt.js";
export {
  AGENT_LANGUAGES,
  AGENT_STYLES,
  DEFAULT_AGENT_LANGUAGE,
  DEFAULT_AGENT_STYLE,
  STYLE_WORDS,
  agentLanguage,
  agentStyle,
  styleSample,
  transcriptionLanguage,
  type AgentLanguage,
  type AgentStyle,
} from "./style.js";
export {
  DASHBOARD_PRESETS,
  DASHBOARD_WIDGET_KEYS,
  HOTEL_DEMO_DASHBOARD,
  PRESET_WIDGETS,
  defaultDashboardConfig,
  resolveDashboardConfig,
  type DashboardConfig,
  type DashboardHighlight,
  type DashboardPreset,
  type DashboardWidgetKey,
} from "./dashboard.js";
export {
  escapeHtml,
  extractDocHeadingAnchors,
  extractDocTitle,
  markdownToHtml,
  renderStandaloneHtml,
  stripFrontmatter,
  wrapStandaloneHtml,
  type DocHeadingAnchor,
  type MarkdownRenderOptions,
} from "./markdown.js";
export { fumifaster } from "./fumifaster.js";
export { TOOL_CATALOG, enabledToolDefinitions, type ToolDefinition } from "./tools.js";
