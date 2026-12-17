import type { ProfileDetails } from "../api";

interface Props {
  profile: ProfileDetails;
}

export function ProfileSummary({ profile }: Props) {
  return (
    <dl className="profile-summary">
      <dt>Profile file</dt>
      <dd>{profile.fileName}</dd>
      <dt>Date submitted</dt>
      <dd>{new Date(profile.submittedAt).toLocaleDateString()}</dd>
      <dt>Roles you're interested in</dt>
      <dd>{profile.rolesOfInterest || "Not provided"}</dd>
      <dt>Preferred location</dt>
      <dd>{profile.preferredLocation || "Not provided"}</dd>
    </dl>
  );
}
