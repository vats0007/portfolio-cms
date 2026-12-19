import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { visitorClient } from "./public";
import { displaySettings } from "../public-content.mjs";

// Only the filtered public projection is eligible for display.
export const publicSettings = cache(async () => {
  await connection();
  const { data, error } = await visitorClient().from("published_site_settings").select("*").maybeSingle();
  if (error) console.error("Public settings unavailable", error.code);
  return displaySettings(error ? null : data);
});
