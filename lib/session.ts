import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const getOptionalUser = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
});

export const requireUser = cache(async () => {
  const user = await getOptionalUser();

  if (!user) {
    redirect("/login");
  }

  return user;
});