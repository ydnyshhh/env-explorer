import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { RecordMap, Slug } from "../../lib/contracts";
import { LocalDataSource, SupabaseResearchDataSource, type Filters } from "../../lib/data";

const api = process.env.EXPLORER_TEST_API_URL ?? "";
const publicKey = process.env.EXPLORER_TEST_PUBLIC_KEY ?? "";
const serviceKey = process.env.EXPLORER_TEST_SERVICE_KEY ?? "";
const pg = process.env.EXPLORER_TEST_PG_CONTAINER ?? "supabase_db_environment-explorer-local";
const source = { path: "README.md", start: 1 };
const sha = "a".repeat(40);
const projects: Slug[] = ["policy-shift", "synthetic-workspace-gym"];

test("80 synthetic studies use the same global search, date order and pages through PostgREST", async () => {
  assert.match(api, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
  assert.ok(publicKey && serviceKey, "Use credentials from the same disposable loopback project.");
  const auth = { persistSession: false, autoRefreshToken: false };
  const owner = createClient(api, serviceKey, { auth });
  const reader = createClient(api, publicKey, { auth });
  const collection = randomUUID();
  const slug = "toy-studies-" + collection.slice(0, 8);
  const seed = spawnSync("docker", ["exec", "-i", pg, "psql", "-U", "postgres", "-d", "postgres", "-Xq", "-v", "ON_ERROR_STOP=1"], {
    input: "insert into public.collections(id,slug,name,enabled) values ('" + collection + "','" + slug + "','Synthetic study fixture',true);",
    encoding: "utf8",
  });
  assert.equal(seed.status, 0, seed.stderr);

  const projectBodies: RecordMap["project"][] = projects.map(project => ({
    slug: project, sha, title: "Synthetic project", question: "Can a report be formatted?", method: "Test procedure",
    limits: "Synthetic fixtures", license: "Test fixture", icon: "Box", domain: "Reports", source,
  }));
  const studies: RecordMap["study"][] = Array.from({ length: 80 }, (_, index) => ({
    project: projects[index % projects.length], id: "toy-" + String(Math.floor(index / 2)).padStart(2, "0"),
    date: index % 5 === 0 ? null : "2026-11-" + String((Math.floor(index / 2) * 7) % 28 + 1).padStart(2, "0"),
    title: index % 3 === 0 ? "Toy heading exercise" : "Toy formatting exercise",
    summary: "Synthetic study", protocol: "Format the document", limits: "Example population only",
    evidence: index % 4 < 2 ? "Public aggregate" : "Scripted fixture", model: null, metrics: [], source,
  }));
  const rows = [
    ...projectBodies.map(body => ({ kind: "project", key: body.slug, project: body.slug, body })),
    ...studies.map(body => ({ kind: "study", key: body.id, project: body.project, body })),
  ].map(record => ({ ...record, id: randomUUID(), revision: sha, classification: "public_documentation" }));
  const { error: commit } = await owner.rpc("explorer_publish", {
    collection_slug: slug, manifest_digest: createHash("sha256").update(collection).digest("hex"),
    manifest_body: { schemaVersion: "1.0", collection: slug }, payload: rows,
  });
  assert.equal(commit, null);
  const email = slug + "@example.invalid", password = randomUUID() + "aA1!";
  const { data: created, error: createError } = await owner.auth.admin.createUser({ email, password, email_confirm: true });
  assert.equal(createError, null);
  assert.ok(created.user);
  try {
    assert.equal((await owner.rpc("explorer_membership", {
      collection_slug: slug, reviewer_user: created.user.id, enable_reviewer: true, expiry: null,
    })).error, null);
    assert.equal((await reader.auth.signInWithPassword({ email, password })).error, null);
    const local = new LocalDataSource(studies.map(body => ({ kind: "study", body })));
    const hosted = new SupabaseResearchDataSource(reader, collection);
    const filters: Filters[] = [
      { sort: "date", desc: true },
      { sort: "date", evidence: "Scripted fixture" },
      { sort: "date", desc: true, q: "heading", dateAvailable: true },
    ];
    for (const filter of filters) {
      for (const page of [1, 2, 3, 4, 5]) {
        const query = { ...filter, size: 25, page };
        const [expected, observed] = await Promise.all([local.list("study", query), hosted.list("study", query)]);
        assert.deepEqual(observed, expected, JSON.stringify(query));
      }
    }
  } finally {
    await owner.auth.admin.deleteUser(created.user.id);
  }
});
