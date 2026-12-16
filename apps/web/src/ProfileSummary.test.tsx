import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { JourneyProfile } from "./api";
import { ProfileSummary } from "./components/ProfileSummary";

const full: JourneyProfile = {
  fileName: "applicant-cv.pdf",
  submittedAt: "2026-12-16T10:00:00.000Z",
  rolesOfInterest: "Frontend engineer, QA analyst",
  preferredLocation: "Chennai"
};

describe("ProfileSummary", () => {
  it("AC-12 shows the file name, date submitted, roles and preferred location", () => {
    render(<ProfileSummary profile={full} />);
    expect(screen.getByText("applicant-cv.pdf")).toBeInTheDocument();
    expect(screen.getByText(new Date(full.submittedAt).toLocaleDateString())).toBeInTheDocument();
    expect(screen.getByText("Frontend engineer, QA analyst")).toBeInTheDocument();
    expect(screen.getByText("Chennai")).toBeInTheDocument();
    expect(screen.queryByText("Not provided")).not.toBeInTheDocument();
  });

  it("AC-12 is read-only: no form fields or buttons", () => {
    render(<ProfileSummary profile={full} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(document.querySelector("input, textarea, select, form")).toBeNull();
  });

  it("AC-12 / T-3 shows 'Not provided' for each optional field left empty", () => {
    render(<ProfileSummary profile={{ ...full, rolesOfInterest: "", preferredLocation: "" }} />);
    expect(screen.getAllByText("Not provided")).toHaveLength(2);
    expect(screen.getByText("applicant-cv.pdf")).toBeInTheDocument();
  });

  it("T-3 shows 'Not provided' only for the empty field", () => {
    render(<ProfileSummary profile={{ ...full, rolesOfInterest: "   " }} />);
    expect(screen.getAllByText("Not provided")).toHaveLength(1);
    expect(screen.getByText("Chennai")).toBeInTheDocument();
  });
});
