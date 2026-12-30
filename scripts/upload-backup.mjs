import fs from "node:fs";
import path from "node:path";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--env" && argv[i + 1]) {
      out.env = argv[++i];
    } else if (argv[i] === "--file" && argv[i + 1]) {
      out.file = argv[++i];
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.env || !args.file) {
    throw new Error(
      "Usage: node scripts/upload-backup.mjs --env <staging|production> --file <path>",
    );
  }

  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  const bucket = process.env.BACKUP_STORAGE_BUCKET || "db-backups";

  if (!supabaseUrl || !secretKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are required for backup upload");
  }

  const authHeaders = {
    apikey: secretKey,
    Authorization: `Bearer ${secretKey}`,
  };

  // Ensure private backup bucket exists
  await fetch(`${supabaseUrl}/storage/v1/bucket`, {
    method: "POST",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ id: bucket, name: bucket, public: false }),
  });

  const fileBytes = fs.readFileSync(args.file);
  const objectPath = `${args.env}/${path.basename(args.file)}`;

  const uploadRes = await fetch(
    `${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath}`,
    {
      method: "POST",
      headers: {
        ...authHeaders,
        "Content-Type": "application/octet-stream",
        "x-upsert": "false",
      },
      body: fileBytes,
    },
  );
  if (!uploadRes.ok) {
    const body = await uploadRes.text();
    throw new Error(`Backup upload failed (${String(uploadRes.status)}): ${body}`);
  }

  // Enforce 7-day retention inside the bucket prefix
  const listRes = await fetch(
    `${supabaseUrl}/storage/v1/object/list/${encodeURIComponent(bucket)}`,
    {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ prefix: `${args.env}/`, limit: 200 }),
    },
  );
  if (listRes.ok) {
    const items = await listRes.json();
    const cutoff = Date.now() - SEVEN_DAYS_MS;
    const expired = items
      .filter((item) => item.created_at && Date.parse(item.created_at) < cutoff)
      .map((item) => `${args.env}/${item.name}`);
    if (expired.length > 0) {
      await fetch(`${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}`, {
        method: "DELETE",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: expired }),
      });
    }
  }

  console.log(`Uploaded encrypted backup to private bucket "${bucket}/${objectPath}"`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
