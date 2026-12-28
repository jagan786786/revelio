import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CarPhoto } from "@/components/shared/car-photo";
import type { CarPhoto as Photo } from "@/services/fairquote";

const photo: Photo = {
  ...{ view: "exterior", part: "front", frames: null },
  ...{ id: "p1", width: 1200, height: 800, author: "A. Person", licence: "cc-by-sa-4.0" },
  sourceUrl: "https://commons.wikimedia.org/wiki/File:Creta.jpg",
};
const show = (given: Photo | null, links = false) =>
  render(<CarPhoto photo={given} name="Hyundai Creta" model="Creta" links={links} />);

describe("a car's photo", () => {
  it("names its author and licence, always", () => {
    show(photo);
    expect(screen.getByRole("img", { name: "Hyundai Creta" })).toHaveAttribute(
      "src",
      expect.stringMatching(/\/v1\/car-photos\/p1$/),
    );
    expect(screen.getByText("Photo: A. Person, CC BY-SA 4.0")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("leads to the photo's page and its licence where it may hold links", () => {
    show(photo, true);
    expect(screen.getByRole("link", { name: "A. Person" })).toHaveAttribute(
      "href",
      photo.sourceUrl,
    );
    expect(screen.getByRole("link", { name: "CC BY-SA 4.0" })).toBeInTheDocument();
  });

  it("is the model's name while there is none, or when it doesn't load", () => {
    const { unmount } = show(null);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("Creta")).toBeInTheDocument();
    unmount();
    show(photo);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByText(/A. Person/)).not.toBeInTheDocument();
    expect(screen.getByText("Creta")).toBeInTheDocument();
  });
});
