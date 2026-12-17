import { useState, type FormEvent } from "react";

export interface ProfileFormValues {
  file: File;
  rolesOfInterest: string;
  preferredLocation: string;
}

interface Props {
  onSubmit: (values: ProfileFormValues) => Promise<void>;
}

const ALLOWED_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
];
const ACCEPT = `.pdf,.doc,.docx,${ALLOWED_TYPES.join(",")}`;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROLES = 500;
const MAX_LOCATION = 100;

function validateFile(file: File | undefined): string | null {
  if (!file) return "Please upload your profile.";
  if (!ALLOWED_TYPES.includes(file.type)) return "Your profile must be a Word (.doc, .docx) or PDF file.";
  if (file.size > MAX_BYTES) return "Your profile must be 5 MB or smaller.";
  return null;
}

export function ProfileForm({ onSubmit }: Props) {
  const [file, setFile] = useState<File | undefined>();
  const [roles, setRoles] = useState("");
  const [location, setLocation] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [rolesError, setRolesError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const fError = validateFile(file);
    const rError = roles.length > MAX_ROLES ? `Roles must be ${MAX_ROLES} characters or fewer.` : null;
    const lError = location.length > MAX_LOCATION ? `Location must be ${MAX_LOCATION} characters or fewer.` : null;
    setFileError(fError);
    setRolesError(rError);
    setLocationError(lError);
    if (fError || rError || lError || !file) return;
    setPending(true);
    try {
      await onSubmit({ file, rolesOfInterest: roles, preferredLocation: location });
    } catch (err) {
      setFileError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="profile-form" onSubmit={(e) => void submit(e)} noValidate>
      <div className="field">
        <label htmlFor="profile-file">Your profile (CV or resume) (required)</label>
        <input
          id="profile-file"
          type="file"
          accept={ACCEPT}
          aria-required="true"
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
      <div className="field">
        <label htmlFor="profile-roles">Roles you're interested in (optional)</label>
        <textarea
          id="profile-roles"
          maxLength={MAX_ROLES}
          value={roles}
          aria-describedby={rolesError ? "profile-roles-error" : undefined}
          onChange={(e) => setRoles(e.target.value)}
        />
        {rolesError && (
          <p id="profile-roles-error" role="alert">
            {rolesError}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor="profile-location">Preferred location (optional)</label>
        <input
          id="profile-location"
          type="text"
          maxLength={MAX_LOCATION}
          value={location}
          aria-describedby={locationError ? "profile-location-error" : undefined}
          onChange={(e) => setLocation(e.target.value)}
        />
        {locationError && (
          <p id="profile-location-error" role="alert">
            {locationError}
          </p>
        )}
      </div>
      <button type="submit" disabled={pending}>
        Submit
      </button>
    </form>
  );
}
