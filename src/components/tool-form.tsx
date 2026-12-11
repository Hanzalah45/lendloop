"use client";

import { useState, type FormEvent } from "react";
import {
  TOOL_CATEGORIES,
  TOOL_CONDITIONS,
  type ToolCategory,
  type ToolCondition,
} from "../../convex/lib/validators";
import { ErrorText } from "@/components/ui";
import { CATEGORY_LABELS, CONDITION_LABELS, errorMessage } from "@/lib/format";

export type ToolInput = {
  name: string;
  category: ToolCategory;
  condition: ToolCondition;
  description: string;
};

const EMPTY: ToolInput = { name: "", category: "power_tools", condition: "good", description: "" };

export function ToolForm({
  initial = EMPTY,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: ToolInput;
  submitLabel: string;
  onSubmit: (input: ToolInput) => Promise<unknown>;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState<ToolInput>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const set = <K extends keyof ToolInput>(key: K, value: ToolInput[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await onSubmit(values);
      if (initial === EMPTY) setValues(EMPTY);
      onCancel?.();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm sm:col-span-2">
        Name
        <input
          className="input mt-1"
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          maxLength={80}
          placeholder="Cordless drill"
          required
        />
      </label>
      <label className="text-sm">
        Category
        <select
          className="input mt-1"
          value={values.category}
          onChange={(e) => set("category", e.target.value as ToolCategory)}
        >
          {TOOL_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        Condition
        <select
          className="input mt-1"
          value={values.condition}
          onChange={(e) => set("condition", e.target.value as ToolCondition)}
        >
          {TOOL_CONDITIONS.map((c) => (
            <option key={c} value={c}>
              {CONDITION_LABELS[c]}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm sm:col-span-2">
        Short description
        <textarea
          className="input mt-1"
          rows={2}
          maxLength={500}
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="Two batteries included. Please bring it back charged."
        />
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn-primary" disabled={pending}>
          {pending ? "Saving..." : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      <ErrorText message={error} />
    </form>
  );
}
