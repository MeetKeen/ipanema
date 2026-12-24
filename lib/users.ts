import type { Prisma } from "@prisma/client";

/**
 * Creates the user or updates the name of an existing one.
 * Call only after the confirmation code for this phone has been verified.
 */
export function upsertVerifiedUser(
  tx: Prisma.TransactionClient,
  { phone, firstName, lastName }: { phone: string; firstName: string; lastName: string },
) {
  return tx.user.upsert({
    where: { phone },
    create: { phone, firstName, lastName },
    update: { firstName, lastName },
  });
}

export type VerifiedContact = { phone: string; firstName: string; lastName: string };

/**
 * Creates the user or returns the existing one, keeping its name unchanged.
 * Call only after the confirmation code for this phone has been verified.
 */
export function findOrCreateVerifiedUser(tx: Prisma.TransactionClient, contact: VerifiedContact) {
  return tx.user.upsert({ where: { phone: contact.phone }, create: contact, update: {} });
}
