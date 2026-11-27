"use client";

import { deleteWish } from "@/app/actions";

export default function DeleteWishButton({ id }: { id: string }) {
  return (
    <form
      action={deleteWish}
      onSubmit={(e) => {
        if (!confirm("Remove this idea from the wishlist?")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="text-sm font-medium text-primary hover:underline">
        Delete
      </button>
    </form>
  );
}
