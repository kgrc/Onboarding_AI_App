import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

const fileInput = () => screen.getByLabelText(/Your profile \(CV or resume\)/) as HTMLInputElement;
const rolesInput = () => screen.getByLabelText(/Roles you're interested in/) as HTMLTextAreaElement;
const locationInput = () => screen.getByLabelText(/Preferred location/) as HTMLInputElement;
const form = () => fileInput().closest("form") as HTMLFormElement;
const submitButton = () => within(form()).getByRole("button", { name: /submit/i });

function choose(file: File) {
  // fireEvent bypasses the picker's accept filter, like a user choosing "All files".
  fireEvent.change(fileInput(), { target: { files: [file] } });
}

function setup() {
  const onSubmit = vi.fn(async (_submission: unknown) => undefined);
  render(<ProfileForm onSubmit={onSubmit} />);
  return onSubmit;
}

describe("ProfileForm", () => {
  it("AC-3 shows the three fields in order: profile file, roles, preferred location", () => {
    setup();
    const [file, roles, location] = [fileInput(), rolesInput(), locationInput()];
    expect(file.compareDocumentPosition(roles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(roles.compareDocumentPosition(location) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(form()).toContainElement(location);
  });

  it("AC-3 makes the profile a file picker for Word or PDF files", () => {
    setup();
    expect(fileInput()).toHaveAttribute("type", "file");
    const accept = fileInput().getAttribute("accept") ?? "";
    for (const ext of [".pdf", ".doc", ".docx"]) expect(accept.split(",")).toContain(ext);
    expect(accept).not.toMatch(/image|\.png|\.jpg/);
  });

  it("AC-3 makes roles a multi-line box of up to 500 characters and location a single-line box of up to 100", () => {
    setup();
    expect(rolesInput().tagName).toBe("TEXTAREA");
    expect(locationInput().tagName).toBe("INPUT");
    expect(locationInput()).toHaveAttribute("type", "text");
    expect(screen.getByRole("textbox", { name: /Roles you're interested in/ })).toBe(rolesInput());
    expect(screen.getByRole("textbox", { name: /Preferred location/ })).toBe(locationInput());
  });

  it("AC-4 labels each field (required) or (optional), with aria-required on the profile field", () => {
    setup();
    expect(fileInput()).toHaveAccessibleName("Your profile (CV or resume) (required)");
    expect(rolesInput()).toHaveAccessibleName("Roles you're interested in (optional)");
    expect(locationInput()).toHaveAccessibleName("Preferred location (optional)");
    expect(fileInput()).toHaveAttribute("aria-required", "true");
    expect(rolesInput()).not.toHaveAttribute("aria-required", "true");
    expect(locationInput()).not.toHaveAttribute("aria-required", "true");
  });

  it("AC-5 shows 'Please upload your profile.' next to the profile field and sends nothing when no file is chosen", async () => {
    const onSubmit = setup();
    await userEvent.click(submitButton());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Please upload your profile.");
    expect(fileInput()).toHaveAccessibleDescription(expect.stringContaining("Please upload your profile."));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-6 shows an error next to the profile field and sends nothing for a file that isn't Word or PDF", async () => {
    for (const file of [makeFile("photo.png", "image/png"), makeFile("notes.txt", "text/plain")]) {
      const onSubmit = setup();
      choose(file);
      await userEvent.click(submitButton());
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent("File must be a Word or PDF document");
      expect(fileInput()).toHaveAttribute("aria-invalid", "true");
      expect(fileInput()).toHaveAccessibleDescription(alert.textContent?.trim() ?? "");
      expect(onSubmit).not.toHaveBeenCalled();
      cleanup();
    }
  });

  it("AC-6 shows an error next to the profile field and sends nothing for a file over 5 MB", async () => {
    const onSubmit = setup();
    choose(makeFile("cv.pdf", "application/pdf", MB5 + 1));
    await userEvent.click(submitButton());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("File is larger than 5 MB");
    expect(fileInput()).toHaveAccessibleDescription(alert.textContent?.trim() ?? "");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-6 accepts a file of exactly 5 MB", async () => {
    const onSubmit = setup();
    choose(makeFile("cv.pdf", "application/pdf", MB5));
    await userEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("AC-6 accepts .doc and .docx files, including a .docx whose type the browser leaves empty", async () => {
    for (const file of [
      makeFile("cv.doc", "application/msword"),
      makeFile("cv.docx", DOCX),
      makeFile("cv.docx", "")
    ]) {
      const onSubmit = setup();
      choose(file);
      await userEvent.click(submitButton());
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit.mock.calls[0][0]).toMatchObject({ fileName: file.name, sizeBytes: 1000 });
      cleanup();
    }
  });

  async function typePastLimit(input: () => HTMLInputElement | HTMLTextAreaElement, limit: number, name: string) {
    const onSubmit = setup();
    choose(makeFile("cv.pdf", "application/pdf"));
    await userEvent.type(input(), "x".repeat(limit + 5));
    await userEvent.click(submitButton());
    if (input().value.length > limit) {
      // The text could be entered, so it must be refused with an error.
      expect(await screen.findByRole("alert"), name).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    } else {
      expect(input().value).toHaveLength(limit);
      const sent = onSubmit.mock.calls[0]?.[0] as Record<string, string> | undefined;
      expect(Object.values(sent ?? {}).every((v) => typeof v !== "string" || v.length <= limit)).toBe(true);
    }
  }

  it("AC-7 roles over 500 characters can't be entered or show an error, and nothing over the limit is sent", async () => {
    await typePastLimit(rolesInput, 500, "roles");
  });

  it("AC-7 a location over 100 characters can't be entered or shows an error, and nothing over the limit is sent", async () => {
    await typePastLimit(locationInput, 100, "location");
  });

  it("AC-7 refuses over-limit text that bypasses the box's own limit with an error, and sends nothing", async () => {
    const onSubmit = setup();
    choose(makeFile("cv.pdf", "application/pdf"));
    // Setting the value directly skips maxLength, as pasting through script or an old browser could.
    fireEvent.change(rolesInput(), { target: { value: "r".repeat(501) } });
    fireEvent.change(locationInput(), { target: { value: "l".repeat(101) } });
    await userEvent.click(submitButton());
    expect(await screen.findAllByRole("alert")).not.toHaveLength(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-7 sends exactly 500 characters of roles and 100 of location", async () => {
    const onSubmit = setup();
    choose(makeFile("cv.pdf", "application/pdf"));
    fireEvent.change(rolesInput(), { target: { value: "r".repeat(500) } });
    fireEvent.change(locationInput(), { target: { value: "l".repeat(100) } });
    await userEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ rolesOfInterest: "r".repeat(500), preferredLocation: "l".repeat(100) })
    );
  });

  it("AC-8 keeps the roles and location already entered when the profile file is missing", async () => {
    setup();
    await userEvent.type(rolesInput(), "Product designer");
    await userEvent.type(locationInput(), "Manchester");
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Please upload your profile.");
    expect(rolesInput()).toHaveValue("Product designer");
    expect(locationInput()).toHaveValue("Manchester");
  });

  it("AC-8 keeps the chosen file and the text when the file is rejected", async () => {
    const onSubmit = setup();
    await userEvent.type(rolesInput(), "Backend engineer");
    await userEvent.type(locationInput(), "Bristol");
    choose(makeFile("big.pdf", "application/pdf", MB5 + 1));
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(rolesInput()).toHaveValue("Backend engineer");
    expect(locationInput()).toHaveValue("Bristol");
    expect(fileInput().files?.[0]?.name).toBe("big.pdf");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-8 shows a server error as an alert and keeps the values entered", async () => {
    const onSubmit = vi.fn(async () => {
      throw new Error("Profile has already been submitted");
    });
    render(<ProfileForm onSubmit={onSubmit} />);
    choose(makeFile("cv.pdf", "application/pdf"));
    await userEvent.type(rolesInput(), "QA lead");
    await userEvent.type(locationInput(), "Glasgow");
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Profile has already been submitted");
    expect(rolesInput()).toHaveValue("QA lead");
    expect(locationInput()).toHaveValue("Glasgow");
  });

  it("AC-9 submits with only the profile file, sending its details and no text fields", async () => {
    const onSubmit = setup();
    choose(makeFile("jane-cv.pdf", "application/pdf", 2048));
    await userEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const sent = onSubmit.mock.calls[0][0] as Record<string, unknown>;
    expect(sent).toMatchObject({ fileName: "jane-cv.pdf", contentType: "application/pdf", sizeBytes: 2048 });
    expect(sent.rolesOfInterest ?? "").toBe("");
    expect(sent.preferredLocation ?? "").toBe("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("AC-9 sends the roles and location when they are filled in", async () => {
    const onSubmit = setup();
    await userEvent.upload(fileInput(), makeFile("cv.pdf", "application/pdf"));
    await userEvent.type(rolesInput(), "Frontend engineer");
    await userEvent.type(locationInput(), "Leeds");
    await userEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith({
      fileName: "cv.pdf",
      contentType: "application/pdf",
      sizeBytes: 1000,
      rolesOfInterest: "Frontend engineer",
      preferredLocation: "Leeds"
    });
  });
});
