import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProjectPicker } from "./ProjectPicker";

vi.mock("./useProjectNames", () => ({ useProjectNames: () => ["Pluto", "Shop", "Thesis"] }));

afterEach(cleanup);

describe("project picker", () => {
  it("lists every project even when one is already chosen, and can take it off again", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ProjectPicker value="Pluto" onChange={onChange} />);
    const box = screen.getByRole("combobox", { name: "Project" });
    expect([...box.querySelectorAll("option")].map((o) => o.textContent)).toEqual(["No project", "Pluto", "Shop", "Thesis", "New project…"]);
    await user.selectOptions(box, "Shop");
    await user.selectOptions(box, "No project");
    expect(onChange.mock.calls).toEqual([["Shop"], [""]]);
  });

  it("makes a new project on Enter and nothing on Escape", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ProjectPicker value="" onChange={onChange} />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Project" }), "New project…");
    await user.type(screen.getByRole("textbox", { name: "New project name" }), "Garden{Escape}");
    expect(onChange).not.toHaveBeenCalled();
    await user.selectOptions(screen.getByRole("combobox", { name: "Project" }), "New project…");
    await user.type(screen.getByRole("textbox", { name: "New project name" }), " Garden {Enter}");
    expect(onChange.mock.calls).toEqual([["Garden"]]);
  });
});
