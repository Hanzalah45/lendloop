"use client";

import { useMutation, useQuery } from "convex/react";
import { ArrowLeft, Check } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { Availability, Empty, Initial } from "@/components/bits";
import { ToolImage } from "@/components/tool-image";
import { Button } from "@/components/ui/button";
import { Field, FormError, controlClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  dayCount,
  errorDetails,
  formatDate,
  formatRange,
  localToday,
  plural,
  validateDates,
} from "@/lib/format";

export default function ToolPage() {
  const { toolId } = useParams<{ toolId: string }>();
  const tool = useQuery(api.tools.get, { toolId });
  const router = useRouter();
  // Lives here, not in the form: once the request exists the form is replaced by a
  // "you asked for" note, and the confirmation must stay open through that switch.
  const [sent, setSent] = useState<{
    startDate: string;
    endDate: string;
    toolName: string;
    ownerName: string;
  } | null>(null);

  if (tool === undefined) {
    return (
      <div className="grid animate-pulse gap-10 md:grid-cols-2" aria-busy="true">
        <div className="aspect-[4/3] rounded-2xl bg-soft" />
        <div className="space-y-3 pt-2">
          <div className="h-8 w-2/3 rounded bg-soft" />
          <div className="h-4 w-1/3 rounded bg-soft" />
        </div>
      </div>
    );
  }
  if (tool === null) {
    return (
      <Empty
        title="This tool is not on the shelf anymore"
        text="The owner may have removed it."
        action={
          <Link href="/tools">
            <Button variant="secondary">Back to all tools</Button>
          </Link>
        }
      />
    );
  }

  return (
    <>
      <Link
        href="/tools"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        All tools
      </Link>

      <div className="grid gap-10 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-14">
        <ToolImage
          url={tool.imageUrl}
          category={tool.category}
          name={tool.name}
          className="aspect-[4/3] w-full rounded-2xl"
          iconSize="h-1/4 w-1/4"
        />

        <div>
          <p className="text-sm text-muted">{CATEGORY_LABELS[tool.category]}</p>
          <h1 className="mt-1 text-[34px] leading-tight font-semibold">{tool.name}</h1>
          <div className="mt-3 text-sm">
            <Availability
              available={tool.availability.state === "available"}
              until={
                tool.availability.state === "on_loan"
                  ? formatDate(tool.availability.until)
                  : undefined
              }
            />
          </div>

          <div className="mt-6 flex items-center gap-3 border-y border-line py-4">
            <Initial name={tool.ownerName} size="lg" />
            <div>
              <p className="font-medium">{tool.isMine ? "You" : tool.ownerName}</p>
              <p className="text-sm text-muted">
                {tool.ownerTrusted ? "Trusted lender" : "Neighbor"} / Condition:{" "}
                {CONDITION_LABELS[tool.condition]}
              </p>
            </div>
          </div>

          {tool.description && (
            <p className="mt-5 leading-relaxed whitespace-pre-line">{tool.description}</p>
          )}

          {tool.booked.length > 0 && (
            <div className="mt-6">
              <h2 className="text-sm font-semibold">Already booked</h2>
              <ul className="mt-2 space-y-1 text-sm text-muted">
                {tool.booked.map((b) => (
                  <li key={b.startDate}>{formatRange(b.startDate, b.endDate)}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-8">
            {tool.isMine ? (
              <div className="rounded-xl bg-soft p-5">
                <p className="font-medium">This is your listing</p>
                <p className="mt-1 text-sm text-muted">
                  Requests for it show up under Incoming requests.
                </p>
                <Link href="/listings" className="mt-3 inline-block text-sm font-medium underline">
                  Manage my listings
                </Link>
              </div>
            ) : tool.myPendingRequest ? (
              <div className="rounded-xl bg-soft p-5">
                <p className="font-medium">
                  You asked for{" "}
                  {formatRange(tool.myPendingRequest.startDate, tool.myPendingRequest.endDate)}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {tool.ownerName} has not answered yet. You can follow it under My requests.
                </p>
                <Link href="/requests" className="mt-3 inline-block text-sm font-medium underline">
                  View my requests
                </Link>
              </div>
            ) : (
              <RequestForm
                toolId={tool._id}
                ownerName={tool.ownerName}
                onSent={(range) =>
                  setSent({ ...range, toolName: tool.name, ownerName: tool.ownerName })
                }
              />
            )}
          </div>
        </div>
      </div>

      <Modal open={sent !== null} onClose={() => setSent(null)}>
        {sent && (
          <div className="pt-2 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-tint text-brand">
              <Check className="h-6 w-6" strokeWidth={2.2} aria-hidden />
            </span>
            <h2 className="mt-4 text-xl font-semibold">Request sent</h2>
            <p className="mt-1 text-muted">
              {sent.ownerName} will get a message about the {sent.toolName} for{" "}
              {formatRange(sent.startDate, sent.endDate)}. You will hear back as soon as they
              answer.
            </p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <Button variant="secondary" className="w-full" onClick={() => router.push("/tools")}>
                Keep browsing
              </Button>
              <Button className="w-full" data-autofocus onClick={() => router.push("/requests")}>
                View my requests
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

type Errors = { startDate?: string; endDate?: string; form?: string };

function RequestForm({
  toolId,
  ownerName,
  onSent,
}: {
  toolId: Id<"tools">;
  ownerName: string;
  onSent: (range: { startDate: string; endDate: string }) => void;
}) {
  const requestLoan = useMutation(api.loans.request);
  const today = localToday();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState(false);
  const [pending, setPending] = useState(false);

  // After the first submit, re-check while the user edits so errors clear as soon as they are fixed.
  // Server errors stay until the field they belong to changes.
  const live = touched ? validateDates(startDate, endDate, today) : {};
  const shown = {
    startDate: live.startDate ?? errors.startDate,
    endDate: live.endDate ?? errors.endDate,
  };
  const valid =
    startDate && endDate && Object.keys(validateDates(startDate, endDate, today)).length === 0;

  function change(field: "startDate" | "endDate", value: string) {
    (field === "startDate" ? setStartDate : setEndDate)(value);
    setErrors((e) => ({ ...e, [field]: undefined, form: undefined }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    const local = validateDates(startDate, endDate, today);
    setErrors(local);
    if (Object.keys(local).length) return;
    setPending(true);
    try {
      await requestLoan({ toolId, startDate, endDate });
      onSent({ startDate, endDate });
    } catch (err) {
      const { message, field } = errorDetails(err);
      setErrors(
        field === "startDate" || field === "endDate" ? { [field]: message } : { form: message },
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="rounded-2xl border border-line p-5">
      <h2 className="font-semibold">Ask to borrow</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="From" error={shown.startDate}>
          {(p) => (
            <input
              {...p}
              type="date"
              min={today}
              value={startDate}
              onChange={(e) => change("startDate", e.target.value)}
              className={controlClass(Boolean(shown.startDate))}
            />
          )}
        </Field>
        <Field label="Until" error={shown.endDate} hint="Up to 30 days">
          {(p) => (
            <input
              {...p}
              type="date"
              min={startDate || today}
              value={endDate}
              onChange={(e) => change("endDate", e.target.value)}
              className={controlClass(Boolean(shown.endDate))}
            />
          )}
        </Field>
      </div>
      {valid && (
        <p className="mt-4 text-sm text-muted">
          {plural(dayCount(startDate, endDate), "day")}, {formatRange(startDate, endDate)}
        </p>
      )}
      <div className="mt-4 space-y-3">
        <FormError message={errors.form ?? null} />
        <Button type="submit" loading={pending} size="lg" className="w-full">
          Request to borrow
        </Button>
        <p className="text-center text-xs text-muted">
          {ownerName} gets a message and can approve or decline.
        </p>
      </div>
    </form>
  );
}
