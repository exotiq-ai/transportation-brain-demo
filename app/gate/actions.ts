"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { GATE_COOKIE, gateToken } from "@/lib/gate";

export async function enter(formData: FormData) {
  const expected = process.env.DEMO_PASSCODE;
  const given = String(formData.get("passcode") ?? "");
  if (!expected) redirect("/gate?unset=1");
  if (given !== expected) redirect("/gate?wrong=1");
  (await cookies()).set(GATE_COOKIE, gateToken(expected), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 14, path: "/" });
  redirect("/");
}
