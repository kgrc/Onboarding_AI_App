import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { OnboardingTask } from "../api";
import { OwnerBadge, ownerBadgeColours, ownerBadgeStyle, unknownOwnerColours } from "./OwnerBadge";
import { TaskList } from "./TaskList";

// WCAG 2.x relative luminance and contrast ratio.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const task = (overrides: Partial<OnboardingTask>): OnboardingTask => ({
  id: "t1",
  title: "A task",
  description: "Details.",
  owner: "new-hire",
  status: "todo",
  ...overrides
});

describe("OwnerBadge", () => {
  it.each([
    ["new-hire", "New hire"],
    ["manager", "Manager"],
    ["it", "IT"],
    ["hr", "HR"]
  ])("shows a readable name for %s with an accessible owner label", (owner, label) => {
    render(<OwnerBadge owner={owner} />);
    const badge = screen.getByLabelText(`Owner: ${label}`);
    expect(badge.textContent).toBe(label);
  });

  it("gives each owner its own colour, the same every time", () => {
    const backgrounds = Object.values(ownerBadgeColours).map((c) => c.background);
    expect(new Set(backgrounds).size).toBe(backgrounds.length);
    expect(backgrounds).not.toContain(unknownOwnerColours.background);

    render(
      <>
        <OwnerBadge owner="it" />
        <OwnerBadge owner="it" />
        <OwnerBadge owner="hr" />
      </>
    );
    const [first, second] = screen.getAllByLabelText("Owner: IT");
    expect(first).toHaveStyle({ backgroundColor: ownerBadgeColours.it.background, color: ownerBadgeColours.it.text });
    expect(second.getAttribute("style")).toBe(first.getAttribute("style"));
    expect(screen.getByLabelText("Owner: HR").getAttribute("style")).not.toBe(first.getAttribute("style"));
  });

  it("uses text colours that meet WCAG AA contrast against every badge colour", () => {
    for (const { background, text } of [...Object.values(ownerBadgeColours), unknownOwnerColours]) {
      expect(contrast(background, text)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("shows an unrecognised owner value as-is in neutral grey", () => {
    render(<OwnerBadge owner="facilities" />);
    const badge = screen.getByLabelText("Owner: facilities");
    expect(badge).toHaveTextContent("facilities");
    expect(badge).toHaveStyle({ backgroundColor: unknownOwnerColours.background, color: unknownOwnerColours.text });
    expect(ownerBadgeStyle("facilities").colours).toBe(unknownOwnerColours);
  });

  it("does not treat inherited object keys as known owners", () => {
    expect(ownerBadgeStyle("toString")).toEqual({ label: "toString", colours: unknownOwnerColours });
  });
});

describe("TaskList owner badges", () => {
  it("shows a badge instead of the old raw owner text", () => {
    render(<TaskList tasks={[task({ owner: "it" })]} onToggle={() => {}} />);
    const item = screen.getByRole("listitem");
    expect(within(item).getByLabelText("Owner: IT")).toHaveTextContent("IT");
    expect(item).not.toHaveTextContent("Owner: it");
  });

  it("keeps the badge outside the struck-through title on done tasks", () => {
    render(<TaskList tasks={[task({ owner: "hr", status: "done" })]} onToggle={() => {}} />);
    const item = screen.getByRole("listitem");
    expect(item).toHaveClass("done");
    const badge = within(item).getByLabelText("Owner: HR");
    expect(badge).toHaveStyle({ backgroundColor: ownerBadgeColours.hr.background });
    expect(badge.closest(".title")).toBeNull();
    expect(item.querySelector(".title")).not.toContainElement(badge);
  });

  it("renders a task with an unknown owner from the API without failing", () => {
    const odd = { ...task({}), owner: "legal" } as unknown as OnboardingTask;
    render(<TaskList tasks={[odd]} onToggle={() => {}} />);
    expect(screen.getByLabelText("Owner: legal")).toHaveStyle({ backgroundColor: unknownOwnerColours.background });
  });
});
