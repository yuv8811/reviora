import { Form, useActionData } from "react-router";
import { connectDB } from "../db.server.js";
import { ReviewRequest } from "../models/reviewRequest.model.js";

export async function action({ request }) {
  const token = new URL(request.url).searchParams.get("token");
  if (!/^[a-f0-9]{64}$/.test(token)) return { ok: false };
  await connectDB();
  const row = await ReviewRequest.findOneAndUpdate(
    { token },
    { $set: { optedOut: true } },
  ).lean();
  if (row)
    await ReviewRequest.updateMany(
      { shop: row.shop, customerEmail: row.customerEmail, status: "SCHEDULED" },
      { $set: { status: "CANCELLED" } },
    );
  return { ok: !!row };
}
export default function Unsubscribe() {
  const result = useActionData();
  return (
    <main>
      <h1>Review email preferences</h1>
      {result ? (
        <p>
          {result.ok
            ? "Review emails from this store have been stopped."
            : "This link is invalid."}
        </p>
      ) : (
        <Form method="post">
          <button>Stop review emails from this store</button>
        </Form>
      )}
    </main>
  );
}
