import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { JourneyStep, StepStatus } from "./api";
import { JourneyTracker } from "./components/JourneyTracker";

const names = ["Profile submitted", "Screening", "Interviews", "Documents", "Offer rolled out"];

function stepsWithCurrent(currentIndex: number): JourneyStep[] {
  return names.map((name, i) => ({
    id: name.toLowerCase().replace(/ /g, "-"),
    name,
    status: (i < currentIndex ? "completed" : i === currentIndex ? "current" : "upcoming") as StepStatus,
    documents: []
  }));
}

const items = () => within(screen.getByRole("list")).getAllByRole("listitem");

describe("JourneyTracker", () => {
  it("shows a 'Your hiring journey' heading and the five steps in order in an ordered list", () => {
    render(<JourneyTracker steps={stepsWithCurrent(3)} />);
    expect(screen.getByRole("heading", { name: "Your hiring journey" })).toBeInTheDocument();
    expect(screen.getByRole("list").tagName).toBe("OL");
    expect(items().map((li) => li.querySelector(".journey-step-name")?.textContent)).toEqual(names);
  });

  it("marks completed steps with a check and 'Completed'", () => {
    render(<JourneyTracker steps={stepsWithCurrent(3)} />);
    for (const li of items().slice(0, 3)) {
      expect(li).toHaveTextContent("✓");
      expect(li).toHaveTextContent("Completed");
      expect(li).not.toHaveAttribute("aria-current");
    }
  });

  it("highlights the current step with 'In progress' and aria-current='step'", () => {
    render(<JourneyTracker steps={stepsWithCurrent(3)} />);
    const current = items()[3];
    expect(current).toHaveTextContent("In progress");
    expect(current).toHaveAttribute("aria-current", "step");
    expect(current).toHaveClass("current");
    expect(screen.getAllByText("In progress")).toHaveLength(1);
  });

  it("greys out later steps with 'Not started'", () => {
    render(<JourneyTracker steps={stepsWithCurrent(3)} />);
    const later = items()[4];
    expect(later).toHaveTextContent("Not started");
    expect(later).toHaveClass("upcoming");
    expect(later).not.toHaveTextContent("✓");
    expect(later).not.toHaveAttribute("aria-current");
  });

  it("fills the bar from the left up to the current step", () => {
    const { container } = render(<JourneyTracker steps={stepsWithCurrent(3)} />);
    const fill = container.querySelector<HTMLElement>(".journey-bar-fill");
    expect(fill?.style.width).toBe("75%");
    expect(fill?.closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("leaves the bar empty when the first step is current", () => {
    const { container } = render(<JourneyTracker steps={stepsWithCurrent(0)} />);
    expect(container.querySelector<HTMLElement>(".journey-bar-fill")?.style.width).toBe("0%");
    expect(screen.getByText("Step 1 of 5: Profile submitted")).toBeInTheDocument();
  });

  it("shows 'Step X of 5: <step name>' under the tracker", () => {
    render(<JourneyTracker steps={stepsWithCurrent(3)} />);
    const text = screen.getByText("Step 4 of 5: Documents");
    expect(screen.getByRole("list").compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("fills the bar fully when the last step is current", () => {
    const { container } = render(<JourneyTracker steps={stepsWithCurrent(4)} />);
    expect(container.querySelector<HTMLElement>(".journey-bar-fill")?.style.width).toBe("100%");
    expect(screen.getByText("Step 5 of 5: Offer rolled out")).toBeInTheDocument();
  });
});
