import type { JourneyProfile } from "../api";

export function ProfileSummary({ profile }: { profile: JourneyProfile }) {
  const date = new Date(profile.submittedAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
  return (
    <section className="profile-summary" aria-labelledby="profile-summary-heading">
      <h2 id="profile-summary-heading">Your submitted profile</h2>
      <dl>
        <dt>Profile file</dt>
        <dd>{profile.fileName}</dd>
        <dt>Date submitted</dt>
        <dd>{date}</dd>
        <dt>Roles you're interested in</dt>
        <dd>{profile.rolesOfInterest || "Not provided"}</dd>
        <dt>Preferred location</dt>
        <dd>{profile.preferredLocation || "Not provided"}</dd>
      </dl>
    </section>
  );
}
