"use client";

import { Search } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Searches on Enter, so the inbox isn't asked for every letter of a name. */
export function SearchBox({
  value,
  onSearch,
}: {
  value: string;
  onSearch: (text: string) => void;
}) {
  const [text, setText] = useState(value);
  return (
    <form
      role="search"
      className="flex w-full gap-2 sm:w-auto"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim().length !== 1) onSearch(text);
      }}
    >
      <Input
        type="search"
        aria-label="Search enquiries"
        placeholder="Name, number or reference"
        value={text}
        maxLength={80}
        onChange={(event) => {
          setText(event.target.value);
          if (event.target.value === "") onSearch(""); // the box's own clear button
        }}
        className="sm:w-64"
      />
      <Button type="submit" size="icon" variant="outline" aria-label="Search">
        <Search aria-hidden />
      </Button>
    </form>
  );
}
