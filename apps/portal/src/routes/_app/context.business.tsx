import { createFileRoute } from "@tanstack/react-router";
import { IndustrySelect, Section, TextField } from "../../components/knowledge/editor";
import { contextMessages as m } from "../../messages/context";

export const Route = createFileRoute("/_app/context/business")({ component: BusinessInfo });

/** Who the business is, when it is open and what it offers, in three grouped cards. */
function BusinessInfo() {
  return (
    <div className="max-w-3xl space-y-4">
      <Section title={m.contactSection} help={m.contactHelp}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="name" label={m.fields.name} />
          <TextField name="publicPhone" label={m.fields.publicPhone} />
          <TextField name="location" label={m.fields.location} className="sm:col-span-2" />
          <TextField name="website" label={m.fields.website} className="sm:col-span-2" />
        </div>
      </Section>
      <Section title={m.templates.industrySection} help={m.templates.industryHelp}>
        <IndustrySelect />
      </Section>
      <Section title={m.sections.hours} help={m.sectionHelp.hours}>
        <TextField name="publishedHours" label={m.fields.publishedHours} multiline rows={2} />
      </Section>
      <Section title={m.sections.services} help={m.sectionHelp.services}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="services" label={m.fields.services} multiline rows={6} />
          <TextField name="sectors" label={m.fields.sectors} multiline rows={6} />
        </div>
      </Section>
    </div>
  );
}
