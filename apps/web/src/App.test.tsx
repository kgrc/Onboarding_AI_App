import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const tasks = [
  { id: "t1", title: "Sign offer and policies", description: "Review and sign.", owner: "new-hire", status: "todo" },
  { id: "t2", title: "Laptop and accounts", description: "Issue a laptop.", owner: "it", status: "done" }
];

/** The journey request never settles unless a test handles it, so task-only tests see no journey list or alert. */
const pendingJourney = () => new Promise<Response>(() => undefined);
const isJourney = (url: string) => url.startsWith("/api/journey");
const onboardingCalls = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.filter(([url]) => String(url).startsWith("/api/onboarding")).length;

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => (isJourney(url) ? pendingJourney() : handler(url, init)))
  );
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

describe("App", () => {
  it("shows the onboarding tasks and progress", async () => {
    mockFetch(() => json(tasks));
    render(<App />);
    expect(await screen.findByText("Sign offer and policies")).toBeInTheDocument();
    expect(screen.getByText("1 of 2 tasks complete")).toBeInTheDocument();
  });

  it("marks a task done when its checkbox is ticked", async () => {
    mockFetch((url, init) =>
      init?.method === "PATCH" ? json({ ...tasks[0], status: "done" }) : json(tasks)
    );
    render(<App />);
    const checkbox = await screen.findByRole("checkbox", { name: /Sign offer and policies/ });
    await userEvent.click(checkbox);
    expect(await screen.findByText("2 of 2 tasks complete")).toBeInTheDocument();
  });

  it("shows an error when tasks fail to load", async () => {
    mockFetch(() => json({ error: "boom" }, 500));
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load tasks (500)");
  });
});

describe("App owner filter", () => {
  const filterTasks = [
    { id: "t1", title: "Sign offer and policies", description: "Review and sign.", owner: "new-hire", status: "todo" },
    { id: "t2", title: "Laptop and accounts", description: "Issue a laptop.", owner: "it", status: "done" },
    { id: "t3", title: "Meet your manager", description: "First 1:1.", owner: "manager", status: "todo" },
    { id: "t4", title: "Set up VPN", description: "Install the VPN client.", owner: "it", status: "todo" }
  ];

  const titles = () =>
    within(screen.getByRole("list")).getAllByRole("listitem").map((li) => li.querySelector(".title")?.textContent);

  async function renderLoaded(handler: (url: string, init?: RequestInit) => Response = () => json(filterTasks)) {
    mockFetch(handler);
    render(<App />);
    await screen.findByText("Sign offer and policies");
    return screen.getByRole("combobox", { name: "Show tasks for" });
  }

  it("shows the filter above the list with All selected by default", async () => {
    const filter = await renderLoaded();
    expect(filter).toHaveValue("all");
    const options = within(filter).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["All", "New hire", "Manager", "IT", "HR"]);
    expect(filter.compareDocumentPosition(screen.getByRole("list")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(titles()).toHaveLength(4);
  });

  it("does not show the filter while tasks are loading", () => {
    mockFetch(() => json(filterTasks));
    render(<App />);
    expect(screen.queryByRole("combobox", { name: "Show tasks for" })).not.toBeInTheDocument();
  });

  it("shows only tasks for the selected owner", async () => {
    const filter = await renderLoaded();
    await userEvent.selectOptions(filter, "IT");
    expect(titles()).toEqual(["Laptop and accounts", "Set up VPN"]);
    await userEvent.selectOptions(filter, "Manager");
    expect(titles()).toEqual(["Meet your manager"]);
  });

  it("shows every task again when All is selected", async () => {
    const filter = await renderLoaded();
    await userEvent.selectOptions(filter, "New hire");
    expect(titles()).toEqual(["Sign offer and policies"]);
    await userEvent.selectOptions(filter, "All");
    expect(titles()).toEqual(["Sign offer and policies", "Laptop and accounts", "Meet your manager", "Set up VPN"]);
  });

  it("shows a message when the selected owner has no tasks", async () => {
    const filter = await renderLoaded();
    await userEvent.selectOptions(filter, "HR");
    expect(screen.getByText("No tasks for HR.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("keeps the progress line counting all tasks whichever filter is selected", async () => {
    const filter = await renderLoaded();
    expect(screen.getByText("1 of 4 tasks complete")).toBeInTheDocument();
    await userEvent.selectOptions(filter, "Manager");
    expect(screen.getByText("1 of 4 tasks complete")).toBeInTheDocument();
    await userEvent.selectOptions(filter, "HR");
    expect(screen.getByText("1 of 4 tasks complete")).toBeInTheDocument();
  });

  it("keeps a ticked or unticked task visible while a filter is active", async () => {
    const filter = await renderLoaded((url, init) => {
      if (init?.method === "PATCH") {
        const id = url.split("/").pop();
        const { status } = JSON.parse(String(init.body));
        return json({ ...filterTasks.find((t) => t.id === id), status });
      }
      return json(filterTasks);
    });
    await userEvent.selectOptions(filter, "IT");

    await userEvent.click(screen.getByRole("checkbox", { name: /Set up VPN/ }));
    expect(await screen.findByText("2 of 4 tasks complete")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Set up VPN/ })).toBeChecked();

    await userEvent.click(screen.getByRole("checkbox", { name: /Laptop and accounts/ }));
    expect(await screen.findByText("1 of 4 tasks complete")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Laptop and accounts/ })).not.toBeChecked();

    expect(filter).toHaveValue("it");
    expect(titles()).toEqual(["Laptop and accounts", "Set up VPN"]);
  });
});

describe("App load error and retry", () => {
  /** Fetch mock whose GET responses come from a queue; each entry may be deferred until resolved by the test. */
  function mockGetSequence(responses: Array<() => Response | Promise<Response>>, patch?: () => Response) {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (isJourney(url)) return pendingJourney();
      if (init?.method === "PATCH" && patch) return patch();
      const next = responses.shift();
      if (!next) throw new Error("unexpected fetch");
      return next();
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  function deferred() {
    let resolve!: (r: Response) => void;
    const promise = new Promise<Response>((r) => (resolve = r));
    return { promise, resolve };
  }

  it("shows a friendly message with the technical detail and a Try again button", async () => {
    mockGetSequence([() => json({ error: "boom" }, 500)]);
    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We couldn't load your onboarding plan.");
    const detail = within(alert).getByText("Failed to load tasks (500)");
    expect(detail.tagName).toBe("SMALL");
    const button = screen.getByRole("button", { name: "Try again" });
    expect(alert.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("Loading your onboarding plan…")).not.toBeInTheDocument();
  });

  it("shows loading text while retrying, then the tasks and progress when the retry succeeds", async () => {
    const retry = deferred();
    const fetchMock = mockGetSequence([() => json({ error: "boom" }, 500), () => retry.promise]);
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Loading your onboarding plan…")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();

    retry.resolve(json(tasks));
    expect(await screen.findByText("Sign offer and policies")).toBeInTheDocument();
    expect(screen.getByText("1 of 2 tasks complete")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.queryByText("Loading your onboarding plan…")).not.toBeInTheDocument();
    expect(onboardingCalls(fetchMock)).toBe(2);
  });

  it("shows the error and Try again button again when the retry fails", async () => {
    mockGetSequence([() => json({ error: "boom" }, 500), () => json({ error: "down" }, 503)]);
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Failed to load tasks (503)")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't load your onboarding plan.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByText("Loading your onboarding plan…")).not.toBeInTheDocument();
  });

  it("shows the error again when fetch itself rejects (network error)", async () => {
    mockGetSequence([
      () => json({ error: "boom" }, 500),
      () => Promise.reject(new TypeError("Failed to fetch"))
    ]);
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Failed to fetch")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("cannot start a second retry while one is in progress", async () => {
    const retry = deferred();
    const fetchMock = mockGetSequence([() => json({ error: "boom" }, 500), () => retry.promise]);
    render(<App />);
    const button = await screen.findByRole("button", { name: "Try again" });
    await userEvent.click(button);
    await userEvent.click(button).catch(() => undefined);

    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(onboardingCalls(fetchMock)).toBe(2);

    retry.resolve(json(tasks));
    expect(await screen.findByText("Sign offer and policies")).toBeInTheDocument();
    expect(onboardingCalls(fetchMock)).toBe(2);
  });

  it("shows an update error without hiding the task list, and the list stays usable", async () => {
    let patchCalls = 0;
    mockGetSequence([() => json(tasks)], () =>
      ++patchCalls === 1 ? json({ error: "nope" }, 500) : json({ ...tasks[0], status: "done" })
    );
    render(<App />);
    const checkbox = await screen.findByRole("checkbox", { name: /Sign offer and policies/ });
    await userEvent.click(checkbox);

    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to update task (500)");
    expect(screen.getByRole("list")).toBeInTheDocument();
    expect(screen.getByText("1 of 2 tasks complete")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.queryByText("We couldn't load your onboarding plan.")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("checkbox", { name: /Sign offer and policies/ }));
    expect(await screen.findByText("2 of 2 tasks complete")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("App hiring journey", () => {
  const docs = [
    { id: "id-proof", name: "ID proof", status: "required" },
    { id: "education-certificates", name: "Education certificates", status: "required" },
    { id: "previous-employment-letter", name: "Previous employment letter", status: "required" }
  ];
  const journey = [
    { id: "profile-submitted", name: "Profile submitted", status: "completed", documents: [] },
    { id: "screening", name: "Screening", status: "completed", documents: [] },
    { id: "interviews", name: "Interviews", status: "completed", documents: [] },
    { id: "documents", name: "Documents", status: "current", documents: docs },
    { id: "offer-rolled-out", name: "Offer rolled out", status: "upcoming", documents: [] }
  ];

  function mockAll(journeyResponse: () => Response = () => json(journey)) {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/journey") return journeyResponse();
      if (url.startsWith("/api/journey/documents/") && init?.method === "POST") {
        const id = decodeURIComponent(url.split("/").pop() ?? "");
        const { fileName } = JSON.parse(String(init.body));
        const doc = docs.find((d) => d.id === id);
        return json({ ...doc, status: "submitted", fileName, submittedAt: "2026-12-16T10:00:00.000Z" });
      }
      return json(tasks);
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  async function upload(docName: string, fileName: string) {
    const li = screen.getAllByRole("listitem").find((item) => within(item).queryByText(docName)) as HTMLElement;
    await userEvent.upload(within(li).getByLabelText(`Upload ${docName}`), new File(["x"], fileName, { type: "application/pdf" }));
    await userEvent.click(within(li).getByRole("button", { name: "Submit" }));
    return li;
  }

  it("shows the hiring journey tracker above the onboarding tasks", async () => {
    mockAll();
    render(<App />);
    const heading = await screen.findByRole("heading", { name: "Your hiring journey" });
    await screen.findByText("Sign offer and policies");
    const taskList = screen.getByRole("checkbox", { name: /Sign offer and policies/ }).closest("ul") as HTMLElement;
    expect(heading.compareDocumentPosition(taskList) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("Step 4 of 5: Documents")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Documents for this step" })).toBeInTheDocument();
  });

  it("submits a document's file details to the API and shows it as Submitted", async () => {
    const fetchMock = mockAll();
    render(<App />);
    await screen.findByLabelText("Upload ID proof");
    const li = await upload("ID proof", "passport.pdf");

    expect(await within(li).findByText("Submitted")).toBeInTheDocument();
    expect(li).toHaveTextContent("passport.pdf");
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(post?.[0]).toBe("/api/journey/documents/id-proof");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ fileName: "passport.pdf", contentType: "application/pdf", sizeBytes: 1 });
  });

  it("shows the all-submitted message and stays on the Documents step after the last document", async () => {
    mockAll();
    render(<App />);
    await screen.findByLabelText("Upload ID proof");
    await upload("ID proof", "a.pdf");
    await upload("Education certificates", "b.pdf");
    await upload("Previous employment letter", "c.pdf");

    expect(
      await screen.findByText("All documents submitted. We'll review them and move you to the next step.")
    ).toBeInTheDocument();
    expect(screen.getByText("Step 4 of 5: Documents")).toBeInTheDocument();
    expect(screen.getByRole("listitem", { current: "step" })).toHaveTextContent("Documents");
  });

  it("shows the API's error next to the document when submitting fails", async () => {
    const fetchMock = mockAll();
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
      init?.method === "POST" ? json({ error: "File is larger than 5 MB" }, 400) : url === "/api/journey" ? json(journey) : json(tasks)
    );
    render(<App />);
    await screen.findByLabelText("Upload ID proof");
    const li = await upload("ID proof", "passport.pdf");
    expect(await within(li).findByRole("alert")).toHaveTextContent("File is larger than 5 MB");
    expect(within(li).getByText("Required")).toBeInTheDocument();
  });

  it("shows an error when the journey fails to load, while the tasks still work", async () => {
    mockAll(() => json({ error: "boom" }, 500));
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't load your hiring journey.");
    expect(await screen.findByText("Sign offer and policies")).toBeInTheDocument();
    expect(screen.getByText("1 of 2 tasks complete")).toBeInTheDocument();
  });

  it("shows loading text while the journey loads", () => {
    mockFetch(() => json(tasks));
    render(<App />);
    expect(screen.getByText("Loading your hiring journey…")).toBeInTheDocument();
  });
});

describe("App journey step details and profile submission", () => {
  const MB5 = 5 * 1024 * 1024;
  const docs = [
    { id: "id-proof", name: "ID proof", status: "required" },
    { id: "education-certificates", name: "Education certificates", status: "required" },
    { id: "previous-employment-letter", name: "Previous employment letter", status: "required" }
  ];
  const names = ["Profile submitted", "Screening", "Interviews", "Documents", "Offer rolled out"];
  const ids = ["profile-submitted", "screening", "interviews", "documents", "offer-rolled-out"];
  const journeyAt = (current: number, profile?: Record<string, unknown>) =>
    names.map((name, i) => ({
      id: ids[i],
      name,
      status: i < current ? "completed" : i === current ? "current" : "upcoming",
      documents: ids[i] === "documents" ? docs : [],
      ...(i === 0 && profile ? { profile } : {})
    }));
  const savedProfile = (body: Record<string, unknown>) => ({
    fileName: body.fileName,
    contentType: body.contentType,
    sizeBytes: body.sizeBytes,
    submittedAt: "2026-12-16T10:00:00.000Z",
    rolesOfInterest: String(body.rolesOfInterest ?? "").trim(),
    preferredLocation: String(body.preferredLocation ?? "").trim()
  });

  function mockJourney(initial = journeyAt(0)) {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/journey") return json(initial);
      if (url === "/api/journey/profile" && init?.method === "POST") {
        return json(journeyAt(1, savedProfile(JSON.parse(String(init.body)))));
      }
      return json(tasks);
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  const profilePosts = (fetchMock: ReturnType<typeof vi.fn>) =>
    fetchMock.mock.calls.filter(([url, init]) => url === "/api/journey/profile" && init?.method === "POST");
  const trackerButton = (name: string) => {
    const ol = document.querySelector("ol.journey-steps") as HTMLElement;
    return within(ol).getByRole("button", { name: new RegExp(name) });
  };
  const trackerItem = (name: string) => trackerButton(name).closest("li") as HTMLElement;
  const profileInput = () => screen.getByLabelText(/Your profile \(CV or resume\)/) as HTMLInputElement;
  const submitButton = () => screen.getByRole("button", { name: /^submit/i });
  function makeFile(name: string, type: string, size = 1000) {
    const file = new File(["%PDF-1.4 secret contents"], name, { type });
    Object.defineProperty(file, "size", { value: size });
    return file;
  }
  const choose = (file: File) => fireEvent.change(profileInput(), { target: { files: [file] } });

  it("AC-1 selects the current step by default and shows its details below the tracker", async () => {
    mockJourney();
    render(<App />);
    await screen.findByText("Step 1 of 5: Profile submitted");
    expect(trackerButton("Profile submitted")).toHaveAttribute("aria-pressed", "true");
    expect(trackerButton("Screening")).toHaveAttribute("aria-pressed", "false");
    const input = await screen.findByLabelText(/Your profile \(CV or resume\)/);
    const tracker = document.querySelector("ol.journey-steps") as HTMLElement;
    expect(tracker.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("AC-1 selecting another started step shows that step's details, like a tab", async () => {
    mockJourney(journeyAt(3));
    render(<App />);
    await screen.findByLabelText("Upload ID proof");
    expect(trackerButton("Documents")).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(trackerButton("Interviews"));
    expect(trackerButton("Interviews")).toHaveAttribute("aria-pressed", "true");
    expect(trackerButton("Documents")).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByLabelText("Upload ID proof")).not.toBeInTheDocument();
    expect(screen.queryByText("This step hasn't started yet.")).not.toBeInTheDocument();

    await userEvent.click(trackerButton("Documents"));
    expect(await screen.findByLabelText("Upload ID proof")).toBeInTheDocument();
    // Selecting a step never changes which step is current.
    expect(screen.getByText("Step 4 of 5: Documents")).toBeInTheDocument();
  });

  it("AC-2 selecting a step that hasn't started yet shows 'This step hasn't started yet.'", async () => {
    mockJourney();
    render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    await userEvent.click(trackerButton("Interviews"));
    expect(await screen.findByText("This step hasn't started yet.")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Your profile \(CV or resume\)/)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Documents for this step" })).not.toBeInTheDocument();
    expect(screen.getByText("Step 1 of 5: Profile submitted")).toBeInTheDocument();
  });

  it("AC-2 an upcoming Documents step shows the not-started message, not its upload form", async () => {
    mockJourney();
    render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    await userEvent.click(trackerButton("Documents"));
    expect(await screen.findByText("This step hasn't started yet.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Upload ID proof")).not.toBeInTheDocument();
  });

  it("AC-3 / T-6 the current Profile step shows the profile form and no Documents UI", async () => {
    mockJourney();
    render(<App />);
    expect(await screen.findByLabelText(/Your profile \(CV or resume\)/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Roles you're interested in/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Preferred location/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Documents for this step" })).not.toBeInTheDocument();
  });

  it("AC-5 submitting without a profile file shows the error and sends nothing", async () => {
    const fetchMock = mockJourney();
    render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    await userEvent.click(submitButton());
    expect(await screen.findByText("Please upload your profile.")).toBeInTheDocument();
    expect(profilePosts(fetchMock)).toHaveLength(0);
  });

  it("AC-6 a wrong-type or over-5 MB file shows an error and sends nothing", async () => {
    const fetchMock = mockJourney();
    render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    choose(makeFile("photo.png", "image/png"));
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    choose(makeFile("cv.pdf", "application/pdf", MB5 + 1));
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(profilePosts(fetchMock)).toHaveLength(0);
  });

  it("AC-7 / AC-8 over-limit text shows an error, sends nothing and keeps the values", async () => {
    const fetchMock = mockJourney();
    render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    choose(makeFile("cv.pdf", "application/pdf"));
    fireEvent.change(screen.getByLabelText(/Roles you're interested in/), { target: { value: "r".repeat(501) } });
    await userEvent.type(screen.getByLabelText(/Preferred location/), "Chennai");
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(profilePosts(fetchMock)).toHaveLength(0);
    expect(screen.getByLabelText(/Preferred location/)).toHaveValue("Chennai");
    expect(profileInput().files?.[0]?.name).toBe("cv.pdf");
  });

  it("AC-9 / T-5 submits only the file details and empty optional fields, never the file contents", async () => {
    const fetchMock = mockJourney();
    render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    choose(makeFile("applicant-cv.pdf", "application/pdf", 2048));
    await userEvent.click(submitButton());
    await screen.findByText("Thanks! Your profile has been submitted.");
    const posts = profilePosts(fetchMock);
    expect(posts).toHaveLength(1);
    expect(JSON.parse(String(posts[0][1]?.body))).toEqual({
      fileName: "applicant-cv.pdf",
      contentType: "application/pdf",
      sizeBytes: 2048,
      rolesOfInterest: "",
      preferredLocation: ""
    });
    expect(String(posts[0][1]?.body)).not.toContain("secret contents");
  });

  it("F1 sends the docx MIME type when the browser reports application/octet-stream", async () => {
    const fetchMock = mockJourney();
    render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    choose(makeFile("cv.docx", "application/octet-stream", 10));
    await userEvent.click(submitButton());
    await screen.findByText("Thanks! Your profile has been submitted.");
    expect(JSON.parse(String(profilePosts(fetchMock)[0][1]?.body)).contentType).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
  });

  it("F4 moves focus to the confirmation message after a successful submit", async () => {
    mockJourney();
    render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    choose(makeFile("cv.pdf", "application/pdf"));
    await userEvent.click(submitButton());
    const thanks = await screen.findByText("Thanks! Your profile has been submitted.");
    expect(document.activeElement).toBe(thanks);
  });

  it("F5 moves focus to the profile field after an empty submit", async () => {
    mockJourney();
    render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    await userEvent.click(submitButton());
    await screen.findByText("Please upload your profile.");
    expect(document.activeElement).toBe(profileInput());
    expect(profileInput()).toHaveAttribute("aria-invalid", "true");
  });

  it("T-5 sends application/msword for a .doc file the browser reports with no type", async () => {
    const fetchMock = mockJourney();
    render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    choose(makeFile("old-cv.doc", "", 10));
    await userEvent.click(submitButton());
    await screen.findByText("Thanks! Your profile has been submitted.");
    expect(JSON.parse(String(profilePosts(fetchMock)[0][1]?.body))).toMatchObject({
      fileName: "old-cv.doc",
      contentType: "application/msword",
      sizeBytes: 10
    });
  });

  it("AC-10 / AC-11 after submitting shows the thanks message and moves the journey to Screening", async () => {
    const fetchMock = mockJourney();
    const { container } = render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    expect(container.querySelector<HTMLElement>(".journey-bar-fill")?.style.width).toBe("0%");
    choose(makeFile("applicant-cv.pdf", "application/pdf", 2048));
    await userEvent.type(screen.getByLabelText(/Roles you're interested in/), "Frontend engineer");
    await userEvent.type(screen.getByLabelText(/Preferred location/), "Chennai");
    await userEvent.click(submitButton());

    expect(await screen.findByText("Thanks! Your profile has been submitted.")).toBeInTheDocument();
    expect(screen.getByText("Step 2 of 5: Screening")).toBeInTheDocument();
    expect(trackerItem("Profile submitted")).toHaveTextContent("Completed");
    expect(trackerItem("Screening")).toHaveTextContent("In progress");
    expect(screen.getByRole("listitem", { current: "step" })).toHaveTextContent("Screening");
    expect(container.querySelector<HTMLElement>(".journey-bar-fill")?.style.width).toBe("25%");
    expect(JSON.parse(String(profilePosts(fetchMock)[0][1]?.body))).toEqual({
      fileName: "applicant-cv.pdf",
      contentType: "application/pdf",
      sizeBytes: 2048,
      rolesOfInterest: "Frontend engineer",
      preferredLocation: "Chennai"
    });
  });

  it("AC-12 selecting the completed 'Profile submitted' step shows a read-only summary", async () => {
    mockJourney();
    render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    choose(makeFile("applicant-cv.pdf", "application/pdf", 2048));
    await userEvent.type(screen.getByLabelText(/Roles you're interested in/), "Frontend engineer");
    await userEvent.click(submitButton());
    await screen.findByText("Step 2 of 5: Screening");

    await userEvent.click(trackerButton("Profile submitted"));
    expect(trackerButton("Profile submitted")).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByText("applicant-cv.pdf")).toBeInTheDocument();
    expect(screen.getByText(new Date("2026-12-16T10:00:00.000Z").toLocaleDateString())).toBeInTheDocument();
    expect(screen.getByText("Frontend engineer")).toBeInTheDocument();
    expect(screen.getAllByText("Not provided")).toHaveLength(1);
    expect(screen.queryByLabelText(/Your profile \(CV or resume\)/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^submit/i })).not.toBeInTheDocument();
  });

  it("AC-12 / AC-16 shows the summary for a profile already submitted when the journey loads", async () => {
    mockJourney(
      journeyAt(1, savedProfile({ fileName: "cv.docx", contentType: "application/msword", sizeBytes: 10 }))
    );
    render(<App />);
    await screen.findByText("Step 2 of 5: Screening");
    expect(trackerButton("Screening")).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(trackerButton("Profile submitted"));
    expect(await screen.findByText("cv.docx")).toBeInTheDocument();
    expect(screen.getAllByText("Not provided")).toHaveLength(2);
  });

  it("shows the API's error next to the form when the profile submission fails", async () => {
    const fetchMock = mockJourney();
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
      init?.method === "POST"
        ? json({ error: "Profile has already been submitted" }, 409)
        : url === "/api/journey"
          ? json(journeyAt(0))
          : json(tasks)
    );
    render(<App />);
    await screen.findByLabelText(/Your profile \(CV or resume\)/);
    choose(makeFile("cv.pdf", "application/pdf"));
    await userEvent.click(submitButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Profile has already been submitted");
    expect(screen.queryByText("Thanks! Your profile has been submitted.")).not.toBeInTheDocument();
    expect(screen.getByText("Step 1 of 5: Profile submitted")).toBeInTheDocument();
  });
});
