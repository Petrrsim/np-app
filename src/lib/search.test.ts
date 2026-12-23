import { describe, expect, it } from "vitest";
import { foldText, matchedTerms, newPersonName, searchPeople, splitMatches, splitTerms, termsRegex } from "@/lib/search";

const marked = (parts: { text: string; match: boolean }[]) => parts.filter((p) => p.match).map((p) => p.text);

describe("foldText", () => {
  it("lowercases and strips Czech diacritics", () => {
    expect(foldText("Už Žluťoučký KŮŇ")).toBe("uz zlutoucky kun");
  });

  it("keeps the length for one-char folds", () => {
    expect(foldText("Říjen").length).toBe("Říjen".length);
  });
});

describe("splitMatches", () => {
  it("finds every match, accent-insensitive, and keeps the original text", () => {
    const parts = splitMatches("Už jsem už doma", "uz");
    expect(marked(parts)).toEqual(["Už", "už"]);
    expect(parts.map((p) => p.text).join("")).toBe("Už jsem už doma");
  });

  it("returns the whole text unmarked for an empty query", () => {
    expect(splitMatches("abc", "  ")).toEqual([{ text: "abc", match: false }]);
  });
});

describe("termsRegex / matchedTerms", () => {
  it("matches long terms as word starts only", () => {
    const re = termsRegex(["ztracen"]);
    expect(matchedTerms("byl ztraceny", re)).toEqual(["ztracen"]);
    expect(matchedTerms("neztraceny", re)).toEqual([]);
  });

  it("matches short terms as whole words only", () => {
    const re = termsRegex(["sad"]);
    expect(matchedTerms("so sad today", re)).toEqual(["sad"]);
    expect(matchedTerms("nova sada", re)).toEqual([]);
  });

  it("escapes regex characters and ignores blank terms", () => {
    expect(termsRegex(["", "  "])).toBeNull();
    expect(matchedTerms("c++ rocks", termsRegex(["c++"]))).toEqual(["c++"]);
  });

  it("prefers the longer overlapping term", () => {
    expect(matchedTerms("depression", termsRegex(["dep", "depress"]))).toEqual(["depress"]);
  });
});

describe("splitTerms", () => {
  it("highlights the whole word that a term starts", () => {
    expect(marked(splitTerms("Cítila se ztracená.", ["ztracen"]))).toEqual(["ztracená"]);
  });
});

describe("searchPeople", () => {
  const people = [
    { id: 1, name: "Anna Nováková" },
    { id: 2, name: "Petr Šimůnek" },
    { id: 3, name: "Jan Novák" },
    { id: 4, name: "Jan" },
    { id: 5, name: "Marjan" },
    { id: 6, name: "Jana" },
    { id: 7, name: "Petr Novotný" },
  ];
  const ids = (query: string) => searchPeople(people, query).map((person) => person.id);

  it("preserves suggestion order with no query", () => {
    expect(ids("  ")).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("matches case-insensitively and without Czech diacritics", () => {
    expect(ids("SIMUN")).toEqual([2]);
    expect(ids("novak")).toEqual([1, 3]);
  });

  it("finds partial first and last names in either order", () => {
    expect(ids("nov   jan")).toEqual([3]);
    expect(ids("jan nov")).toEqual([3]);
  });

  it("prioritizes exact names, then prefixes, before substring matches", () => {
    expect(ids("jan")).toEqual([4, 3, 6, 5]);
  });

  it("returns no unrelated people", () => {
    expect(ids("petr anna")).toEqual([]);
  });

  it("does not mutate the supplied candidates", () => {
    ids("jan");
    expect(people.map((person) => person.id)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});

describe("newPersonName", () => {
  const people = [{ name: "Anna" }, { name: "Hidden Person", hidden: true }];
  it("trims a new name, even when the candidate list is empty", () => {
    expect(newPersonName("  José  ", [])).toBe("José");
    expect(newPersonName("Anna Maria", people)).toBe("Anna Maria");
  });
  it("rejects empty or overlong names", () => {
    expect(newPersonName("   ", people)).toBeNull();
    expect(newPersonName("a".repeat(41), people)).toBeNull();
    expect(newPersonName("a".repeat(40), people)).toBe("a".repeat(40));
  });
  it("prevents exact case-insensitive duplicates, including hidden people", () => {
    expect(newPersonName(" ANNA ", people)).toBeNull();
    expect(newPersonName("hidden person", people)).toBeNull();
  });
});
