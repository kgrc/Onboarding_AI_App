import type { OnboardingTask } from "../api";

export type OwnerFilterValue = "all" | OnboardingTask["owner"];

export const ownerLabels: Record<OwnerFilterValue, string> = {
  all: "All",
  "new-hire": "New hire",
  manager: "Manager",
  it: "IT",
  hr: "HR"
};

interface Props {
  value: OwnerFilterValue;
  onChange: (value: OwnerFilterValue) => void;
}

export function OwnerFilter({ value, onChange }: Props) {
  return (
    <div className="owner-filter">
      <label htmlFor="owner-filter">Show tasks for</label>
      <select
        id="owner-filter"
        value={value}
        onChange={(e) => onChange(e.target.value as OwnerFilterValue)}
      >
        {(Object.keys(ownerLabels) as OwnerFilterValue[]).map((key) => (
          <option key={key} value={key}>
            {ownerLabels[key]}
          </option>
        ))}
      </select>
    </div>
  );
}
