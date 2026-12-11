import { describe, expect, it } from "vitest";
import { api } from "../../convex/_generated/api";
import { setupBackend } from "./helpers";

describe("user profile sync", () => {
  it("falls back to the email name when the token has an empty name", async () => {
    const t = setupBackend();
    const as = t.withIdentity({ name: "", email: "Lena@Example.com", subject: "lena" });

    await as.mutation(api.users.store, {});
    const me = await as.query(api.users.me, {});

    expect(me?.name).toBe("lena");
  });

  it("updates the name and role once the token carries them", async () => {
    const t = setupBackend();
    const bare = t.withIdentity({ subject: "admin-user", tokenIdentifier: "issuer|admin-user" });
    await bare.mutation(api.users.store, {});
    expect((await bare.query(api.users.me, {}))?.role).toBe("user");

    const full = t.withIdentity({
      subject: "admin-user",
      tokenIdentifier: "issuer|admin-user",
      name: "Alex Admin",
      email: "admin@lendloop.test",
    });
    await full.mutation(api.users.store, {});
    const me = await full.query(api.users.me, {});

    expect(me?.name).toBe("Alex Admin");
    expect(me?.role).toBe("admin");
  });
});
