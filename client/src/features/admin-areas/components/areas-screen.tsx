"use client";

import { Landmark, MapPin, MapPinPlus, Pencil } from "lucide-react";

import { FilterSelect } from "@/components/shared/filter-select";
import { SelectField, TextField } from "@/components/shared/form-fields";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { ImportFile, ListState } from "@/features/admin-shell";
import { adminKeys, adminTools } from "@/services/fairquote";
import { PINCODE_COLUMNS, pincodesFromCsv } from "../lib/import";
import { useAreas, type AreasState } from "../hooks/use-areas";

/** Add or fix a pincode, see them all, and add an RTO when one is missing. */
export function AreasScreen() {
  const state = useAreas();
  return (
    <>
      <PincodeForm state={state} />
      <ImportFile
        noun="pincodes"
        columns={PINCODE_COLUMNS}
        max={200}
        hint="Add their RTOs first."
        parse={pincodesFromCsv}
        send={(rows, step) => adminTools().importRows("pincodes", rows, step)}
        changes={[adminKeys.areas]}
      />
      <PincodeList state={state} />
      <RtoForm state={state} />
    </>
  );
}

const rtoOptions = (state: AreasState) =>
  state.rtos.map((rto) => ({ value: rto.code, label: `${rto.code} · ${rto.name}` }));

function PincodeForm({ state }: { state: AreasState }) {
  const { pincodeForm: form, editing, savingPincode, onSavePincode, stopEditing } = state;
  const { control } = form;
  return (
    <SectionCard
      icon={MapPinPlus}
      title={editing ? `Edit ${editing}` : "Open a new pincode"}
      description="The RTO decides the road tax. The position is the middle of the area, to find showrooms nearby: right-click the place in Google Maps to copy it."
    >
      <Form {...form}>
        <form
          onSubmit={(event) => void onSavePincode(event)}
          className="grid gap-5 sm:grid-cols-2"
          noValidate
        >
          {!editing && (
            <TextField
              control={control}
              name="pincode"
              label="Pincode"
              inputMode="numeric"
              placeholder="500003"
            />
          )}
          <TextField
            control={control}
            name="locality"
            label="Locality"
            placeholder="Secunderabad"
          />
          <SelectField
            control={control}
            name="rtoCode"
            label="RTO"
            placeholder="Choose the RTO"
            options={rtoOptions(state)}
          />
          <TextField
            control={control}
            name="latitude"
            label="Latitude"
            inputMode="decimal"
            placeholder="17.4399"
          />
          <TextField
            control={control}
            name="longitude"
            label="Longitude"
            inputMode="decimal"
            placeholder="78.4983"
          />
          <div className="flex gap-3 sm:col-span-2">
            <Button type="submit" disabled={savingPincode}>
              {savingPincode ? "Saving…" : editing ? "Save changes" : "Open pincode"}
            </Button>
            {editing && (
              <Button type="button" variant="ghost" onClick={stopEditing}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      </Form>
    </SectionCard>
  );
}

function PincodeList({ state }: { state: AreasState }) {
  const { pincodes, rto, setRto, edit } = state;
  return (
    <SectionCard
      icon={MapPin}
      title="Pincodes we cover"
      description={`${String(pincodes.length)} shown`}
      bodyClassName="p-0 sm:p-0"
    >
      <div className="border-b px-5 py-3 sm:px-6">
        <FilterSelect
          label="RTO"
          allLabel="All RTOs"
          value={rto}
          onChange={setRto}
          options={rtoOptions(state)}
        />
      </div>
      <ListState
        loading={state.loading}
        failed={state.failed}
        empty={pincodes.length === 0}
        emptyText="No pincodes here yet."
      />
      <ul className="divide-y">
        {pincodes.map((pincode) => (
          <li
            key={pincode.pincode}
            className="flex items-center justify-between gap-3 px-5 py-2.5 sm:px-6"
          >
            <p className="text-sm">
              <span className="font-semibold tabular-nums">{pincode.pincode}</span>{" "}
              {pincode.locality} <span className="text-muted-foreground">· {pincode.rtoCode}</span>
            </p>
            <div className="flex items-center gap-2">
              {pincode.latitude === null && <Badge variant="warning">No position</Badge>}
              <Button variant="ghost" size="sm" onClick={() => edit(pincode)}>
                <Pencil /> Edit
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function RtoForm({ state }: { state: AreasState }) {
  const { rtoForm: form, editingRto, savingRto, onSaveRto, stopEditingRto, states, rtos } = state;
  const { control } = form;
  return (
    <SectionCard
      icon={Landmark}
      title={editingRto ? `Edit ${editingRto}` : "RTOs"}
      description={`For ${states.map((s) => `${s.name} (${s.code})`).join(", ") || "the states we have tax rules for"}. Open another state on Tax and insurance first.`}
    >
      <Form {...form}>
        <form
          onSubmit={(event) => void onSaveRto(event)}
          className="grid gap-5 sm:grid-cols-2"
          noValidate
        >
          {!editingRto && (
            <TextField control={control} name="code" label="Code" placeholder="TG-10" />
          )}
          <TextField control={control} name="name" label="Name" placeholder="Secunderabad" />
          <TextField control={control} name="district" label="District" placeholder="Ranga Reddy" />
          <TextField
            control={control}
            name="city"
            label="City (optional)"
            placeholder="Hyderabad"
            description="Price trends add up all RTOs of a city. Empty: the district."
          />
          <div className="flex gap-3 sm:col-span-2">
            <Button type="submit" variant="outline" disabled={savingRto}>
              {savingRto ? "Saving…" : editingRto ? "Save changes" : "Add RTO"}
            </Button>
            {editingRto && (
              <Button type="button" variant="ghost" onClick={stopEditingRto}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      </Form>
      {rtos.length > 0 && (
        <ul className="mt-5 divide-y border-t">
          {rtos.map((rto) => (
            <li key={rto.code} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <p>
                <span className="font-semibold tabular-nums">{rto.code}</span> {rto.name}{" "}
                <span className="text-muted-foreground">· {rto.city ?? rto.district}</span>
              </p>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Edit ${rto.code}`}
                onClick={() => state.editRto(rto)}
              >
                <Pencil /> Edit
              </Button>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
