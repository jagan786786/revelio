"use client";

import { Pencil, Plus, Store } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CatalogueState } from "../hooks/use-catalogue";
import { ContactCheck } from "./contact-check";

/** Every showroom, with edit and list/hide actions (view). */
export function ShowroomList({ state }: { state: CatalogueState }) {
  const { showrooms, total, search, setSearch, loading, failed } = state;
  const { startNew, startEdit, toggleActive } = state;

  return (
    <SectionCard
      icon={Store}
      title="Showrooms"
      description={`${String(total)} in the catalogue. Hidden showrooms keep their history but don’t appear to buyers.`}
      aside={
        <Button size="sm" onClick={startNew}>
          <Plus /> Add showroom
        </Button>
      }
      bodyClassName="p-0 sm:p-0"
    >
      <div className="border-b px-5 py-3 sm:px-6">
        <Input
          type="search"
          aria-label="Search showrooms"
          placeholder="Name, area or pincode"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="sm:w-64"
        />
      </div>
      {loading && <p className="p-6 text-sm text-muted-foreground">Loading…</p>}
      {failed && (
        <p className="p-6 text-sm text-destructive">
          Showrooms didn’t load. Check you’re on the admin network, then reload.
        </p>
      )}
      {!loading && !failed && showrooms.length === 0 && (
        <EmptyState
          icon={Store}
          title={total === 0 ? "No showrooms yet" : "No showroom matches"}
          description={total === 0 ? "Add the first one." : "Try fewer words."}
        />
      )}
      {showrooms.length > 0 && (
        <ul className="divide-y">
          {showrooms.map((showroom) => (
            <li
              key={showroom.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {showroom.name}{" "}
                  <span className="font-normal text-muted-foreground">
                    · {showroom.brand} · {showroom.area} {showroom.pincode}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {showroom.id} · {showroom.phone}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={showroom.isActive ? "success" : "muted"}>
                  {showroom.isActive ? "Listed" : "Hidden"}
                </Badge>
                <Button variant="ghost" size="sm" onClick={() => startEdit(showroom)}>
                  <Pencil /> Edit
                </Button>
                <Button variant="outline" size="sm" onClick={() => toggleActive(showroom)}>
                  {showroom.isActive ? "Hide" : "List"}
                </Button>
              </div>
              <ContactCheck showroom={showroom} channel="email" />
              <ContactCheck showroom={showroom} channel="whatsapp" />
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
