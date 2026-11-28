import { describe, expect, it } from "vitest";
import { generateBuildingLayout, type StaircaseInput } from "./layout";

const sectionA: StaircaseInput = { floors: 5, floorLayout: [{}, {}, {}] };
const sectionB: StaircaseInput = { floors: 5, floorLayout: [{}, {}] };

const range = (s: { apartments: { number: string }[] }) => [
  s.apartments[0]?.number,
  s.apartments.at(-1)?.number,
];

describe("generateBuildingLayout", () => {
  it("numbers the pilot building like the real one (A, B, A, B, A)", () => {
    const result = generateBuildingLayout([
      sectionA,
      sectionB,
      sectionA,
      sectionB,
      sectionA,
    ]);

    expect(result.map(range)).toEqual([
      ["1", "15"],
      ["16", "25"],
      ["26", "40"],
      ["41", "50"],
      ["51", "65"],
    ]);
    expect(result.map((s) => s.firstApartmentNumber)).toEqual([
      1, 16, 26, 41, 51,
    ]);
    expect(result.flatMap((s) => s.apartments)).toHaveLength(65);
  });

  it("goes bottom-up and left to right on each floor", () => {
    const [staircase] = generateBuildingLayout([sectionB]);
    expect(
      staircase?.apartments
        .slice(0, 4)
        .map((a) => [a.number, a.floor, a.position]),
    ).toEqual([
      ["1", 1, 1],
      ["2", 1, 2],
      ["3", 2, 1],
      ["4", 2, 2],
    ]);
  });

  it("builds a small house: 2 staircases × 2 floors × 2 apartments", () => {
    const small = { floors: 2, floorLayout: [{}, {}] };
    const result = generateBuildingLayout([small, small]);
    expect(result.flatMap((s) => s.apartments)).toHaveLength(8);
    expect(result.map(range)).toEqual([
      ["1", "4"],
      ["5", "8"],
    ]);
  });

  it("skips floors without apartments (shop on floor 1)", () => {
    const [staircase] = generateBuildingLayout([
      { ...sectionB, floorOverrides: { "1": [] } },
    ]);
    expect(staircase?.apartments).toHaveLength(8);
    expect(staircase?.apartments[0]).toMatchObject({ number: "1", floor: 2 });
  });

  it("restarts numbers in each staircase with per_staircase numbering", () => {
    const result = generateBuildingLayout([sectionA, sectionB], {
      mode: "per_staircase",
      start: 1,
    });
    expect(result.map(range)).toEqual([
      ["1", "15"],
      ["1", "10"],
    ]);
  });

  it("copies rooms and area from the floor layout", () => {
    const [staircase] = generateBuildingLayout([
      { floors: 1, floorLayout: [{ rooms: 1, area: 32 }, {}] },
    ]);
    expect(staircase?.apartments).toEqual([
      { number: "1", floor: 1, position: 1, rooms: 1, areaM2: 32 },
      { number: "2", floor: 1, position: 2, rooms: null, areaM2: null },
    ]);
  });

  it("rejects invalid input", () => {
    expect(() =>
      generateBuildingLayout([{ floors: 0, floorLayout: [{}] }]),
    ).toThrow(/floors must be a positive integer/);
    expect(() =>
      generateBuildingLayout([{ ...sectionB, floorOverrides: { "6": [] } }]),
    ).toThrow(/outside 1–5/);
    expect(() =>
      generateBuildingLayout([sectionB], { mode: "continuous", start: -1 }),
    ).toThrow(/Invalid start number/);
  });
});
