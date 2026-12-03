import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import ehr from "@/lib/registry/fixtures/ehr-102011470.json";
import gazetteer from "@/lib/registry/fixtures/inads-ahtme-mnt-35.json";
import {
  fetchEhrBuilding,
  findAssociation,
  RegistryError,
  searchBuildings,
  searchWithRikAccount,
} from "./registry";

const fixture = (name: string) =>
  readFileSync(
    join(import.meta.dirname, "../lib/registry/fixtures", name),
    "utf8",
  );

type Call = { url: string; init: RequestInit };

/** A fetch that answers from a list and records the requests. */
function fakeFetch(...responses: (Response | Error)[]) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = responses.shift();
    if (!next) throw new Error("Unexpected request");
    if (next instanceof Error) throw next;
    return next;
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const xml = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/xml" } });

const building = {
  street: "Ahtme mnt 35",
  municipality: "Kohtla-Järve linn",
  adsOid: "EE00668043",
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("searchBuildings", () => {
  it("asks In-ADS for buildings only", async () => {
    const { fetch, calls } = fakeFetch(json(gazetteer));
    const result = await searchBuildings(" Ahtme mnt 35 ", { fetch });
    expect(result[0]?.ehrCode).toBe("102011470");
    const url = new URL(calls[0]?.url ?? "");
    expect(url.origin + url.pathname).toBe(
      "https://inaadress.maaamet.ee/inaadress/gazetteer",
    );
    expect(url.searchParams.get("address")).toBe("Ahtme mnt 35");
    expect(url.searchParams.get("features")).toBe("EHITISHOONE");
  });

  it("does not search below 4 characters", async () => {
    const { fetch } = fakeFetch();
    expect(await searchBuildings("Ahm", { fetch })).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the URL from env and reports failures", async () => {
    vi.stubEnv("INADS_URL", "http://stub.test/gazetteer");
    const down = fakeFetch(new TypeError("fetch failed"));
    await expect(
      searchBuildings("Ahtme mnt 35", { fetch: down.fetch }),
    ).rejects.toEqual(new RegistryError("inads", "unavailable"));
    expect(down.calls[0]?.url).toMatch(/^http:\/\/stub\.test\/gazetteer\?/);

    const broken = fakeFetch(json({ addresses: "nope" }));
    await expect(
      searchBuildings("Ahtme mnt 35", { fetch: broken.fetch }),
    ).rejects.toMatchObject({ registry: "inads", reason: "badResponse" });
  });
});

describe("fetchEhrBuilding", () => {
  it("reads the building by its EHR code", async () => {
    const { fetch, calls } = fakeFetch(json(ehr));
    const result = await fetchEhrBuilding("102011470", { fetch });
    expect(result.apartments).toHaveLength(65);
    expect(calls[0]?.url).toBe(
      "https://livekluster.ehr.ee/api/building/v3/buildingData?ehr_code=102011470",
    );
  });

  it("reports an unknown building and rejects odd codes without a request", async () => {
    const { fetch } = fakeFetch(json({ message: "Unknown Building!" }, 404));
    await expect(fetchEhrBuilding("999", { fetch })).rejects.toMatchObject({
      reason: "notFound",
    });
    await expect(fetchEhrBuilding("1&x=2", { fetch })).rejects.toMatchObject({
      reason: "notFound",
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("findAssociation", () => {
  it("uses the free search without an account", async () => {
    vi.stubEnv("RIK_API_USER", "");
    const { fetch, calls } = fakeFetch(
      xml(fixture("rik-free-ahtme-mnt-35.xml")),
    );
    const result = await findAssociation(building, { fetch });
    expect(result.suggested?.regCode).toBe("80015524");
    expect(result.match).toBeNull();
    expect(result.accountFailed).toBe(false);
    expect(calls[0]?.init.headers).toMatchObject({
      SOAPAction: '"lihtandmedTasuta_v1"',
    });
    expect(String(calls[0]?.init.body)).not.toContain("ariregister_parool");
  });

  it("falls back to the free search when the account is refused", async () => {
    vi.stubEnv("RIK_API_USER", "user");
    vi.stubEnv("RIK_API_PASSWORD", "wrong");
    const { fetch, calls } = fakeFetch(
      xml(fixture("rik-fault-bad-account.xml"), 500),
      xml(fixture("rik-free-ahtme-mnt-35.xml")),
    );
    const result = await findAssociation(building, { fetch });
    expect(result.accountFailed).toBe(true);
    expect(result.suggested?.regCode).toBe("80015524");
    expect(String(calls[0]?.init.body)).toContain(
      "<prod:ariregister_kasutajanimi>user</prod:ariregister_kasutajanimi>",
    );
    expect(String(calls[1]?.init.body)).not.toContain("ariregister");
  });

  it("searches again without the street type when nothing is found", async () => {
    vi.stubEnv("RIK_API_USER", "");
    const empty = fixture("rik-free-ahtme-mnt-35.xml").replace(
      /<ns1:ettevotjad>.*<\/ns1:ettevotjad>/,
      "<ns1:ettevotjad></ns1:ettevotjad>",
    );
    const { fetch, calls } = fakeFetch(xml(empty), xml(empty));
    const result = await findAssociation(building, { fetch });
    expect(result.candidates).toEqual([]);
    expect(String(calls[1]?.init.body)).toContain(
      "<prod:evnimi>Ahtme 35</prod:evnimi>",
    );
  });

  it("reports an unavailable registry", async () => {
    vi.stubEnv("RIK_API_USER", "");
    const { fetch } = fakeFetch(xml("<html>Bad gateway</html>", 502));
    await expect(findAssociation(building, { fetch })).rejects.toMatchObject({
      registry: "rik",
      reason: "unavailable",
    });
  });
});

describe("searchWithRikAccount", () => {
  const account = { user: "user", password: "secret" };

  it("accepts an account that gets an answer", async () => {
    const { fetch, calls } = fakeFetch(xml(fixture("rik-v3-sample.xml")));
    const result = await searchWithRikAccount(account, "Narva mnt 5", {
      fetch,
    });
    expect(result.ok && result.companies.map((c) => c.regCode)).toEqual([
      "80000006",
      "80000011",
      "80000027",
    ]);
    expect(calls[0]?.init.headers).toMatchObject({
      SOAPAction: '"lihtandmed_v3"',
    });
    expect(String(calls[0]?.init.body)).toContain(
      "<prod:ariregister_parool>secret</prod:ariregister_parool>",
    );
  });

  it("reports a refused account with Äriregister's message", async () => {
    const { fetch } = fakeFetch(xml(fixture("rik-fault-bad-account.xml"), 500));
    expect(
      await searchWithRikAccount(account, "Narva mnt 5", { fetch }),
    ).toEqual({
      ok: false,
      message: "Incorrect user name or password.",
    });
  });

  it("throws when Äriregister does not answer", async () => {
    const { fetch } = fakeFetch(xml("<html>Bad gateway</html>", 502));
    await expect(
      searchWithRikAccount(account, "Narva mnt 5", { fetch }),
    ).rejects.toMatchObject({ registry: "rik", reason: "unavailable" });
  });
});
