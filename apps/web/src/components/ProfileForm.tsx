import { useState, type FormEvent } from "react";
import type { ProfileSubmission } from "../api";

interface Props {
  onSubmit: (submission: ProfileSubmission) => Promise<void>;
}

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROLES = 500;
const MAX_LOCATION = 100;
const ACCEPT = ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const TYPE_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
};
const ALLOWED_TYPES = Object.values(TYPE_BY_EXTENSION);

// Browsers sometimes leave a .docx's type empty, so fall back to the extension.
function contentTypeOf(file: File): string {
  if (ALLOWED_TYPES.includes(file.type)) return file.type;
  if (file.type !== "") return file.type;
  return TYPE_BY_EXTENSION[file.name.split(".").pop()?.toLowerCase() ?? ""] ?? "";
}

export function ProfileForm({ onSubmit }: Props) {
  const [file, setFile] = useState<File | undefined>();
  const [roles, setRoles] = useState("");
  const [location, setLocation] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [rolesError, setRolesError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const type = file ? contentTypeOf(file) : "";
    const fe = !file
      ? "Please upload your profile."
      : !ALLOWED_TYPES.includes(type)
        ? "File must be a Word or PDF document"
        : file.size > MAX_BYTES
          ? "File is larger than 5 MB"
          : null;
    const re = roles.length > MAX_ROLES ? `Roles must be at most ${MAX_ROLES} characters.` : null;
    const le = location.length > MAX_LOCATION ? `Location must be at most ${MAX_LOCATION} characters.` : null;
    setFileError(fe);
    setRolesError(re);
    setLocationError(le);
    setFormError(null);
    if (fe || re || le || !file) return;
    setPending(true);
    try {
      await onSubmit({
        fileName: file.name,
        contentType: type,
        sizeBytes: file.size,
        ...(roles.trim() !== "" && { rolesOfInterest: roles }),
        ...(location.trim() !== "" && { preferredLocation: location })
      });
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="profile-form" onSubmit={(e) => void submit(e)} noValidate>
      <h2>Submit your profile</h2>
      <div>
        <label htmlFor="profile-file">Your profile (CV or resume) (required)</label>
        <input
          id="profile-file"
          type="file"
          accept={ACCEPT}
          aria-required="true"
          aria-invalid={fileError ? true : undefined}
          aria-describedby={fileError ? "profile-file-error" : undefined}
          onChange={(e) => {
            setFile(e.target.files?.[0]);
            setFileError(null);
          }}
        />
        {fileError && (
          <p id="profile-file-error" role="alert">
            {fileError}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="profile-roles">Roles you're interested in (optional)</label>
        <textarea
          id="profile-roles"
          maxLength={MAX_ROLES}
          value={roles}
          aria-invalid={rolesError ? true : undefined}
          aria-describedby={rolesError ? "profile-roles-error" : undefined}
          onChange={(e) => setRoles(e.target.value)}
        />
        {rolesError && (
          <p id="profile-roles-error" role="alert">
            {rolesError}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="profile-location">Preferred location (optional)</label>
        <input
          id="profile-location"
          type="text"
          maxLength={MAX_LOCATION}
          value={location}
          aria-invalid={locationError ? true : undefined}
          aria-describedby={locationError ? "profile-location-error" : undefined}
          onChange={(e) => setLocation(e.target.value)}
        />
        {locationError && (
          <p id="profile-location-error" role="alert">
            {locationError}
          </p>
        )}
      </div>
      {formError && <p role="alert">{formError}</p>}
      <button type="submit" disabled={pending}>
        Submit
      </button>
    </form>
  );
}
