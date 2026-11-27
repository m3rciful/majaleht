import { Card, Chip } from "@heroui/react";

// Placeholder home screen: the planned MVP modules. Texts move to next-intl (et/ru/en) later.
const modules = [
  { title: "Teated", description: "Juhatuse teadaanded elanikele" },
  { title: "Näidud", description: "Vee- ja soojusarvesti näitude esitamine" },
  { title: "Rikketeated", description: "Probleemist teatamine koos fotoga" },
  { title: "Dokumendid", description: "Põhikiri, koosolekute protokollid" },
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-6 sm:max-w-2xl">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">KÜ portaal</h1>
        <p className="text-sm text-muted">Korteriühistu veebirakendus</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        {modules.map((m) => (
          <Card key={m.title}>
            <Card.Header>
              <Card.Title>{m.title}</Card.Title>
              <Card.Description>{m.description}</Card.Description>
            </Card.Header>
            <Card.Footer>
              <Chip size="sm">Varsti</Chip>
            </Card.Footer>
          </Card>
        ))}
      </div>
    </main>
  );
}
