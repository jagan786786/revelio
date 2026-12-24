import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const tools = vi.hoisted(() => ({ addTeamMember: vi.fn(), changeRole: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ userId: "me" }) }));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  adminTools: () => tools,
  teamQuery: () => ({
    queryKey: ["team"],
    queryFn: () => [
      { userId: "me", name: "Asha", email: "asha@example.com", role: "admin" },
      { userId: "u2", name: "Kiran", email: "kiran@example.com", role: "support" },
    ],
  }),
}));

import { TeamScreen } from "@/features/admin-team/components/team-screen";

describe("TeamScreen", () => {
  beforeEach(() => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TeamScreen />
      </QueryClientProvider>,
    );
  });
  const rowOf = async (name: string) => within((await screen.findByText(name)).closest("li")!);

  it("never lets people change their own role", async () => {
    const mine = await rowOf("Asha");
    expect(mine.getByRole("combobox")).toBeDisabled();
    expect(mine.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("asks before taking access away", async () => {
    tools.changeRole.mockResolvedValue({ name: "Kiran", role: "user" });
    const row = await rowOf("Kiran");
    fireEvent.click(row.getByRole("button", { name: "Remove" }));
    expect(tools.changeRole).not.toHaveBeenCalled();
    fireEvent.click(row.getByRole("button", { name: "Take away" }));
    await waitFor(() => expect(tools.changeRole).toHaveBeenCalledWith("u2", "user"));
  });

  it("adds someone by email with the chosen role", async () => {
    tools.addTeamMember.mockResolvedValue({ name: "Ravi", role: "editor" });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: " ravi@example.com" } });
    fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
    await waitFor(() =>
      expect(tools.addTeamMember).toHaveBeenCalledWith("ravi@example.com", "editor"),
    );
  });
});
