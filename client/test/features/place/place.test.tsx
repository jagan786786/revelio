/** Choosing where you are, and what a page shows before that and where we have no prices. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Place } from "@/services/fairquote";

const place = (more: Partial<Place>): Place => ({
  pincode: "751001",
  locality: "Bhubaneswar G.P.O.",
  district: "Khordha",
  stateCode: "OD",
  stateName: "Odisha",
  carsPriced: 0,
  ...more,
});
const kondapur = place({
  pincode: "500084",
  locality: "Kondapur",
  district: "Ranga Reddy",
  stateCode: "TG",
  stateName: "Telangana",
  carsPriced: 13,
});

const state = vi.hoisted(() => ({
  path: "/calculator",
  pincode: null as string | null,
  signedIn: true,
}));
const api = vi.hoisted(() => ({ search: vi.fn(), nearest: vi.fn(), save: vi.fn(), cars: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => state.path }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/features/account", () => ({
  useAccount: () => ({
    isLoaded: true,
    account: state.signedIn
      ? {
          preferences: {
            buying: {
              ...{ pincode: state.pincode, ownerType: "company", payment: "cash", budgetLakh: 9 },
            },
          },
        }
      : null,
    savePreferences: api.save,
  }),
}));
vi.mock("@/services/fairquote", () => ({
  PINCODE_PATTERN: /^\d{6}$/,
  findNearestPlace: api.nearest,
  variantsQuery: () => ({ queryKey: ["variants"], queryFn: api.cars, retry: false }),
  statesQuery: () => ({
    queryKey: ["states"],
    queryFn: () => [
      { code: "OD", name: "Odisha", carsPriced: 0 },
      { code: "TG", name: "Telangana", carsPriced: 13 },
    ],
  }),
  placeQuery: (pincode: string) => ({
    queryKey: ["place", pincode],
    queryFn: () => [place({}), kondapur].find((one) => one.pincode === pincode) ?? null,
    enabled: pincode !== "",
  }),
  placeSearchQuery: (typed: string, inState: string | null) => ({
    queryKey: ["search", typed, inState],
    queryFn: () => api.search(typed, inState),
    enabled: typed.length >= 2,
  }),
}));

import { PlaceGate, useKeepGuestPlace } from "@/features/place";
import { forgetGuestPlaceForTests } from "@/features/place/lib/guest-place";

const open = (path: string, pincode: string | null, searchParams = "") => {
  Object.assign(state, { path, pincode });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NuqsTestingAdapter searchParams={searchParams}>
        <PlaceGate>the page</PlaceGate>
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );
};
const located = (latitude: number, longitude: number) =>
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition: (found: PositionCallback) =>
        found({ coords: { latitude, longitude } } as GeolocationPosition),
    },
  });

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
  forgetGuestPlaceForTests();
  state.signedIn = true;
  api.cars.mockResolvedValue([]);
});

describe("before a place is chosen", () => {
  it("a page about buying asks for it, and nothing else does", () => {
    open("/calculator", null);
    expect(screen.getByText("Where are you buying your car?")).toBeInTheDocument();
    expect(screen.queryByText("the page")).not.toBeInTheDocument();
  });

  it.each(["/admin/prices", "/dealer", "/settings", "/terms", "/location", "/saved-quotes"])(
    "%s opens as usual",
    (path) => {
      open(path, null);
      expect(screen.getByText("the page")).toBeInTheDocument();
    },
  );

  it("is found with one press, and saved without touching the other preferences", async () => {
    located(20.2961, 85.8245);
    api.nearest.mockResolvedValue(place({}));
    open("/my-purchase", null);
    fireEvent.click(screen.getByRole("button", { name: "Use my current location" }));
    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith({
        buying: { pincode: "751001", ownerType: "company", payment: "cash", budgetLakh: 9 },
      }),
    );
    expect(api.nearest).toHaveBeenCalledWith({ latitude: 20.3, longitude: 85.82 });
  });

  it("can be searched for in one state", async () => {
    api.search.mockResolvedValue([place({})]);
    open("/my-purchase", null);
    fireEvent.click(await screen.findByRole("button", { name: "Odisha" }));
    fireEvent.change(screen.getByLabelText("City, area or pincode"), {
      target: { value: "bhubaneswar" },
    });
    fireEvent.click(await screen.findByRole("button", { name: /Bhubaneswar G.P.O./ }));
    expect(api.search).toHaveBeenLastCalledWith("bhubaneswar", "OD");
    await waitFor(() => expect(api.save).toHaveBeenCalled());
  });

  it("says so when nothing is near, or nothing is found", async () => {
    located(28.6, 104);
    api.nearest.mockResolvedValue(null);
    api.search.mockResolvedValue([]);
    open("/my-purchase", null);
    fireEvent.click(screen.getByRole("button", { name: "Use my current location" }));
    expect(await screen.findByText(/don’t know a pincode near you/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("City, area or pincode"), { target: { value: "zzz" } });
    expect(await screen.findByText(/Nothing found for “zzz”/)).toBeInTheDocument();
    expect(api.save).not.toHaveBeenCalled();
  });
});

describe("in a state without prices", () => {
  it("a page of prices says so, and where there are some", async () => {
    open("/calculator", "751001");
    expect(await screen.findByText("No prices in Odisha yet")).toBeInTheDocument();
    expect(await screen.findByText("Checked prices so far: Telangana (13 cars).")).toBeVisible();
    expect(screen.getByRole("link", { name: "Change location" })).toBeInTheDocument();
    expect(screen.queryByText("the page")).not.toBeInTheDocument();
  });

  it("the dashboard still opens, with a note", async () => {
    open("/my-purchase", "751001");
    expect(await screen.findByText(/no checked prices in Odisha yet/)).toBeInTheDocument();
    expect(screen.getByText("the page")).toBeInTheDocument();
  });

  it("a link about another place shows that place's prices", async () => {
    open("/compare", "751001", "?pincode=500084");
    await waitFor(() => expect(screen.getByText("the page")).toBeInTheDocument());
    expect(screen.queryByText(/No prices in/)).not.toBeInTheDocument();
  });
});

it("says so when the cars don't load, instead of waiting for ever, and tries again", async () => {
  api.cars.mockRejectedValueOnce(new Error("Check your connection."));
  open("/compare", "500084");
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  await waitFor(() => expect(screen.getByText("the page")).toBeInTheDocument());
});

describe("without signing in", () => {
  const Keep = () => {
    useKeepGuestPlace();
    return null;
  };
  const signIn = (pincode: string | null) => {
    Object.assign(state, { signedIn: true, pincode });
    forgetGuestPlaceForTests();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Keep />
      </QueryClientProvider>,
    );
  };
  const kept = () => window.localStorage.getItem("fairquote:guest-place");

  it("the place is kept in this browser, and moves into the account at the first sign-in", async () => {
    state.signedIn = false;
    located(17.46, 78.36);
    api.nearest.mockResolvedValue(kondapur);
    open("/cars", null);
    fireEvent.click(screen.getByRole("button", { name: "Use my current location" }));
    expect(await screen.findByText("the page")).toBeInTheDocument();
    expect(kept()).toBe("500084");
    expect(api.save).not.toHaveBeenCalled();

    api.save.mockResolvedValue(undefined);
    signIn(null);
    await waitFor(() => expect(kept()).toBeNull());
    expect(api.save).toHaveBeenCalledWith({
      buying: { pincode: "500084", ownerType: "company", payment: "cash", budgetLakh: 9 },
    });
  });

  it("the account's own place wins, and nothing stays for the next person", async () => {
    window.localStorage.setItem("fairquote:guest-place", "751001");
    signIn("500084");
    await waitFor(() => expect(kept()).toBeNull());
    expect(api.save).not.toHaveBeenCalled();
  });

  it("a shared link opens at its own place, without asking", async () => {
    state.signedIn = false;
    open("/compare-cars", null, "?cars=a,b&pincode=500084");
    expect(await screen.findByText("the page")).toBeInTheDocument();
    // And the next page is about that place too.
    await waitFor(() => expect(kept()).toBe("500084"));
  });
});
