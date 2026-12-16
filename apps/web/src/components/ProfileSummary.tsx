import type { JourneyProfile } from "../api";

interface Props {
  profile: JourneyProfile;
}

const orNotProvided = (value: string) => (value.trim() === "" ? "Not provided" : value);

export function ProfileSummary({ profile }: Props) {
  return (
    <div className="profile-summary">
      <h2>Your submitted profile</h2>
      <dl>
        <dt>Profile file</dt>
        <dd>{profile.fileName}</dd>
        <dt>Date submitted</dt>
        <dd>{new Date(profile.submittedAt).toLocaleDateString()}</dd>
        <dt>Roles you're interested in</dt>
        <dd>{orNotProvided(profile.rolesOfInterest)}</dd>
        <dt>Preferred location</dt>
        <dd>{orNotProvided(profile.preferredLocation)}</dd>
      </dl>
    </div>
  );
}
