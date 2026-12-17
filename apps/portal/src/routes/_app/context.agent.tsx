import { createFileRoute } from "@tanstack/react-router";
import { TOOL_CATALOG, greetingText } from "@vap/context";
import { AgentStylePicker } from "../../components/agent-style-picker";
import { Section, TextField, lines, toProfile, useKnowledge } from "../../components/knowledge/editor";
import { Checkbox } from "../../components/ui/switch";
import { contextMessages as m } from "../../messages/context";

export const Route = createFileRoute("/_app/context/agent")({ component: AgentTab });

/** How the agent sounds: language and style, the greeting with its privacy notice, and its tools. */
function AgentTab() {
  const { form, data, canEdit, businessId } = useKnowledge();
  return (
    <div className="max-w-3xl space-y-4">
      <form.Subscribe selector={(s) => s.values}>
        {(v) => (
          <>
            <Section title={m.sections.agent} help={m.sectionHelp.agent}>
              <AgentStylePicker
                name={v.name}
                services={lines(v.services)}
                greetingDisclosure={v.greetingDisclosure}
                language={v.language}
                englishOnRequest={v.englishOnRequest}
                style={v.style}
                disabled={!canEdit}
                onChange={(patch) => {
                  if (patch.englishOnRequest !== undefined) form.setFieldValue("englishOnRequest", patch.englishOnRequest);
                  if (patch.language) form.setFieldValue("language", patch.language);
                  if (patch.style) form.setFieldValue("style", patch.style);
                }}
              />
            </Section>
            <Section title={m.greetingSection} help={m.greetingHelp} testId="privacy">
              <TextField name="greetingDisclosure" label={m.fields.greetingDisclosure} multiline rows={2} />
              <p className="text-xs text-muted-foreground">{m.privacy.hint}</p>
              <div className="rounded-md bg-muted p-3 text-sm">
                <div className="mb-1 text-xs text-muted-foreground">{m.overview.callerHears}</div>“{greetingText(toProfile(v, businessId))}”
              </div>
            </Section>
          </>
        )}
      </form.Subscribe>
      {data.availableTools.length > 0 && (
        <form.Field name="enabledTools">
          {(f) => (
            <Section title={m.sections.tools} help={m.tools.intro} testId="tools">
              {TOOL_CATALOG.filter((t) => data.availableTools.includes(t.name)).map((t) => (
                <label key={t.name} className="flex items-start gap-3 text-sm">
                  <Checkbox
                    className="mt-0.5"
                    disabled={!canEdit}
                    checked={f.state.value.includes(t.name)}
                    onCheckedChange={(on) => f.handleChange(on ? [...f.state.value, t.name] : f.state.value.filter((n) => n !== t.name))}
                    name={`tool-${t.name}`}
                  />
                  <span>
                    <span className="font-mono text-xs">{t.name}</span> — {t.label}
                  </span>
                </label>
              ))}
            </Section>
          )}
        </form.Field>
      )}
    </div>
  );
}
