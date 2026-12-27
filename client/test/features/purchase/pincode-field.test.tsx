import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nearest = vi.hoisted(() => vi.fn());
vi.mock("@/features/account", () => ({ useAccount: () => ({ account: null }) }));
vi.mock("@/services/fairquote", () => ({
  PINCODE_PATTERN: /^\d{6}$/,
  findNearestPlace: nearest,
}));

import { PincodeField } from "@/features/purchase/components/pincode-field";

const locate = vi.fn();
const onChange = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: locate },
  });
  render(<PincodeField pincode="500084" onChange={onChange} />);
});
const press = () => fireEvent.click(screen.getByRole("button", { name: "Use my location" }));

describe("the pincode", () => {
  it("is applied once all six digits are typed", () => {
    const box = screen.getByLabelText("Pincode");
    fireEvent.change(box, { target: { value: "50003" } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: "500032" } });
    expect(onChange).toHaveBeenCalledWith("500032");
  });

  it("is found from the location, sent only to about a kilometre", async () => {
    locate.mockImplementation((found: PositionCallback) =>
      found({ coords: { latitude: 17.461234, longitude: 78.356789 } } as GeolocationPosition),
    );
    nearest.mockResolvedValue({ pincode: "500032", locality: "Gachibowli" });
    expect(locate).not.toHaveBeenCalled(); // not unless asked
    press();
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("500032"));
    expect(nearest).toHaveBeenCalledWith({ latitude: 17.46, longitude: 78.36 });
    expect(screen.getByLabelText("Pincode")).toHaveValue("500032");
  });

  it("can always be typed: when location is refused, and when nothing is near", async () => {
    locate.mockImplementation((_found: unknown, refused: () => void) => refused());
    press();
    expect(await screen.findByText(/Enter your pincode/)).toBeInTheDocument();
    locate.mockImplementation((found: PositionCallback) =>
      found({ coords: { latitude: 28.6, longitude: 77.2 } } as GeolocationPosition),
    );
    nearest.mockResolvedValue(null);
    press();
    expect(await screen.findByText(/don’t know a pincode near you/)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});
