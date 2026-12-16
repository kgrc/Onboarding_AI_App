import type { OnboardingTask } from "../api";
import { ownerLabels } from "./OwnerFilter";

type Owner = OnboardingTask["owner"];

export interface BadgeColours {
  background: string;
  text: string;
}

/** The one place that maps an owner to its badge colours. All pairs meet WCAG AA (4.5:1). */
export const ownerBadgeColours: Record<Owner, BadgeColours> = {
  "new-hire": { background: "#dbeafe", text: "#1e3a8a" },
  manager: { background: "#ede9fe", text: "#4c1d95" },
  it: { background: "#d1fae5", text: "#065f46" },
  hr: { background: "#fce7f3", text: "#9d174d" }
};

/** Neutral grey used for owner values the app does not recognise. */
export const unknownOwnerColours: BadgeColours = { background: "#e5e7eb", text: "#374151" };

function isKnownOwner(owner: string): owner is Owner {
  return Object.prototype.hasOwnProperty.call(ownerBadgeColours, owner);
}

export function ownerBadgeStyle(owner: string): { label: string; colours: BadgeColours } {
  if (isKnownOwner(owner)) return { label: ownerLabels[owner], colours: ownerBadgeColours[owner] };
  return { label: owner, colours: unknownOwnerColours };
}

interface Props {
  // A plain string so unexpected values from the API still render instead of failing.
  owner: string;
}

export function OwnerBadge({ owner }: Props) {
  const { label, colours } = ownerBadgeStyle(owner);
  return (
    <span
      className="owner-badge"
      aria-label={`Owner: ${label}`}
      style={{ backgroundColor: colours.background, color: colours.text }}
    >
      {label}
    </span>
  );
}
