import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { JourneyProfile } from "./api";
import { ProfileSummary } from "./components/ProfileSummary";

const full: JourneyProfile = {
  fileName: "jane-cv.pdf",
  contentType: "application/pdf",
  sizeBytes: 2048,
  submittedAt: "2026-12-16T12:00:00.000Z",
  rolesOfInterest: "Frontend engineer, design systems",
  preferredLocation: "Leeds"
};

describe("ProfileSummary", () => {
  it("AC-12 shows the file name, the date submitted, the roles and the preferred location", () => {
    render(<ProfileSummary profile={full} />);
    expect(screen.getByText("jane-cv.pdf")).toBeInTheDocument();
    expect(screen.getByText(/16 December 2026/)).toBeInTheDocument();
    expect(screen.getByText("Frontend engineer, design systems")).toBeInTheDocument();
    expect(screen.getByText("Leeds")).toBeInTheDocument();
    expect(screen.queryByText("Not provided")).not.toBeInTheDocument();
  });

  it("AC-12 shows 'Not provided' for each optional field left empty or absent", () => {
    const { rolesOfInterest: _r, preferredLocation: _l, ...fileOnly } = full;
    render(<ProfileSummary profile={fileOnly} />);
    expect(screen.getByText("jane-cv.pdf")).toBeInTheDocument();
    expect(screen.getAllByText("Not provided")).toHaveLength(2);
  });

  it("AC-12 treats empty strings as not provided", () => {
    render(<ProfileSummary profile={{ ...full, rolesOfInterest: "", preferredLocation: "" }} />);
    expect(screen.getAllByText("Not provided")).toHaveLength(2);
  });

  it("AC-12 is read-only: no inputs or buttons", () => {
    const { container } = render(<ProfileSummary profile={full} />);
    expect(container.querySelectorAll("input, textarea, select, button")).toHaveLength(0);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
});
