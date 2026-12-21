import { findAuthUserAcrossPages } from "./supabase_users.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("finds an exact email on a later Auth Admin page", async () => {
  const requests: number[] = [];
  const result = await findAuthUserAcrossPages("TARGET@example.com", async (page, perPage) => {
    requests.push(page);
    assert(perPage === 2, "test page size should be passed through");
    if (page === 1) {
      return {
        users: [
          { id: "user-a", email: "first@example.com" },
          { id: "user-b", email: "second@example.com" },
        ],
        failed: false,
      };
    }
    return { users: [{ id: "target-id", email: "target@example.com" }], failed: false };
  }, 2);

  assert(result.user?.id === "target-id", "expected the target user from page two");
  assert(requests.length === 2 && requests[1] === 2, "expected exactly two pages to be requested");
});

Deno.test("does not accept a partial or case-mismatched email", async () => {
  const result = await findAuthUserAcrossPages("sales@example.com", async () => ({
    users: [
      { id: "user-a", email: "sales-team@example.com" },
      { id: "user-b", email: "Sales@Example.com.attacker.test" },
    ],
    failed: false,
  }), 10);

  assert(result.user === null, "expected only exact email addresses to match");
  assert(!result.failed, "a completed lookup should not be reported as failed");
});

Deno.test("returns a lookup failure when an Auth Admin page request fails", async () => {
  const result = await findAuthUserAcrossPages("target@example.com", async () => ({
    users: [],
    failed: true,
  }));

  assert(result.failed, "expected an Auth directory failure");
  assert(result.user === null, "a failed lookup must not return a user");
});

Deno.test("stops after the final partial page when the email is absent", async () => {
  const requests: number[] = [];
  const result = await findAuthUserAcrossPages("missing@example.com", async (page) => {
    requests.push(page);
    return {
      users: page === 1
        ? [{ id: "user-a", email: "another@example.com" }, { id: "user-b", email: "other@example.com" }]
        : [{ id: "user-c", email: "third@example.com" }],
      failed: false,
    };
  }, 2);

  assert(result.user === null && !result.failed, "expected a clean not-found result");
  assert(requests.length === 2, "expected pagination to stop after a partial page");
});

Deno.test("returns a lookup failure when a page loader throws", async () => {
  const result = await findAuthUserAcrossPages("target@example.com", async () => {
    throw new Error("network unavailable");
  });
  assert(result.failed, "expected network errors to become failed lookups");
  assert(result.user === null, "a network error must not return a user");
});
