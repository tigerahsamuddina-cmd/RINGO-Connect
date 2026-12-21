export type AuthUserLike = {
  id?: unknown;
  email?: unknown;
};

export type AuthUserPage = {
  users: AuthUserLike[];
  failed: boolean;
};

export type AuthUserPageLoader = (page: number, perPage: number) => Promise<AuthUserPage>;

/**
 * The documented Auth Admin list-users API supports pagination, not a reliable
 * email filter. Walk pages and compare the address exactly to avoid duplicate
 * invitations when a workspace's target account is beyond page one.
 */
export async function findAuthUserAcrossPages(
  email: string,
  loadPage: AuthUserPageLoader,
  perPage = 1000,
): Promise<{ user: AuthUserLike | null; failed: boolean }> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !Number.isInteger(perPage) || perPage < 1) {
    return { user: null, failed: true };
  }

  for (let page = 1; ; page += 1) {
    let result: AuthUserPage;
    try {
      result = await loadPage(page, perPage);
    } catch {
      return { user: null, failed: true };
    }
    if (result.failed) return { user: null, failed: true };

    const match = result.users.find((candidate) =>
      typeof candidate.id === "string" &&
      typeof candidate.email === "string" &&
      candidate.email.trim().toLowerCase() === normalizedEmail
    );
    if (match) return { user: match, failed: false };

    if (result.users.length < perPage) return { user: null, failed: false };
  }
}
