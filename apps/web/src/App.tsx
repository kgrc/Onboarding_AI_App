import { useEffect, useRef, useState } from "react";
import {
  fetchJourney,
  fetchTasks,
  setTaskStatus,
  submitDocument,
  submitProfile,
  type JourneyStep,
  type OnboardingTask
} from "./api";
import { JourneyTracker } from "./components/JourneyTracker";
import { OwnerFilter, ownerLabels, type OwnerFilterValue } from "./components/OwnerFilter";
import { LoadError } from "./components/LoadError";
import { ProfileForm, profileFileDetails, type ProfileFormValues } from "./components/ProfileForm";
import { ProfileSummary } from "./components/ProfileSummary";
import { StepDocuments } from "./components/StepDocuments";
import { TaskList } from "./components/TaskList";

export default function App() {
  const [tasks, setTasks] = useState<OnboardingTask[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilterValue>("all");

  async function loadTasks() {
    setLoading(true);
    setLoadError(null);
    try {
      setTasks(await fetchTasks());
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const [journey, setJourney] = useState<JourneyStep[] | null>(null);
  const [journeyError, setJourneyError] = useState(false);

  useEffect(() => {
    void loadTasks();
    fetchJourney().then(setJourney, () => setJourneyError(true));
  }, []);

  async function submitJourneyDocument(id: string, file: File) {
    // Errors propagate to StepDocuments, which shows them next to the document.
    const updated = await submitDocument(id, { fileName: file.name, contentType: file.type, sizeBytes: file.size });
    setJourney(
      (current) =>
        current?.map((step) => ({
          ...step,
          documents: step.documents.map((d) => (d.id === updated.id ? updated : d))
        })) ?? null
    );
  }

  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [profileThanks, setProfileThanks] = useState(false);
  const thanksRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    // The form (and its focused button) is gone after a submit: move focus to the confirmation.
    if (profileThanks) thanksRef.current?.focus();
  }, [profileThanks]);

  const currentStep = journey?.find((s) => s.status === "current");
  const selectedStep = journey?.find((s) => s.id === (selectedStepId ?? currentStep?.id));

  async function submitJourneyProfile({ file, rolesOfInterest, preferredLocation }: ProfileFormValues) {
    const updated = await submitProfile({
      ...profileFileDetails(file),
      rolesOfInterest,
      preferredLocation
    });
    setJourney(updated);
    setSelectedStepId(null);
    setProfileThanks(true);
  }

  function renderStepDetails(step: JourneyStep) {
    if (step.status === "upcoming") return <p>This step hasn't started yet.</p>;
    if (step.id === "profile-submitted") {
      return step.profile ? (
        <ProfileSummary profile={step.profile} />
      ) : step.status === "current" ? (
        <ProfileForm onSubmit={submitJourneyProfile} />
      ) : null;
    }
    return <StepDocuments documents={step.documents} onSubmit={submitJourneyDocument} />;
  }

  async function toggle(task: OnboardingTask) {
    try {
      const updated = await setTaskStatus(task.id, task.status === "done" ? "todo" : "done");
      setTasks((current) => current?.map((t) => (t.id === updated.id ? updated : t)) ?? null);
      setUpdateError(null);
    } catch (e) {
      setUpdateError((e as Error).message);
    }
  }

  const done = tasks?.filter((t) => t.status === "done").length ?? 0;
  const visibleTasks =
    ownerFilter === "all" ? tasks ?? [] : (tasks ?? []).filter((t) => t.owner === ownerFilter);

  return (
    <main>
      <h1>Welcome aboard</h1>
      <p role="status" tabIndex={-1} ref={thanksRef}>
        {profileThanks ? "Thanks! Your profile has been submitted." : ""}
      </p>
      {journeyError ? (
        <p role="alert">We couldn't load your hiring journey.</p>
      ) : !journey ? (
        <p>Loading your hiring journey…</p>
      ) : (
        <>
          <JourneyTracker steps={journey} selectedId={selectedStep?.id} onSelect={setSelectedStepId} />
          <section id="journey-step-details" aria-label="Step details">{selectedStep && renderStepDetails(selectedStep)}</section>
        </>
      )}
      {loading && <p>Loading your onboarding plan…</p>}
      {!loading && loadError && <LoadError detail={loadError} onRetry={loadTasks} />}
      {updateError && <p role="alert">{updateError}</p>}
      {!loading && tasks && (
        <>
          <p className="progress">
            {done} of {tasks.length} tasks complete
          </p>
          <OwnerFilter value={ownerFilter} onChange={setOwnerFilter} />
          {ownerFilter !== "all" && visibleTasks.length === 0 ? (
            <p>No tasks for {ownerLabels[ownerFilter]}.</p>
          ) : (
            <TaskList tasks={visibleTasks} onToggle={toggle} />
          )}
        </>
      )}
    </main>
  );
}
