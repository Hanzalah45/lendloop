import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { day, seed, setupBackend } from "./helpers";

afterEach(() => {
  vi.useRealTimers();
});

describe("public tool list", () => {
  it("works signed out and exposes only name and category", async () => {
    const t = setupBackend();
    await seed(t);
    const list = await t.query(api.tools.listPublic, {});
    expect(list).toHaveLength(1);
    expect(Object.keys(list[0]).sort()).toEqual(["_id", "category", "name"]);
  });
});

describe("signed-in tool list", () => {
  it("requires sign in", async () => {
    const t = setupBackend();
    await expect(t.query(api.tools.list, {})).rejects.toThrow(/sign in/i);
  });

  it("shows availability, first names only, and filters by category", async () => {
    const t = setupBackend();
    const { ada, ben, drillId } = await seed(t);
    await ada.as.mutation(api.tools.create, {
      name: "Tent",
      category: "camping",
      condition: "fair",
      description: "",
    });

    const all = await ben.as.query(api.tools.list, {});
    expect(all.map((x) => x.name).sort()).toEqual(["Cordless drill", "Tent"]);
    expect(all.every((x) => x.ownerName === "Ada")).toBe(true);
    expect(JSON.stringify(all)).not.toContain("ada@lendloop.test");

    const camping = await ben.as.query(api.tools.list, { category: "camping" });
    expect(camping.map((x) => x.name)).toEqual(["Tent"]);

    const loanId = await ben.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(0),
      endDate: day(2),
    });
    await ada.as.mutation(api.loans.setStatus, { loanId, status: "approved" });
    const drill = (await ben.as.query(api.tools.list, {})).find((x) => x._id === drillId);
    expect(drill?.availability).toEqual({ state: "on_loan", until: day(2) });
  });
});

describe("creating and editing tools", () => {
  it("trims input and rejects empty or oversized fields", async () => {
    const t = setupBackend();
    const { ben } = await seed(t);
    const base = { category: "garden" as const, condition: "good" as const, description: "" };

    await expect(ben.as.mutation(api.tools.create, { ...base, name: "   " })).rejects.toThrow(
      /give the tool a name/i,
    );
    await expect(
      ben.as.mutation(api.tools.create, { ...base, name: "x".repeat(81) }),
    ).rejects.toThrow(/under 80 characters/);

    const id = await ben.as.mutation(api.tools.create, { ...base, name: "  Rake  " });
    const mine = await ben.as.query(api.tools.mine, {});
    expect(mine.find((x) => x._id === id)?.name).toBe("Rake");
  });

  it("lets only the owner edit, not other users and not admins", async () => {
    const t = setupBackend();
    const { ada, ben, admin, drillId } = await seed(t);
    const edit = {
      toolId: drillId,
      name: "Hammer drill",
      category: "power_tools" as const,
      condition: "worn" as const,
      description: "",
    };

    await expect(ben.as.mutation(api.tools.update, edit)).rejects.toThrow(/own listings/);
    await expect(admin.as.mutation(api.tools.update, edit)).rejects.toThrow(/own listings/);
    await ada.as.mutation(api.tools.update, edit);
    expect((await ada.as.query(api.tools.mine, {}))[0].name).toBe("Hammer drill");
  });
});

describe("error details", () => {
  it("tells the UI which field an error belongs to", async () => {
    const t = setupBackend();
    const { ben } = await seed(t);
    const err = await ben.as
      .mutation(api.tools.create, {
        name: " ",
        category: "garden",
        condition: "good",
        description: "",
      })
      .catch((e: unknown) => e);
    expect((err as { data: unknown }).data).toEqual({
      code: "BAD_REQUEST",
      message: "Give the tool a name.",
      field: "name",
    });
  });
});

describe("removing tools", () => {
  it("blocks other users", async () => {
    const t = setupBackend();
    const { ben, drillId } = await seed(t);
    await expect(ben.as.mutation(api.tools.remove, { toolId: drillId })).rejects.toThrow(
      /own listings/,
    );
  });

  it("stops the owner while the tool is out, but lets an admin remove it", async () => {
    const t = setupBackend();
    const { ada, ben, admin, drillId } = await seed(t);
    const loanId = await ben.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(0),
      endDate: day(1),
    });
    await ada.as.mutation(api.loans.setStatus, { loanId, status: "approved" });

    await expect(ada.as.mutation(api.tools.remove, { toolId: drillId })).rejects.toThrow(
      /out on loan/,
    );
    await admin.as.mutation(api.tools.remove, { toolId: drillId });
    expect(await t.query(api.tools.listPublic, {})).toHaveLength(0);
    expect((await ben.as.query(api.loans.myRequests, {}))[0].toolName).toBe("Removed listing");
  });

  it("declines pending requests when the owner removes a listing", async () => {
    const t = setupBackend();
    const { ada, ben, drillId } = await seed(t);
    await ben.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(1),
      endDate: day(2),
    });
    await ada.as.mutation(api.tools.remove, { toolId: drillId });
    expect((await ben.as.query(api.loans.myRequests, {}))[0].status).toBe("declined");
  });
});

describe("tool page", () => {
  it("returns details, upcoming booked dates and the viewer's pending request", async () => {
    const t = setupBackend();
    const { ada, ben, cy, drillId } = await seed(t);
    const approved = await ben.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(1),
      endDate: day(2),
    });
    await ada.as.mutation(api.loans.setStatus, { loanId: approved, status: "approved" });
    await cy.as.mutation(api.loans.request, {
      toolId: drillId,
      startDate: day(5),
      endDate: day(6),
    });

    const forCy = await cy.as.query(api.tools.get, { toolId: drillId });
    expect(forCy).toMatchObject({
      name: "Cordless drill",
      ownerName: "Ada",
      isMine: false,
      imageUrl: null,
      booked: [{ startDate: day(1), endDate: day(2) }],
      myPendingRequest: { startDate: day(5), endDate: day(6) },
    });
    expect((await ben.as.query(api.tools.get, { toolId: drillId }))?.myPendingRequest).toBeNull();
    expect(await cy.as.query(api.tools.get, { toolId: "not-an-id" })).toBeNull();
  });
});

describe("tool photos", () => {
  async function store(t: ReturnType<typeof setupBackend>, type: string, bytes = 10) {
    return await t.run(async (ctx) =>
      ctx.storage.store(new Blob([new Uint8Array(bytes)], { type })),
    );
  }

  it("accepts an image and returns a URL for it", async () => {
    const t = setupBackend();
    const { ben } = await seed(t);
    const imageId = await store(t, "image/jpeg");
    const id = await ben.as.mutation(api.tools.create, {
      name: "Rake",
      category: "garden",
      condition: "good",
      description: "",
      imageId,
    });
    const rake = (await ben.as.query(api.tools.mine, {})).find((x) => x._id === id);
    expect(rake?.imageUrl).toMatch(/^https?:\/\//);
  });

  it("rejects files that are not photos", async () => {
    const t = setupBackend();
    const { ben } = await seed(t);
    const imageId = await store(t, "application/pdf");
    await expect(
      ben.as.mutation(api.tools.create, {
        name: "Rake",
        category: "garden",
        condition: "good",
        description: "",
        imageId,
      }),
    ).rejects.toThrow(/JPG, PNG or WebP/);
  });

  it("only signed-in users can get an upload URL", async () => {
    const t = setupBackend();
    await expect(t.mutation(api.tools.generateUploadUrl, {})).rejects.toThrow(/sign in/i);
  });
});
