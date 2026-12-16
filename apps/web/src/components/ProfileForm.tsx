import { useRef, useState, type FormEvent } from "react";

export interface ProfileFormValues {
  file: File;
  rolesOfInterest: string;
  preferredLocation: string;
}

interface Props {
  onSubmit: (values: ProfileFormValues) => Promise<void>;
}

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROLES = 500;
const MAX_LOCATION = 100;
const ALLOWED_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
];
const ALLOWED_EXTENSIONS = [".pdf", ".doc", ".docx"];
const ACCEPT = [...ALLOWED_EXTENSIONS, ...ALLOWED_TYPES].join(",");

const TYPES_BY_EXTENSION: Record<string, string> = {
  ".pdf": ALLOWED_TYPES[0],
  ".doc": ALLOWED_TYPES[1],
  ".docx": ALLOWED_TYPES[2]
};

// File details only; the file's contents are never read or sent. A browser-reported type
// that isn't on the allowed list (e.g. application/octet-stream) falls back to the extension.
export function profileFileDetails(file: File) {
  const ext = file.name.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? "";
  const contentType = ALLOWED_TYPES.includes(file.type) ? file.type : TYPES_BY_EXTENSION[ext] ?? file.type;
  return { fileName: file.name, contentType, sizeBytes: file.size };
}

function validateFile(file: File | undefined): string | null {
  if (!file) return "Please upload your profile.";
  const name = file.name.toLowerCase();
  const okType = ALLOWED_TYPES.includes(file.type) || ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext));
  if (!okType) return "Your profile must be a Word (.doc, .docx) or PDF file.";
  if (file.size > MAX_BYTES) return "Your profile must be 5 MB or smaller.";
  return null;
}

interface Errors {
  file?: string;
  roles?: string;
  location?: string;
  submit?: string;
}

export function ProfileForm({ onSubmit }: Props) {
  const [file, setFile] = useState<File | undefined>();
  const [roles, setRoles] = useState("");
  const [location, setLocation] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const rolesRef = useRef<HTMLTextAreaElement>(null);
  const locationRef = useRef<HTMLInputElement>(null);
  const submitErrorRef = useRef<HTMLParagraphElement>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    const fileError = validateFile(file);
    if (fileError) next.file = fileError;
    if (roles.length > MAX_ROLES) next.roles = `Roles must be ${MAX_ROLES} characters or fewer.`;
    if (location.length > MAX_LOCATION) next.location = `Preferred location must be ${MAX_LOCATION} characters or fewer.`;
    setErrors(next);
    if (next.file || next.roles || next.location || !file) {
      (next.file ? fileRef : next.roles ? rolesRef : locationRef).current?.focus();
      return;
    }
    if (pending) return;
    setPending(true);
    try {
      await onSubmit({ file, rolesOfInterest: roles, preferredLocation: location });
    } catch (err) {
      setErrors({ submit: (err as Error).message });
      setTimeout(() => submitErrorRef.current?.focus(), 0);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="profile-form" onSubmit={(e) => void submit(e)} noValidate>
      <h2>Submit your profile</h2>
      <div className="field">
        <label htmlFor="profile-file">Your profile (CV or resume) (required)</label>
        <input
          id="profile-file"
          ref={fileRef}
          aria-invalid={errors.file ? true : undefined}
          type="file"
          accept={ACCEPT}
          aria-required="true"
          aria-describedby={errors.file ? "profile-file-error" : undefined}
          onChange={(e) => {
            setFile(e.target.files?.[0]);
            setErrors((cur) => ({ ...cur, file: undefined }));
          }}
        />
        {errors.file && (
          <p id="profile-file-error" role="alert">
            {errors.file}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor="profile-roles">Roles you're interested in (optional)</label>
        <textarea
          id="profile-roles"
          ref={rolesRef}
          aria-invalid={errors.roles ? true : undefined}
          maxLength={MAX_ROLES}
          value={roles}
          aria-describedby={errors.roles ? "profile-roles-error" : undefined}
          onChange={(e) => setRoles(e.target.value)}
        />
        {errors.roles && (
          <p id="profile-roles-error" role="alert">
            {errors.roles}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor="profile-location">Preferred location (optional)</label>
        <input
          id="profile-location"
          ref={locationRef}
          aria-invalid={errors.location ? true : undefined}
          type="text"
          maxLength={MAX_LOCATION}
          value={location}
          aria-describedby={errors.location ? "profile-location-error" : undefined}
          onChange={(e) => setLocation(e.target.value)}
        />
        {errors.location && (
          <p id="profile-location-error" role="alert">
            {errors.location}
          </p>
        )}
      </div>
      <button type="submit" aria-disabled={pending}>
        {pending ? "Submitting…" : "Submit profile"}
      </button>
      {errors.submit && (
        <p role="alert" tabIndex={-1} ref={submitErrorRef}>
          {errors.submit}
        </p>
      )}
    </form>
  );
}
