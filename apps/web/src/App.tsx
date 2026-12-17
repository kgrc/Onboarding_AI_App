import { useEffect, useRef, useState } from "react";
import {
  fetchJourney,
  fetchTasks,
  setTaskStatus,
  submitDocument,
  submitProfile,
  type JourneyStep,
  type ProfileSubmission,
  type OnboardingTask
} from "./api";
import { JourneyTracker } from "./components/JourneyTracker";
import { OwnerFilter, ownerLabels, type OwnerFilterValue } from "./components/OwnerFilter";
import { LoadError } from "./components/LoadError";
import { ProfileForm } from "./components/ProfileForm";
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

  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [profileThanks, setProfileThanks] = useState(false);
  const thanksRef = useRef<HTMLParagraphElement>(null);

  // The form unmounts on success; move focus to the confirmation so it isn't lost.
  useEffect(() => {
    if (profileThanks) thanksRef.current?.focus();
  }, [profileThanks]);

  async function submitJourneyProfile(body: ProfileSubmission) {
    // Errors propagate to ProfileForm, which shows them next to the form.
    setJourney(await submitProfile(body));
    setSelectedId(undefined);
    setProfileThanks(true);
  }

  const currentStep = journey?.find((s) => s.status === "current");
  const selectedStep = journey?.find((s) => s.id === selectedId) ?? currentStep;

  function stepDetails(step: JourneyStep) {
    if (step.status === "upcoming") return <p>This step hasn't started yet.</p>;
    if (step.id === "profile-submitted") {
      if (step.status === "current") return <ProfileForm onSubmit={submitJourneyProfile} />;
      return step.profile ? <ProfileSummary profile={step.profile} /> : null;
    }
    if (step.status === "current") return <StepDocuments documents={step.documents} onSubmit={submitJourneyDocument} />;
    return null;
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
      {journeyError ? (
        <p role="alert">We couldn't load your hiring journey.</p>
      ) : !journey ? (
        <p>Loading your hiring journey…</p>
      ) : (
        <>
          <JourneyTracker steps={journey} selectedId={selectedStep?.id} onSelect={setSelectedId} />
          {profileThanks && (
            <p role="status" ref={thanksRef} tabIndex={-1}>
              Thanks! Your profile has been submitted.
            </p>
          )}
          {selectedStep && stepDetails(selectedStep)}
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
