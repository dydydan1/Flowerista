import { execSync } from "node:child_process";

/** Asks once for the local Supabase address and keys, because the command is slow. */
export default function setup() {
  process.env.LOCAL_SUPABASE = execSync("npx supabase status -o json", {
    stdio: ["ignore", "pipe", "ignore"],
  }).toString();
}
