import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const tasks = [
  { id: "t1", title: "Sign offer and policies", description: "Review and sign.", owner: "new-hire", status: "todo" },
  { id: "t2", title: "Laptop and accounts", description: "Issue a laptop.", owner: "it", status: "done" }
];

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => handler(url, init)));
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

describe("App progress bar", () => {
  const mk = (statuses: string[]) =>
    statuses.map((status, i) => ({
      id: `t${i + 1}`, title: `Task ${i + 1}`, description: "d", owner: "it", status
    }));

  const patchHandler = (list: ReturnType<typeof mk>) => (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") {
      const id = url.split("/").pop();
      const { status } = JSON.parse(String(init.body));
      return json({ ...list.find((t) => t.id === id), status });
    }
    return json(list);
  };

  it("shows an accessible bar with the rounded percentage below the progress line", async () => {
    mockFetch(() => json(mk(["done", "todo", "todo"])));
    render(<App />);
    const bar = await screen.findByRole("progressbar", { name: "Onboarding progress" });
    expect(bar).toHaveAttribute("aria-valuenow", "33");
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(screen.getByText("33%")).toBeInTheDocument();
    const line = screen.getByText("1 of 3 tasks complete");
    expect(line.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("combobox").compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(screen.queryByText("You're all set! Onboarding complete.")).not.toBeInTheDocument();
  });

  it("shows 25% for one of four tasks", async () => {
    mockFetch(() => json(mk(["done", "todo", "todo", "todo"])));
    render(<App />);
    expect(await screen.findByText("25%")).toBeInTheDocument();
  });

  it("updates when a task is ticked and unticked", async () => {
    const list = mk(["todo", "todo"]);
    mockFetch(patchHandler(list));
    render(<App />);
    const bar = await screen.findByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "0");
    await userEvent.click(screen.getByRole("checkbox", { name: /Task 1/ }));
    expect(await screen.findByText("50%")).toBeInTheDocument();
    expect(bar).toHaveAttribute("aria-valuenow", "50");
    await userEvent.click(screen.getByRole("checkbox", { name: /Task 1/ }));
    expect(await screen.findByText("0%")).toBeInTheDocument();
  });

  it("shows 100% and the completion message when every task is done", async () => {
    mockFetch(patchHandler(mk(["done", "todo"])));
    render(<App />);
    await userEvent.click(await screen.findByRole("checkbox", { name: /Task 2/ }));
    expect(await screen.findByText("100%")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByText("You're all set! Onboarding complete.")).toBeInTheDocument();
  });

  it("shows no progress bar when there are no tasks", async () => {
    mockFetch(() => json([]));
    render(<App />);
    expect(await screen.findByText("0 of 0 tasks complete")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText(/Onboarding complete/)).not.toBeInTheDocument();
  });
});
