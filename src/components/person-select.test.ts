import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PersonSelect } from "@/components/person-select";

const candidates = [
  { id: 1, name: "Alice Example" },
  { id: 2, name: "Bob Example" },
];

function render(alwaysOpen: boolean, people = candidates) {
  return renderToStaticMarkup(createElement(PersonSelect, {
    candidates: people,
    label: "Add person",
    onSelect: () => {},
    alwaysOpen,
    allPeople: alwaysOpen ? people : undefined,
    onCreate: alwaysOpen ? () => {} : undefined,
  }));
}

describe("PersonSelect initial view", () => {
  it("shows suggestions without a separate input click in New Entry", () => {
    const html = render(true);
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("Alice Example");
    expect(html).toContain("Bob Example");
    expect(html).toContain("Type a name to search or add someone new.");
  });

  it("keeps the input available when no people are eligible", () => {
    const html = render(true, []);
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-expanded="true"');
  });

  it("preserves the original collapsed behavior for other pickers", () => {
    const html = render(false);
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("Alice Example");
    expect(render(false, [])).toBe("");
  });
});
