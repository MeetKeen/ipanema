import { z } from "zod";
import { normalizePhone } from "./phone";

export const nameSchema = (message: string) =>
  z.string().trim().min(1, message).max(100, "Не более 100 символов");

export const phoneSchema = z.string().transform((value, ctx) => {
  const phone = normalizePhone(value);
  if (!phone) {
    ctx.addIssue({ code: "custom", message: "Введите номер телефона, например +7 900 123-45-67" });
    return z.NEVER;
  }
  return phone;
});
