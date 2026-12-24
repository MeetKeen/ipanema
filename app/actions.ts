"use server";

import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { IANAZone } from "luxon";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSession, destroySession } from "@/lib/auth";
import { verifyCode } from "@/lib/code";
import { BUSY_MESSAGE, db, isBusyError } from "@/lib/db";
import { upsertVerifiedUser } from "@/lib/users";
import { nameSchema, phoneSchema } from "@/lib/validation";

export type FormState = {
  error?: string;
  fieldErrors?: Partial<Record<string, string[]>>;
  // Submitted values, to refill the form: React resets it after every action
  values?: Record<string, string>;
  suggest?: "login" | "register";
};

const registerSchema = z.object({
  firstName: nameSchema("Введите имя"),
  lastName: nameSchema("Введите фамилию"),
  phone: phoneSchema,
  businessName: z.string().trim().max(100, "Не более 100 символов"),
  code: z.string(),
  timezone: z
    .string()
    .refine((zone) => IANAZone.isValidZone(zone), "Не удалось определить часовой пояс браузера"),
});

const loginSchema = z.object({ phone: phoneSchema, code: z.string() });

const WRONG_CODE = { code: ["Неверный код подтверждения"] };

function readValues(formData: FormData, names: string[]): Record<string, string> {
  return Object.fromEntries(
    names.map((name) => {
      const value = formData.get(name);
      return [name, typeof value === "string" ? value : ""];
    }),
  );
}

export async function register(_state: FormState, formData: FormData): Promise<FormState> {
  const values = readValues(formData, Object.keys(registerSchema.shape));
  const parsed = registerSchema.safeParse(values);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return { values, fieldErrors, error: fieldErrors.timezone?.[0] };
  }

  const { phone, firstName, lastName, businessName, timezone, code } = parsed.data;
  if (!(await verifyCode(phone, code))) return { values, fieldErrors: WRONG_CODE };

  const alreadyRegistered: FormState = {
    values,
    error: "Для этого номера уже есть календарь.",
    suggest: "login",
  };

  let userId: string | null;
  try {
    userId = await db.$transaction(async (tx) => {
      const existing = await tx.calendar.findFirst({ where: { owner: { phone } } });
      if (existing) return null;

      const user = await upsertVerifiedUser(tx, { phone, firstName, lastName });
      await tx.calendar.create({
        data: {
          ownerId: user.id,
          businessName: businessName || null,
          slug: randomBytes(8).toString("base64url"),
          format: "individual",
          capacity: 1,
          timezone,
        },
      });
      return user.id;
    });
  } catch (error) {
    if (isBusyError(error)) return { values, error: BUSY_MESSAGE };
    // A concurrent registration of the same phone won the race
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return alreadyRegistered;
    }
    throw error;
  }
  if (!userId) return alreadyRegistered;

  await createSession(userId);
  redirect("/admin");
}

export async function login(_state: FormState, formData: FormData): Promise<FormState> {
  const values = readValues(formData, Object.keys(loginSchema.shape));
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) {
    return { values, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  if (!(await verifyCode(parsed.data.phone, parsed.data.code))) {
    return { values, fieldErrors: WRONG_CODE };
  }

  let user;
  try {
    user = await db.user.findUnique({
      where: { phone: parsed.data.phone },
      include: { calendar: true },
    });
  } catch (error) {
    if (isBusyError(error)) return { values, error: BUSY_MESSAGE };
    throw error;
  }
  if (!user) {
    return { values, error: "Этот номер ещё не зарегистрирован.", suggest: "register" };
  }

  await createSession(user.id);
  redirect(user.calendar ? "/admin" : "/my");
}

// Only own pages are allowed as a target: the argument comes from the client
const LOGOUT_TARGET = /^\/(login|b\/[\w-]+)?$/;

export async function logout(returnTo: string): Promise<void> {
  await destroySession();
  redirect(LOGOUT_TARGET.test(returnTo) ? returnTo : "/login");
}
