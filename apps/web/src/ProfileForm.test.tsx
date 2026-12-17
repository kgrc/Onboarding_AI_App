import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ProfileForm } from "./components/ProfileForm";

const MB5 = 5 * 1024 * 1024;
const PDF = "application/pdf";
const DOC = "application/msword";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function makeFile(name: string, type: string, size = 1000) {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

const fileInput = () => screen.getByLabelText(/Your profile \(CV or resume\)/) as HTMLInputElement;
const rolesInput = () => screen.getByLabelText(/Roles you're interested in/) as HTMLTextAreaElement;
const locationInput = () => screen.getByLabelText(/Preferred location/) as HTMLInputElement;
const submitButton = () => screen.getByRole("button", { name: /submit/i });

function choose(file: File) {
  fireEvent.change(fileInput(), { target: { files: [file] } });
}

function renderForm(onSubmit = vi.fn(async () => undefined)) {
  render(<ProfileForm onSubmit={onSubmit} />);
  return onSubmit;
}

describe("ProfileForm fields", () => {
  it("AC-3 shows the three fields in order: profile file, roles, preferred location", () => {
    renderForm();
    const [file, roles, location] = [fileInput(), rolesInput(), locationInput()];
    expect(file.compareDocumentPosition(roles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(roles.compareDocumentPosition(location) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelectorAll("input:not([type=hidden]), textarea, select")).toHaveLength(3);
  });

  it("AC-3 the profile field is a file picker that accepts Word (.doc, .docx) and PDF", () => {
    renderForm();
    const file = fileInput();
    expect(file).toHaveAttribute("type", "file");
    const accept = (file.getAttribute("accept") ?? "").split(",").map((a) => a.trim());
    for (const a of [".pdf", ".doc", ".docx", PDF, DOC, DOCX]) expect(accept).toContain(a);
    expect(accept).not.toContain("image/png");
  });

  it("AC-3 roles is a multi-line text box limited to 500 characters", () => {
    renderForm();
    expect(rolesInput().tagName).toBe("TEXTAREA");
    expect(rolesInput()).toHaveAttribute("maxLength", "500");
  });

  it("AC-3 preferred location is a single-line text box limited to 100 characters", () => {
    renderForm();
    expect(locationInput().tagName).toBe("INPUT");
    expect(locationInput()).toHaveAttribute("type", "text");
    expect(locationInput()).toHaveAttribute("maxLength", "100");
  });

  it("AC-4 labels say (required) or (optional), and the profile field has aria-required='true'", () => {
    renderForm();
    expect(screen.getByLabelText("Your profile (CV or resume) (required)")).toBe(fileInput());
    expect(screen.getByLabelText("Roles you're interested in (optional)")).toBe(rolesInput());
    expect(screen.getByLabelText("Preferred location (optional)")).toBe(locationInput());
    expect(fileInput()).toHaveAttribute("aria-required", "true");
  });
});

describe("ProfileForm validation", () => {
  it("AC-5 submitting without a file shows 'Please upload your profile.' next to the field and sends nothing", async () => {
    const onSubmit = renderForm();
    await userEvent.click(submitButton());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Please upload your profile.");
    expect(fileInput()).toHaveAccessibleDescription(expect.stringContaining("Please upload your profile."));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-6 a file that isn't Word or PDF shows an error next to the profile field and sends nothing", async () => {
    const onSubmit = renderForm();
    choose(makeFile("photo.png", "image/png"));
    await userEvent.click(submitButton());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent?.trim()).not.toBe("");
    expect(fileInput()).toHaveAccessibleDescription(expect.stringContaining(alert.textContent?.trim() ?? "?"));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-6 a file over 5 MB shows an error next to the profile field and sends nothing", async () => {
    const onSubmit = renderForm();
    choose(makeFile("big.pdf", PDF, MB5 + 1));
    await userEvent.click(submitButton());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent?.trim()).not.toBe("");
    expect(fileInput()).toHaveAccessibleDescription(expect.stringContaining(alert.textContent?.trim() ?? "?"));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-6 accepts a PDF of exactly 5 MB, and .doc and .docx files", async () => {
    for (const file of [makeFile("cv.pdf", PDF, MB5), makeFile("cv.doc", DOC), makeFile("cv.docx", DOCX)]) {
      const onSubmit = vi.fn(async () => undefined);
      const { unmount } = render(<ProfileForm onSubmit={onSubmit} />);
      choose(file);
      await userEvent.click(submitButton());
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit.mock.calls[0]).toEqual([expect.objectContaining({ file })]);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      unmount();
    }
  });

  it("AC-7 roles over 500 characters show an error and send nothing", async () => {
    const onSubmit = renderForm();
    choose(makeFile("cv.pdf", PDF));
    fireEvent.change(rolesInput(), { target: { value: "r".repeat(501) } });
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-7 a location over 100 characters shows an error and sends nothing", async () => {
    const onSubmit = renderForm();
    choose(makeFile("cv.pdf", PDF));
    fireEvent.change(locationInput(), { target: { value: "l".repeat(101) } });
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-7 accepts exactly 500 characters of roles and 100 of location", async () => {
    const onSubmit = renderForm();
    choose(makeFile("cv.pdf", PDF));
    fireEvent.change(rolesInput(), { target: { value: "r".repeat(500) } });
    fireEvent.change(locationInput(), { target: { value: "l".repeat(100) } });
    await userEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ rolesOfInterest: "r".repeat(500), preferredLocation: "l".repeat(100) })
    );
  });

  it("AC-8 keeps the entered values after a validation error", async () => {
    const onSubmit = renderForm();
    await userEvent.type(rolesInput(), "Data analyst");
    await userEvent.type(locationInput(), "Pune");
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Please upload your profile.");
    expect(rolesInput()).toHaveValue("Data analyst");
    expect(locationInput()).toHaveValue("Pune");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("AC-8 shows the server's error and keeps the entered values and file when submitting fails", async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error("File is larger than 5 MB")).mockResolvedValue(undefined);
    render(<ProfileForm onSubmit={onSubmit} />);
    const file = makeFile("cv.pdf", PDF);
    choose(file);
    await userEvent.type(rolesInput(), "Data analyst");
    await userEvent.type(locationInput(), "Pune");
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("File is larger than 5 MB");
    expect(rolesInput()).toHaveValue("Data analyst");
    expect(locationInput()).toHaveValue("Pune");

    await userEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit).toHaveBeenLastCalledWith({ file, rolesOfInterest: "Data analyst", preferredLocation: "Pune" });
  });

  it("AC-9 can be submitted with only the profile file, leaving the text fields empty", async () => {
    const onSubmit = renderForm();
    const file = makeFile("cv.docx", DOCX);
    choose(file);
    await userEvent.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith({ file, rolesOfInterest: "", preferredLocation: "" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
