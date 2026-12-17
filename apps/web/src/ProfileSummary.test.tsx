import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ProfileDetails } from "./api";
import { ProfileSummary } from "./components/ProfileSummary";

const submittedAt = "2026-12-16T10:00:00.000Z";
const full: ProfileDetails = {
  fileName: "jane-cv.pdf",
  contentType: "application/pdf",
  sizeBytes: 120000,
  submittedAt,
  rolesOfInterest: "Backend engineer, platform roles",
  preferredLocation: "Chennai"
};

describe("ProfileSummary", () => {
  it("AC-12 shows the file name, date submitted, roles and preferred location", () => {
    render(<ProfileSummary profile={full} />);
    expect(screen.getByText("jane-cv.pdf")).toBeInTheDocument();
    expect(screen.getByText(new Date(submittedAt).toLocaleDateString())).toBeInTheDocument();
    expect(screen.getByText("Backend engineer, platform roles")).toBeInTheDocument();
    expect(screen.getByText("Chennai")).toBeInTheDocument();
    expect(screen.queryByText("Not provided")).not.toBeInTheDocument();
  });

  it("AC-12 is read-only: no inputs and no buttons", () => {
    render(<ProfileSummary profile={full} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(document.querySelector("input, textarea, select")).toBeNull();
  });

  it("AC-12 shows 'Not provided' for optional fields left empty (null)", () => {
    render(<ProfileSummary profile={{ ...full, rolesOfInterest: null, preferredLocation: null }} />);
    expect(screen.getAllByText("Not provided")).toHaveLength(2);
    expect(screen.getByText("jane-cv.pdf")).toBeInTheDocument();
  });

  it("AC-12 shows 'Not provided' for an empty string too", () => {
    render(<ProfileSummary profile={{ ...full, rolesOfInterest: "", preferredLocation: "Remote" }} />);
    expect(screen.getAllByText("Not provided")).toHaveLength(1);
    expect(screen.getByText("Remote")).toBeInTheDocument();
  });
});
