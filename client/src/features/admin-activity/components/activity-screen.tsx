"use client";

import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";

import { FilterSelect } from "@/components/shared/filter-select";
import { LoadMore } from "@/components/shared/load-more";
import { SectionCard } from "@/components/shared/section-card";
import { ListState, usePagedList } from "@/features/admin-shell";
import { formatMoment } from "@/lib/dates";
import {
  ACTIVITY_ENTITIES,
  activityQuery,
  teamQuery,
  type ActivityEntity,
} from "@/services/fairquote";
import { describeAction, describeDetails, entityLabel } from "../lib/describe-activity";

/** The log, with people's names where the team list knows them. */
export function ActivityScreen() {
  const [entity, setEntity] = useQueryState("about", parseAsStringLiteral(ACTIVITY_ENTITIES));
  const list = usePagedList(activityQuery(entity));
  const team = useQuery(teamQuery());
  const nameOf = (userId: string) => {
    if (userId === "erased") return "Someone who left";
    if (!team.data) return "Team member"; // the list didn't load: don't guess who left
    return team.data.find((member) => member.userId === userId)?.name ?? "Former team member";
  };
  return (
    <SectionCard icon={History} title="Changes" bodyClassName="p-0 sm:p-0">
      <div className="border-b px-5 py-3 sm:px-6">
        <FilterSelect
          label="About"
          allLabel="Everything"
          value={entity}
          onChange={(next) => void setEntity(next as ActivityEntity | null)}
          options={ACTIVITY_ENTITIES.map((value) => ({ value, label: entityLabel[value] }))}
        />
      </div>
      <ListState {...list} empty={list.items.length === 0} emptyText="Nothing yet." />
      <ul className="divide-y">
        {list.items.map((entry) => (
          <li key={entry.id} className="px-5 py-3 text-sm sm:px-6">
            <p>
              <span className="font-semibold">{describeAction(entry.action)}</span>{" "}
              <span className="text-muted-foreground">
                · {team.isPending ? "…" : nameOf(entry.by)} · {formatMoment(entry.at)}
              </span>
            </p>
            <p className="text-xs text-muted-foreground">{describeDetails(entry)}</p>
          </li>
        ))}
      </ul>
      <LoadMore label="Load older changes" {...list.more} />
    </SectionCard>
  );
}
