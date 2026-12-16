import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { JourneyDocument } from "./api";
import { StepDocuments } from "./components/StepDocuments";

const MB5 = 5 * 1024 * 1024;

const required: JourneyDocument[] = [
  { id: "id-proof", name: "ID proof", status: "required" },
  { id: "education-certificates", name: "Education certificates", status: "required" },
  { id: "previous-employment-letter", name: "Previous employment letter", status: "required" }
];

function makeFile(name: string, type: string, size = 1000) {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

const item = (name: string) =>
  screen.getAllByRole("listitem").find((li) => within(li).queryByText(name)) as HTMLElement;

function choose(docName: string, file: File) {
  fireEvent.change(screen.getByLabelText(`Upload ${docName}`), { target: { files: [file] } });
}

describe("StepDocuments", () => {
  it("lists the documents for the step, each marked Required", () => {
    render(<StepDocuments documents={required} onSubmit={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Documents for this step" })).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    for (const li of items) expect(within(li).getByText("Required")).toBeInTheDocument();
  });

  it("gives each required document a labelled PDF/JPG/PNG file picker and a Submit button", () => {
    render(<StepDocuments documents={required} onSubmit={vi.fn()} />);
    for (const doc of required) {
      const input = screen.getByLabelText(`Upload ${doc.name}`);
      expect(input).toHaveAttribute("type", "file");
      expect(input.getAttribute("accept")).toMatch(/\.pdf/);
      expect(input.getAttribute("accept")).toMatch(/\.jpg/);
      expect(input.getAttribute("accept")).toMatch(/\.png/);
      expect(within(item(doc.name)).getByRole("button", { name: "Submit" })).toBeInTheDocument();
    }
  });

  it("submits a valid file", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<StepDocuments documents={required} onSubmit={onSubmit} />);
    const file = makeFile("passport.pdf", "application/pdf");
    choose("ID proof", file);
    fireEvent.click(within(item("ID proof")).getByRole("button", { name: "Submit" }));
    expect(onSubmit).toHaveBeenCalledWith("id-proof", file);
    expect(within(item("ID proof")).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows Submitted, the file name and the date for a submitted document", () => {
    const submittedAt = "2026-12-16T10:00:00.000Z";
    render(
      <StepDocuments
        documents={[{ ...required[0], status: "submitted", fileName: "passport.pdf", submittedAt }, ...required.slice(1)]}
        onSubmit={vi.fn()}
      />
    );
    const li = item("ID proof");
    expect(within(li).getByText("Submitted")).toBeInTheDocument();
    expect(li).toHaveTextContent("passport.pdf");
    expect(li).toHaveTextContent(new Date(submittedAt).toLocaleDateString());
    expect(screen.queryByLabelText("Upload ID proof")).not.toBeInTheDocument();
  });

  it("shows an error next to the document for a wrong file type and does not submit it", () => {
    const onSubmit = vi.fn();
    render(<StepDocuments documents={required} onSubmit={onSubmit} />);
    choose("ID proof", makeFile("notes.txt", "text/plain"));
    fireEvent.click(within(item("ID proof")).getByRole("button", { name: "Submit" }));
    expect(within(item("ID proof")).getByRole("alert")).toHaveTextContent("File must be a PDF, JPG or PNG");
    expect(within(item("Education certificates")).queryByRole("alert")).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows an error for a file over 5 MB and does not submit it", () => {
    const onSubmit = vi.fn();
    render(<StepDocuments documents={required} onSubmit={onSubmit} />);
    choose("Education certificates", makeFile("degree.png", "image/png", MB5 + 1));
    fireEvent.click(within(item("Education certificates")).getByRole("button", { name: "Submit" }));
    expect(within(item("Education certificates")).getByRole("alert")).toHaveTextContent("File is larger than 5 MB");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("accepts a JPG of exactly 5 MB", () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<StepDocuments documents={required} onSubmit={onSubmit} />);
    const file = makeFile("degree.jpg", "image/jpeg", MB5);
    choose("Education certificates", file);
    fireEvent.click(within(item("Education certificates")).getByRole("button", { name: "Submit" }));
    expect(onSubmit).toHaveBeenCalledWith("education-certificates", file);
  });

  it("shows an error when Submit is pressed with no file chosen", () => {
    const onSubmit = vi.fn();
    render(<StepDocuments documents={required} onSubmit={onSubmit} />);
    fireEvent.click(within(item("ID proof")).getByRole("button", { name: "Submit" }));
    expect(within(item("ID proof")).getByRole("alert")).toHaveTextContent("Choose a file to upload");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows the server error next to the document and keeps it Required when submitting fails", async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error("File is larger than 5 MB"));
    render(<StepDocuments documents={required} onSubmit={onSubmit} />);
    choose("ID proof", makeFile("passport.pdf", "application/pdf"));
    fireEvent.click(within(item("ID proof")).getByRole("button", { name: "Submit" }));
    expect(await within(item("ID proof")).findByRole("alert")).toHaveTextContent("File is larger than 5 MB");
    expect(within(item("ID proof")).getByText("Required")).toBeInTheDocument();
  });

  it("shows the all-submitted message only when every document is submitted", () => {
    const submitted = required.map((d) => ({
      ...d,
      status: "submitted" as const,
      fileName: `${d.id}.pdf`,
      submittedAt: "2026-12-16T10:00:00.000Z"
    }));
    const message = "All documents submitted. We'll review them and move you to the next step.";
    const { rerender } = render(<StepDocuments documents={[...submitted.slice(0, 2), required[2]]} onSubmit={vi.fn()} />);
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    rerender(<StepDocuments documents={submitted} onSubmit={vi.fn()} />);
    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it("shows 'Nothing to submit right now.' when the step needs no documents", () => {
    render(<StepDocuments documents={[]} onSubmit={vi.fn()} />);
    expect(screen.getByText("Nothing to submit right now.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByText(/All documents submitted/)).not.toBeInTheDocument();
  });
});
