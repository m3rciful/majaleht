// Registry stub for e2e (started by playwright.config.ts): answers like
// In-ADS, Ehitisregister and Äriregister from the fixtures of the unit tests.
// The dev server uses it when the REGISTRY_STUB_COOKIE is set.
//   Ahtme mnt 35       → the pilot-like building and its KÜ
//   "Registry down"    → In-ADS answers 503
//   anything else      → nothing found
//   Äriregister account: password "wrong" → refused, any other → accepted
//   registry code 80000000 (the pilot) → its KÜ under another name
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { REGISTRY_STUB_PORT } from "../src/lib/registry/stub";

const fixtures = join(import.meta.dirname, "../src/lib/registry/fixtures");
const fixture = (name: string) => readFileSync(join(fixtures, name), "utf8");

const rikFound = fixture("rik-free-ahtme-mnt-35.xml");
const rikRefused = fixture("rik-fault-bad-account.xml");
const rikPaid = fixture("rik-v3-sample.xml");
const PILOT_KU_IN_REGISTRY = "Näidiselinn, Näidise tn 1 korteriühistu";
const rikPilot = rikPaid.replace(
  /<ns1:ettevotjad>[\s\S]*<\/ns1:ettevotjad>/,
  "<ns1:ettevotjad><ns1:item>" +
    `<ns1:evnimi>${PILOT_KU_IN_REGISTRY}</ns1:evnimi>` +
    "<ns1:ariregistri_kood>80000000</ns1:ariregistri_kood>" +
    "<ns1:staatus>R</ns1:staatus><ns1:ky_kinnistu_aadressid><ns1:item>" +
    "<ns1:ads_oid>ME00000099</ns1:ads_oid><ns1:ads_normaliseeritud_taisaadress>" +
    "Näidise maakond, Näidiselinn, Näidise tn 1" +
    "</ns1:ads_normaliseeritud_taisaadress></ns1:item></ns1:ky_kinnistu_aadressid>" +
    "</ns1:item></ns1:ettevotjad>",
);
const rikPaidEmpty = rikPaid.replace(
  /<ns1:ettevotjad>[\s\S]*<\/ns1:ettevotjad>/,
  "<ns1:ettevotjad></ns1:ettevotjad>",
);
const rikEmpty = rikFound.replace(
  /<ns1:ettevotjad>.*<\/ns1:ettevotjad>/,
  "<ns1:ettevotjad></ns1:ettevotjad>",
);

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const send = (status: number, type: string, body: string) => {
    res.writeHead(status, { "Content-Type": type });
    res.end(body);
  };
  const json = (status: number, body: string) =>
    send(status, "application/json", body);

  if (url.pathname === "/health") return send(200, "text/plain", "ok");

  if (url.pathname === "/inads") {
    const address = (url.searchParams.get("address") ?? "").toLowerCase();
    if (address.includes("registry down")) return send(503, "text/plain", "");
    if (address.includes("ahtme mnt 35")) {
      return json(200, fixture("inads-ahtme-mnt-35.json"));
    }
    return json(200, JSON.stringify({ addresses: [] }));
  }

  if (url.pathname === "/ehr") {
    if (url.searchParams.get("ehr_code") === "102011470") {
      return json(200, fixture("ehr-102011470.json"));
    }
    return json(404, JSON.stringify({ message: "Unknown Building!" }));
  }

  if (url.pathname === "/rik" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk: Buffer) => (body += chunk.toString()));
    req.on("end", () => {
      const xml = "text/xml; charset=utf-8";
      if (body.includes("<prod:ariregister_parool>wrong<")) {
        return send(500, xml, rikRefused);
      }
      if (body.includes("<prod:ariregistri_kood>80000000<")) {
        return send(200, xml, rikPilot);
      }
      if (body.includes("<prod:ariregistri_kood>")) {
        return send(200, xml, rikPaidEmpty);
      }
      if (body.includes("<prod:lihtandmed_v3>")) return send(200, xml, rikPaid);
      send(
        200,
        xml,
        body.includes("<prod:evnimi>Ahtme mnt 35</prod:evnimi>")
          ? rikFound
          : rikEmpty,
      );
    });
    return;
  }

  send(404, "text/plain", "Not found");
}).listen(REGISTRY_STUB_PORT, () => {
  console.log(`Registry stub on http://localhost:${REGISTRY_STUB_PORT}`);
});
