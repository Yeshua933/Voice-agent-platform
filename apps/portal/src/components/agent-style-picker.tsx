import { AGENT_LANGUAGES, AGENT_STYLES, agentLanguage, agentStyle, greetingText, styleSample, type AgentLanguage, type AgentStyle } from "@vap/context";
import { Check } from "lucide-react";
import { cn } from "../lib/utils";
import { agentStyleMessages as m } from "../messages/agent-style";
import { Select } from "./ui/input";

/**
 * The agent's spoken language and style, with a sample greeting and answer for each style in the
 * chosen language, built by the same code the agent uses. Shared by Knowledge and the wizard.
 */
export function AgentStylePicker({
  name,
  services,
  greetingDisclosure,
  language: rawLanguage,
  englishOnRequest,
  style: rawStyle,
  disabled,
  onChange,
}: {
  name: string;
  services: readonly string[];
  greetingDisclosure?: string;
  language?: string;
  englishOnRequest?: boolean;
  style?: string;
  disabled?: boolean;
  onChange: (patch: { englishOnRequest?: boolean; language?: AgentLanguage; style?: AgentStyle }) => void;
}) {
  const language = agentLanguage({ language: rawLanguage as AgentLanguage });
  const style = agentStyle({ style: rawStyle as AgentStyle });
  return (
    <div className="space-y-4" data-testid="agent-style">
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">{m.language}</span>
        <Select
          className="w-full sm:w-64"
          name="language"
          value={language}
          disabled={disabled}
          onChange={(e) => onChange({ language: e.target.value as AgentLanguage })}
        >
          {AGENT_LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {m.languages[l]}
            </option>
          ))}
        </Select>
        <span className="block text-xs text-muted-foreground">{m.languageHelp}</span>
      </label>
      {language === "es-MX" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="englishOnRequest" disabled={disabled} checked={Boolean(englishOnRequest)} onChange={e => onChange({ englishOnRequest: e.target.checked })} />
          {m.englishOnRequest}
        </label>
      )}
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">{m.style}</legend>
        <p className="text-xs text-muted-foreground">{m.styleHelp}</p>
        <div className="grid gap-3 pt-1 sm:grid-cols-2" role="radiogroup" aria-label={m.style}>
          {AGENT_STYLES.map((s) => {
            const chosen = s === style;
            const sample = styleSample({ services }, language, s);
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={chosen}
                disabled={disabled}
                onClick={() => onChange({ style: s })}
                className={cn(
                  "space-y-2 rounded-lg border p-3 text-left text-sm transition-colors disabled:cursor-not-allowed",
                  chosen ? "border-primary bg-primary-soft" : "border-border hover:bg-accent",
                )}
                data-testid={`style-${s}`}
              >
                <span className="flex items-center gap-2 font-medium">
                  {m.styles[s]!.name}
                  {chosen && (
                    <span className="inline-flex items-center gap-1 text-xs font-normal text-primary">
                      <Check className="size-3" aria-hidden />
                      {m.chosen}
                    </span>
                  )}
                </span>
                <span className="block text-xs text-muted-foreground">{m.styles[s]!.description}</span>
                <span className="block space-y-1 rounded-md bg-canvas p-2 text-xs leading-relaxed" lang={language}>
                  <span className="block">
                    <span className="font-medium">{m.sampleGreeting}:</span> “{greetingText({ name: name.trim() || "…", greetingDisclosure, language, style: s })}”
                  </span>
                  <span className="block">
                    <span className="font-medium">{m.sampleQuestion}:</span> “{sample.question}”
                  </span>
                  <span className="block">
                    <span className="font-medium">{m.sampleAnswer}:</span> “{sample.answer}”
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
