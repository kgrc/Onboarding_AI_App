import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ProfileForm } from "./components/ProfileForm";

const MB5 = 5 * 1024 * 1024;
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function makeFile(name: string, type: string, size = 1000) {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

const profileInput = () => screen.getByLabelText(/Your profile \(CV or resume\)/) as HTMLInputElement;
const rolesInput = () => screen.getByLabelText(/Roles you're interested in/) as HTMLTextAreaElement;
const locationInput = () => screen.getByLabelText(/Preferred location/) as HTMLInputElement;
const submitButton = () => screen.getByRole("button", { name: /^submit/i });

// fireEvent bypasses the input's accept filter, so the form's own type check is exercised.
const choose = (file: File) => fireEvent.change(profileInput(), { target: { files: [file] } });

function setup() {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  render(<ProfileForm onSubmit={onSubmit} />);
  return onSubmit;
}

describe("ProfileForm fields", () => {
  it("AC-3 shows the three fields in order: profile file, roles, preferred location", () => {
    setup();
    const fields = [profileInput(), rolesInput(), locationInput()];
    expect(fields[0].compareDocumentPosition(fields[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fields[1].compareDocumentPosition(fields[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("AC-3 the profile field is a file picker accepting Word (.doc, .docx) or PDF", () => {
    setup();
    const input = profileInput();
    expect(input.type).toBe("file");
    expect(input.multiple).toBe(false);
    const accept = input.accept.split(",").map((a) => a.trim());
    for (const a of [".pdf", ".doc", ".docx", "application/pdf", "application/msword", DOCX]) {
      expect(accept).toContain(a);
    }
    expect(accept).not.toContain("image/png");
    expect(accept).not.toContain("image/jpeg");
  });

  it("AC-3 roles is a multi-line text box limited to 500 characters", () => {
    setup();
    expect(rolesInput().tagName).toBe("TEXTAREA");
    expect(rolesInput().maxLength).toBe(500);
  });

  it("AC-3 preferred location is a single-line text box limited to 100 characters", () => {
    setup();
    expect(locationInput().tagName).toBe("INPUT");
    expect(locationInput().type).toBe("text");
    expect(locationInput().maxLength).toBe(100);
  });

  it("AC-4 labels say (required) or (optional), and the profile field has aria-required='true'", () => {
    setup();
    expect(profileInput()).toHaveAccessibleName(/^Your profile \(CV or resume\)\s*\(required\)$/);
    expect(rolesInput()).toHaveAccessibleName(/^Roles you're interested in\s*\(optional\)$/);
    expect(locationInput()).toHaveAccessibleName(/^Preferred location\s*\(optional\)$/);
    expect(profileInput()).toHaveAttribute("aria-required", "true");
    expect(rolesInput()).not.toHaveAttribute("aria-required", "true");
    expect(locationInput()).not.toHaveAttribute("aria-required", "true");
  });
});

describe("ProfileForm validation", () => {
  it("AC-5 submitting without a profile file shows 'Please upload your profile.' next to that field and sends nothing", async () => {
    const onSubmit = setup();
    await userEvent.click(submitButton());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Please upload your profile.");
    expect(profileInput()).toHaveAccessibleDescription(/Please upload your profile\./);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-6 a file that isn't Word or PDF shows an error next to the profile field and sends nothing", async () => {
    const onSubmit = setup();
    choose(makeFile("photo.png", "image/png"));
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(profileInput().getAttribute("aria-describedby")).toBeTruthy();
    expect(profileInput()).toHaveAccessibleDescription(/\S/);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-6 / T-2 a PDF over 5 MB shows an error next to the profile field and sends nothing", async () => {
    const onSubmit = setup();
    choose(makeFile("cv.pdf", "application/pdf", MB5 + 1));
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(profileInput()).toHaveAccessibleDescription(/5 MB/);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("T-2 accepts a PDF of exactly 5 MB", async () => {
    const onSubmit = setup();
    const file = makeFile("cv.pdf", "application/pdf", MB5);
    choose(file);
    await userEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].file).toBe(file);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("AC-6 accepts .doc and .docx Word files, including a .doc the browser reports with no type", async () => {
    for (const file of [
      makeFile("cv.docx", DOCX),
      makeFile("cv.doc", "application/msword"),
      makeFile("old-cv.doc", "")
    ]) {
      const onSubmit = setup();
      choose(file);
      await userEvent.click(submitButton());
      expect(onSubmit, file.name).toHaveBeenCalledTimes(1);
      expect(onSubmit.mock.calls[0][0].file).toBe(file);
      cleanup();
    }
  });

  it("AC-7 roles over 500 characters shows an error and sends nothing", async () => {
    const onSubmit = setup();
    choose(makeFile("cv.pdf", "application/pdf"));
    // fireEvent.change bypasses maxLength, as a paste or script could.
    fireEvent.change(rolesInput(), { target: { value: "r".repeat(501) } });
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(rolesInput()).toHaveAccessibleDescription(/500/);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-7 preferred location over 100 characters shows an error and sends nothing", async () => {
    const onSubmit = setup();
    choose(makeFile("cv.pdf", "application/pdf"));
    fireEvent.change(locationInput(), { target: { value: "l".repeat(101) } });
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(locationInput()).toHaveAccessibleDescription(/100/);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-7 / T-2 typing stops at the limit, and text at exactly the limits is accepted", async () => {
    const onSubmit = setup();
    choose(makeFile("cv.pdf", "application/pdf"));
    fireEvent.change(rolesInput(), { target: { value: "r".repeat(500) } });
    fireEvent.change(locationInput(), { target: { value: "l".repeat(100) } });
    await userEvent.type(locationInput(), "x");
    expect(locationInput().value).toBe("l".repeat(100));
    await userEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ rolesOfInterest: "r".repeat(500), preferredLocation: "l".repeat(100) })
    );
  });

  it("AC-8 keeps the values already entered when there's an error", async () => {
    const onSubmit = setup();
    await userEvent.type(rolesInput(), "Frontend engineer");
    await userEvent.type(locationInput(), "Chennai");
    await userEvent.click(submitButton());
    expect(await screen.findByText("Please upload your profile.")).toBeInTheDocument();
    expect(rolesInput()).toHaveValue("Frontend engineer");
    expect(locationInput()).toHaveValue("Chennai");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-8 keeps the chosen file and the text when the file is rejected", async () => {
    setup();
    await userEvent.type(rolesInput(), "QA analyst");
    choose(makeFile("photo.png", "image/png"));
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(profileInput().files?.[0]?.name).toBe("photo.png");
    expect(rolesInput()).toHaveValue("QA analyst");
  });

  it("AC-5 clears the missing-file error once a valid file is submitted", async () => {
    const onSubmit = setup();
    await userEvent.click(submitButton());
    expect(await screen.findByText("Please upload your profile.")).toBeInTheDocument();
    choose(makeFile("cv.pdf", "application/pdf"));
    await userEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Please upload your profile.")).not.toBeInTheDocument();
  });
});

describe("ProfileForm submit", () => {
  it("AC-9 can be submitted with only the profile file, leaving the other fields empty", async () => {
    const onSubmit = setup();
    const file = makeFile("cv.pdf", "application/pdf");
    choose(file);
    await userEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ file, rolesOfInterest: "", preferredLocation: "" })
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("AC-9 submits the roles and location that were entered", async () => {
    const onSubmit = setup();
    const file = makeFile("cv.docx", DOCX);
    choose(file);
    await userEvent.type(rolesInput(), "Frontend engineer");
    await userEvent.type(locationInput(), "Chennai");
    await userEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ file, rolesOfInterest: "Frontend engineer", preferredLocation: "Chennai" })
    );
  });

  it("shows the API's error and keeps the values when submitting fails", async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error("Profile has already been submitted"));
    render(<ProfileForm onSubmit={onSubmit} />);
    choose(makeFile("cv.pdf", "application/pdf"));
    await userEvent.type(locationInput(), "Chennai");
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Profile has already been submitted");
    expect(locationInput()).toHaveValue("Chennai");
  });
});
