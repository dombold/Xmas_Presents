"use client";

import { startTransition, useActionState, useState } from "react";
import { addWish } from "@/app/actions";

export default function WishlistForm({
  personId,
  occasion = "CHRISTMAS",
}: {
  personId: string;
  occasion?: "CHRISTMAS" | "BIRTHDAY";
}) {
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [state, action, pending] = useActionState(async (prev: Awaited<ReturnType<typeof addWish>>, data: FormData) => {
    const result = await addWish(prev, data);
    // Clear the fields once the idea is saved; keep them if there was an error.
    if (!result?.error) {
      setText("");
      setUrl("");
    }
    return result;
  }, undefined);

  return (
    <form
      // Submitted via onSubmit so React doesn't reset the fields when the server returns an error.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="mt-3 space-y-4"
    >
      <input type="hidden" name="personId" value={personId} />
      <input type="hidden" name="occasion" value={occasion} />
      <p className="text-sm text-muted">Describe it, paste a link to the product, or both.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="wish-text" className="block text-sm font-semibold">
            Idea
          </label>
          <input
            id="wish-text"
            name="text"
            maxLength={200}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="e.g. Blue scarf, size M"
            className="input mt-1"
          />
        </div>
        <div>
          <label htmlFor="wish-url" className="block text-sm font-semibold">
            Link
          </label>
          <input
            id="wish-url"
            name="url"
            inputMode="url"
            maxLength={1000}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
            className="input mt-1"
          />
        </div>
      </div>
      {state?.error && (
        <p role="alert" className="font-medium text-primary">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Adding…" : "Add idea"}
      </button>
    </form>
  );
}
