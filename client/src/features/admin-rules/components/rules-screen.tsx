"use client";

import { Landmark, Plus } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ListState } from "@/features/admin-shell";
import { addDays, formatMoment, formatPeriod, todayInIndia } from "@/lib/dates";
import type { TaxRule } from "@/services/fairquote";
import { useRules } from "../hooks/use-rules";
import { componentLabel, describeCharge, describeConditions } from "@/lib/describe-tax-rule";
import { AddRuleForm } from "./add-rule-form";
import { AddStateForm } from "./add-state-form";
import { InsuranceSection } from "./insurance-section";
import { RuleReviewForm } from "./rule-review-form";
import { RuleChangeForm } from "./rule-change-form";

/** A rule that stops within this many days gets a warning, in time to extend it. */
const ENDING_DAYS = 45;

/** Every tax rule in force now or later, in words, and the insurance ranges. */
export function RulesScreen() {
  const state = useRules();
  const { rules, changingId, change, adding, setAdding, states } = state;
  // An RTO's code starts with its state's: TG-07.
  const stateOf = ({ jurisdiction: { level, code } }: TaxRule) =>
    level === "country"
      ? undefined
      : (states.find((one) => one.code === code.slice(0, 2))?.name ?? code);
  return (
    <>
      <SectionCard
        icon={Landmark}
        title="Government charges"
        description="The most specific rule that fits a car and buyer is the one used."
        bodyClassName="p-0 sm:p-0"
        aside={
          !adding && (
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              <Plus /> Add rule
            </Button>
          )
        }
      >
        {adding && <AddRuleForm states={states} onDone={() => setAdding(false)} />}
        <ListState
          loading={state.loading}
          failed={state.failed}
          empty={rules.length === 0}
          emptyText="No rules yet."
        />
        <ul className="divide-y">
          {rules.map((rule) => (
            <li key={rule.id} className="space-y-3 px-5 py-3 sm:px-6">
              <RuleRow
                rule={rule}
                stateName={stateOf(rule)}
                undoing={state.undoing}
                onChange={() => change(rule.id)}
                onUndo={() => state.undoRule(rule.id)}
                onReview={() => state.startReview(rule.id)}
              />
              {state.reviewingId === rule.id && (
                <RuleReviewForm
                  rule={rule}
                  saving={state.reviewing}
                  onReview={(issuingAuthority) => state.review({ id: rule.id, issuingAuthority })}
                  onCancel={() => state.startReview(null)}
                />
              )}
              {changingId === rule.id && <RuleChangeForm rule={rule} onDone={() => change(null)} />}
            </li>
          ))}
        </ul>
      </SectionCard>
      {state.insurance.length > 0 && (
        <InsuranceSection
          bands={state.insurance}
          undoing={state.undoing}
          onUndo={state.undoInsurance}
        />
      )}
      <AddStateForm
        waiting={
          state.loading
            ? []
            : states.filter(({ code }) => !state.insurance.some((band) => band.stateCode === code))
        }
      />
    </>
  );
}

function RuleRow({
  rule,
  stateName,
  undoing,
  onChange,
  onUndo,
  onReview,
}: {
  rule: TaxRule;
  /** Undefined for a rule of the whole country. */
  stateName: string | undefined;
  undoing: boolean;
  onChange: () => void;
  onUndo: () => void;
  onReview: () => void;
}) {
  const today = todayInIndia();
  const upcoming = rule.validFrom > today;
  const ending =
    !rule.replaced && rule.validUntil !== null && rule.validUntil <= addDays(today, ENDING_DAYS);
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-0.5 text-sm">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          {componentLabel(rule.component)}: {describeCharge(rule.charge)}
          {upcoming && <Badge variant="info">Coming</Badge>}
          {ending && <Badge variant="warning">Ends soon</Badge>}
          {rule.reviewedAt === null && <Badge variant="warning">Not checked</Badge>}
        </p>
        <p>
          {stateName && `${stateName} · `}
          {describeConditions(rule)}
        </p>
        <p className="text-xs text-muted-foreground">
          {formatPeriod(rule.validFrom, rule.validUntil)} · {rule.sourceReference}
          {rule.issuingAuthority && `, ${rule.issuingAuthority}`}
        </p>
        {rule.reviewedAt && (
          <p className="text-xs text-muted-foreground">
            Checked against the source {formatMoment(rule.reviewedAt)} by {rule.reviewedBy}
          </p>
        )}
      </div>
      {!rule.replaced && (
        <div className="flex gap-2">
          {rule.reviewedAt === null && (
            <Button size="sm" variant="outline" onClick={onReview}>
              Check
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={onChange}>
            Change
          </Button>
          {(rule.replacesId !== null || rule.added) && (
            <Button size="sm" variant="ghost" disabled={undoing} onClick={onUndo}>
              Undo
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
