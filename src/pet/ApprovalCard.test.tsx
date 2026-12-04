import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { APPROVAL_ARM_MS, ApprovalCard } from "./PetApp";

afterEach(() => { cleanup(); vi.useRealTimers(); });
const ask = { id: 1, kind: "approval" as const, title: "Claude Code · pluto wants to use Bash", detail: "git push origin main", options: ["Allow once", "Deny", "Ask in the terminal"] };

describe("Approval card on the pet (P5b item 9)", () => {
  it("shows the exact command and takes no press until it is armed", () => {
    vi.useFakeTimers();
    const onAnswer = vi.fn();
    render(<ApprovalCard ask={ask} onAnswer={onAnswer} />);
    expect(screen.getByText("git push origin main").tagName).toBe("PRE");
    const allow = screen.getByRole("button", { name: "Allow once" });
    fireEvent.click(allow);
    expect(onAnswer).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(APPROVAL_ARM_MS); });
    fireEvent.pointerDown(allow);
    fireEvent.click(allow, { detail: 1 });
    expect(onAnswer).toHaveBeenCalledWith("Allow once");
  });

  it("ignores a click whose press started somewhere else (a drag ending on Allow)", () => {
    vi.useFakeTimers();
    const onAnswer = vi.fn();
    render(<ApprovalCard ask={ask} onAnswer={onAnswer} />);
    act(() => { vi.advanceTimersByTime(APPROVAL_ARM_MS); });
    fireEvent.pointerDown(screen.getByRole("button", { name: "Deny" }));
    fireEvent.click(screen.getByRole("button", { name: "Allow once" }), { detail: 1 });
    expect(onAnswer).not.toHaveBeenCalled();
  });
});
