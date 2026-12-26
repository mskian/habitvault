import readline from "node:readline";
import { Writable } from "node:stream";
import { closeDatabaseGracefully, db, transaction } from "../db.js";
import { auth, ensureAuthSchema } from "../auth.js";

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    let muted = false;
    const mutableStdout = new Writable({
      write(chunk, encoding, callback) {
        if (!muted) process.stdout.write(chunk, encoding);
        callback();
      },
    });

    const rl = readline.createInterface({
      input: process.stdin,
      output: mutableStdout,
      terminal: true,
    });

    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });

    muted = true;
  });
}

function promptVisible(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  await ensureAuthSchema();

  const owner = db
    .prepare(`SELECT id, username, email FROM "user" ORDER BY rowid ASC LIMIT 1`)
    .get() as { id: string; username: string | null; email: string } | undefined;

  if (!owner) {
    process.stderr.write("No owner account exists yet. Complete first-time setup first.\n");
    closeDatabaseGracefully();
    process.exit(1);
  }

  process.stdout.write("\n=== HabitVault CLI Password Reset ===\n");
  process.stdout.write(`Owner username: ${owner.username || "(not set)"}\n\n`);

  const confirmEmail = await promptVisible("Enter owner email to confirm: ");
  if (confirmEmail.toLowerCase() !== owner.email.toLowerCase()) {
    process.stderr.write("Verification failed. Aborted.\n");
    closeDatabaseGracefully();
    process.exit(1);
  }

  const newPassword = await promptHidden("New password (12+ chars, upper, lower, number): ");
  if (
    newPassword.length < 12 ||
    newPassword.length > 128 ||
    !/[a-z]/.test(newPassword) ||
    !/[A-Z]/.test(newPassword) ||
    !/\d/.test(newPassword)
  ) {
    process.stderr.write("Password must be 12-128 chars with uppercase, lowercase, and a number.\n");
    closeDatabaseGracefully();
    process.exit(1);
  }

  const confirmPassword = await promptHidden("Confirm new password: ");
  if (newPassword !== confirmPassword) {
    process.stderr.write("Passwords do not match. Aborted.\n");
    closeDatabaseGracefully();
    process.exit(1);
  }

  const ctx = await auth.$context;
  const hashedPassword = await ctx.password.hash(newPassword);
  const nowIso = new Date().toISOString();

  const revokedCount = transaction(() => {
    const updated = db
      .prepare(
        `UPDATE "account"
         SET password = ?, updatedAt = ?
         WHERE userId = ? AND providerId = 'credential'`
      )
      .run(hashedPassword, nowIso, owner.id);

    if (updated.changes === 0) {
      throw new Error("CREDENTIAL_NOT_FOUND");
    }

    const revoked = db.prepare(`DELETE FROM "session" WHERE userId = ?`).run(owner.id);
    return revoked.changes;
  });

  process.stdout.write("\nPassword updated successfully.\n");
  process.stdout.write(`Revoked ${revokedCount} active session(s).\n`);
  closeDatabaseGracefully();
}

main().catch((err) => {
  const code = err instanceof Error && err.message === "CREDENTIAL_NOT_FOUND"
    ? "CREDENTIAL_NOT_FOUND"
    : "RESET_FAILED";
  process.stderr.write(`Password reset failed (${code}).\n`);
  closeDatabaseGracefully();
  process.exit(1);
});
