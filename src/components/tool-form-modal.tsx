"use client";

import { useMutation } from "convex/react";
import { Check, ImagePlus } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  TOOL_CATEGORIES,
  TOOL_CONDITIONS,
  type ToolCategory,
  type ToolCondition,
} from "../../convex/lib/validators";
import { ToolImage } from "@/components/tool-image";
import { Button } from "@/components/ui/button";
import { Field, FormError, controlClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { CATEGORY_LABELS, CONDITION_LABELS, errorDetails } from "@/lib/format";

export type ToolInput = {
  name: string;
  category: ToolCategory;
  condition: ToolCondition;
  description: string;
};

export type ToolSave = ToolInput & { imageId?: Id<"_storage">; removeImage?: boolean };

const EMPTY: ToolInput = { name: "", category: "power_tools", condition: "good", description: "" };
const LIMITS = { name: 80, description: 500 };
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

type Errors = Partial<Record<"name" | "description" | "image" | "form", string>>;

function validate(v: ToolInput): Errors {
  const e: Errors = {};
  if (!v.name.trim()) e.name = "Give the tool a name.";
  else if (v.name.trim().length > LIMITS.name)
    e.name = `Keep the name under ${LIMITS.name} characters.`;
  if (v.description.trim().length > LIMITS.description) {
    e.description = `Keep the description under ${LIMITS.description} characters.`;
  }
  return e;
}

export function ToolFormModal({
  open,
  initial,
  onClose,
  onSubmit,
}: {
  open: boolean;
  initial?: ToolInput & { imageUrl: string | null };
  onClose: () => void;
  onSubmit: (input: ToolSave) => Promise<unknown>;
}) {
  const [listed, setListed] = useState(false);
  function close() {
    setListed(false);
    onClose();
  }
  return (
    <Modal
      open={open}
      onClose={close}
      // The success view carries its own heading, so the form title steps aside.
      title={listed ? undefined : initial ? "Edit listing" : "List a tool"}
    >
      {open && (
        <ToolForm
          initial={initial}
          onClose={close}
          onSubmit={onSubmit}
          onListedChange={setListed}
        />
      )}
    </Modal>
  );
}

function ToolForm({
  initial,
  onClose,
  onSubmit,
  onListedChange,
}: {
  initial?: ToolInput & { imageUrl: string | null };
  onClose: () => void;
  onSubmit: (input: ToolSave) => Promise<unknown>;
  onListedChange: (listed: boolean) => void;
}) {
  const generateUploadUrl = useMutation(api.tools.generateUploadUrl);
  const fileInput = useRef<HTMLInputElement>(null);
  // Only the editable fields go into the form state. `imageUrl` is for the preview and must not
  // be sent back, or the mutation's validator rejects the extra field.
  const [values, setValues] = useState<ToolInput>(() =>
    initial
      ? {
          name: initial.name,
          category: initial.category,
          condition: initial.condition,
          description: initial.description,
        }
      : EMPTY,
  );
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(initial?.imageUrl ?? null);
  const [removeImage, setRemoveImage] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [listed, setListedName] = useState<string | null>(null);
  function setListed(name: string | null) {
    setListedName(name);
    onListedChange(name !== null);
  }

  // Object URLs for local previews are released when replaced and when the form closes.
  const objectUrl = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );
  function showPreview(next: File | null) {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = next ? URL.createObjectURL(next) : null;
    setPreview(objectUrl.current);
  }

  function set<K extends keyof ToolInput>(key: K, value: ToolInput[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined, form: undefined }));
  }

  function pickFile(next: File | undefined) {
    if (!next) return;
    if (!IMAGE_TYPES.includes(next.type)) {
      setErrors((e) => ({ ...e, image: "Use a JPG, PNG or WebP photo." }));
      return;
    }
    if (next.size > MAX_IMAGE_BYTES) {
      setErrors((e) => ({ ...e, image: "Keep the photo under 5 MB." }));
      return;
    }
    setErrors((e) => ({ ...e, image: undefined }));
    setRemoveImage(false);
    setFile(next);
    showPreview(next);
  }

  async function upload(f: File): Promise<Id<"_storage">> {
    const url = await generateUploadUrl();
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": f.type }, body: f });
    if (!res.ok) throw new Error("upload failed");
    return ((await res.json()) as { storageId: Id<"_storage"> }).storageId;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const local = validate(values);
    setErrors(local);
    if (Object.keys(local).length) return;
    setPending(true);
    try {
      let imageId: Id<"_storage"> | undefined;
      if (file) {
        try {
          imageId = await upload(file);
        } catch {
          setErrors({ image: "The photo did not upload. Check your connection and try again." });
          return;
        }
      }
      await onSubmit({ ...values, imageId, removeImage: removeImage || undefined });
      if (initial) onClose();
      else setListed(values.name.trim());
    } catch (err) {
      const { message, field } = errorDetails(err);
      setErrors(
        field === "name" || field === "description" || field === "image"
          ? { [field]: message }
          : { form: message },
      );
    } finally {
      setPending(false);
    }
  }

  if (listed) {
    return (
      <div className="text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-tint text-brand">
          <Check className="h-6 w-6" strokeWidth={2.2} aria-hidden />
        </span>
        <h3 className="mt-4 text-xl font-semibold">{listed} is on the shelf</h3>
        <p className="mt-1 text-muted">
          Neighbors can see it now. You get a message when someone asks to borrow it.
        </p>
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          <Button
            variant="secondary"
            onClick={() => {
              setValues(EMPTY);
              setFile(null);
              showPreview(null);
              setListed(null);
            }}
          >
            List another
          </Button>
          <Link href="/tools">
            <Button className="w-full" data-autofocus>
              See it on the shelf
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div>
        <p className="mb-1.5 text-sm font-medium">Photo</p>
        <div className="flex items-center gap-4">
          <ToolImage
            url={removeImage ? null : preview}
            category={values.category}
            name="Photo preview"
            className="h-20 w-24 shrink-0 rounded-lg"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<ImagePlus className="h-4 w-4" />}
              onClick={() => fileInput.current?.click()}
            >
              {preview && !removeImage ? "Change photo" : "Add a photo"}
            </Button>
            {preview && !removeImage && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFile(null);
                  showPreview(null);
                  setRemoveImage(Boolean(initial?.imageUrl));
                }}
              >
                Remove
              </Button>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            className="sr-only"
            aria-label="Photo"
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
        </div>
        {errors.image ? (
          <p role="alert" className="mt-1.5 text-sm text-red-600">
            {errors.image}
          </p>
        ) : (
          <p className="mt-1.5 text-sm text-muted">Optional. JPG, PNG or WebP, up to 5 MB.</p>
        )}
      </div>

      <Field
        label="Name"
        error={errors.name}
        counter={{ value: values.name.trim().length, max: LIMITS.name }}
      >
        {(p) => (
          <input
            {...p}
            value={values.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder="What are you lending?"
            className={controlClass(Boolean(errors.name))}
          />
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category">
          {(p) => (
            <select
              {...p}
              value={values.category}
              onChange={(e) => set("category", e.target.value as ToolCategory)}
              className={controlClass(false)}
            >
              {TOOL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Condition">
          {(p) => (
            <select
              {...p}
              value={values.condition}
              onChange={(e) => set("condition", e.target.value as ToolCondition)}
              className={controlClass(false)}
            >
              {TOOL_CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {CONDITION_LABELS[c]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <Field
        label="Short description"
        error={errors.description}
        hint="What is included, and anything a borrower should know."
        counter={{ value: values.description.trim().length, max: LIMITS.description }}
      >
        {(p) => (
          <textarea
            {...p}
            rows={3}
            value={values.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Batteries, cases, how to use it"
            className={controlClass(Boolean(errors.description), "h-auto resize-none py-2.5")}
          />
        )}
      </Field>

      <FormError message={errors.form ?? null} />

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="dark" loading={pending}>
          {initial ? "Save changes" : "List tool"}
        </Button>
      </div>
    </form>
  );
}
