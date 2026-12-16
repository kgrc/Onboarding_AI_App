import { useState } from "react";
import type { JourneyDocument } from "../api";

interface Props {
  documents: JourneyDocument[];
  onSubmit: (id: string, file: File) => Promise<void>;
}

const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

function validate(file: File | undefined): string | null {
  if (!file) return "Choose a file to upload";
  if (!ALLOWED_TYPES.includes(file.type)) return "File must be a PDF, JPG or PNG";
  if (file.size > MAX_BYTES) return "File is larger than 5 MB";
  return null;
}

export function StepDocuments({ documents, onSubmit }: Props) {
  const [files, setFiles] = useState<Record<string, File | undefined>>({});
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});

  async function submit(doc: JourneyDocument) {
    const file = files[doc.id];
    const error = validate(file);
    setErrors((e) => ({ ...e, [doc.id]: error }));
    if (error || !file) return;
    setPending((p) => ({ ...p, [doc.id]: true }));
    try {
      await onSubmit(doc.id, file);
    } catch (e) {
      setErrors((current) => ({ ...current, [doc.id]: (e as Error).message }));
    } finally {
      setPending((p) => ({ ...p, [doc.id]: false }));
    }
  }

  const allSubmitted = documents.length > 0 && documents.every((d) => d.status === "submitted");

  return (
    <section className="step-documents" aria-labelledby="step-documents-heading">
      <h2 id="step-documents-heading">Documents for this step</h2>
      {documents.length === 0 ? (
        <p>Nothing to submit right now.</p>
      ) : (
        <ul className="document-list">
          {documents.map((doc) => {
            const inputId = `upload-${doc.id}`;
            return (
              <li key={doc.id} className={`document ${doc.status}`}>
                <span className="document-name">{doc.name}</span>{" "}
                <span className="document-status">{doc.status === "submitted" ? "Submitted" : "Required"}</span>
                {doc.status === "submitted" ? (
                  <p className="document-file">
                    {doc.fileName}
                    {doc.submittedAt && <> · {new Date(doc.submittedAt).toLocaleDateString()}</>}
                  </p>
                ) : (
                  <div className="document-upload">
                    <label htmlFor={inputId}>Upload {doc.name}</label>
                    <input
                      id={inputId}
                      type="file"
                      accept={ACCEPT}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        setFiles((f) => ({ ...f, [doc.id]: file }));
                        setErrors((current) => ({ ...current, [doc.id]: null }));
                      }}
                    />
                    <button type="button" disabled={pending[doc.id]} onClick={() => void submit(doc)}>
                      Submit
                    </button>
                    {errors[doc.id] && <p role="alert">{errors[doc.id]}</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {allSubmitted && <p>All documents submitted. We'll review them and move you to the next step.</p>}
    </section>
  );
}
