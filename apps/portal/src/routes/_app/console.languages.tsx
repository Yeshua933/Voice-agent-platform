import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input, Select } from "../../components/ui/input";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { toast } from "../../components/ui/toaster";
import { LOCALES, LOCALE_NAMES, type Locale } from "../../lib/i18n";
import { getCountryLanguages, saveCountryLanguages } from "../../server/fns";

/**
 * Languages by country (billing plan B9): the language a business gets when it has not chosen
 * its own. Changing a country's default changes every business there that has not chosen.
 */
export const Route = createFileRoute("/_app/console/languages")({
  component: Languages,
});

function Languages() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "languages"], queryFn: () => getCountryLanguages() });
  const [map, setMap] = useState<Record<string, Locale>>({});
  const [country, setCountry] = useState("");
  useEffect(() => {
    if (query.data) setMap(query.data.map);
  }, [query.data]);
  const d = query.data;
  if (!d) return <p className="text-muted-foreground">…</p>;
  const save = async (next: Record<string, Locale>) => {
    try {
      await saveCountryLanguages({ data: { map: next } });
      toast.success("Saved");
      await queryClient.invalidateQueries({ queryKey: ["console", "languages"] });
    } catch (error) {
      toast.error((error as Error).message);
    }
  };
  return (
    <section className="max-w-3xl space-y-4" data-testid="languages">
      <div>
        <h1 className="text-xl font-semibold">Languages</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The portal and email language of a business that has not chosen its own, by its country. A business's own choice wins, and each person can still choose theirs. Countries not listed use English (US). The console stays in English.
        </p>
      </div>
      <Table>
        <THead>
          <Tr>
            <Th>Country</Th>
            <Th>Default language</Th>
            <Th />
          </Tr>
        </THead>
        <TBody>
          {Object.entries(map).map(([c, l]) => (
            <Tr key={c} data-country={c}>
              <Td>{new Intl.DisplayNames(["en"], { type: "region" }).of(c) ?? c}</Td>
              <Td>
                <Select aria-label={`Language for ${c}`} value={l} onChange={(e) => setMap({ ...map, [c]: e.target.value as Locale })}>
                  {LOCALES.map((x) => (
                    <option key={x} value={x}>
                      {LOCALE_NAMES[x]}
                    </option>
                  ))}
                </Select>
              </Td>
              <Td className="text-right">
                <Button size="sm" variant="secondary" onClick={() => setMap(Object.fromEntries(Object.entries(map).filter(([k]) => k !== c)))}>
                  Remove
                </Button>
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      <div className="flex flex-wrap items-end gap-2">
        <Input aria-label="Country code" placeholder="Country code, e.g. CO" className="w-48" value={country} onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 2))} />
        <Button variant="secondary" disabled={!/^[A-Z]{2}$/.test(country) || country in map} onClick={() => (setMap({ ...map, [country]: "es-MX" }), setCountry(""))}>
          Add country
        </Button>
        <Button className="ml-auto" onClick={() => save(map)}>
          Save
        </Button>
      </div>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-semibold">Businesses by country</h2>
        <ul className="text-sm">
          {d.countries.map((c) => (
            <li key={c.country}>
              {c.country}: {c.n} {c.n === 1 ? "business" : "businesses"}, {c.own} with their own language
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
