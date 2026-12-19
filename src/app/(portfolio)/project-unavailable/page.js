import { notFound } from "next/navigation";

// This route intentionally ends rendering with a 404.
export const instant = false;

export default function UnavailableProject() {
  notFound();
}
