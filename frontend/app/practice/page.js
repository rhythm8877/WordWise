import Practice from "@/components/Practice";
import { findLevel } from "@/lib/levels";
import { findSeconds } from "@/lib/sessions";

export const metadata = { title: "Practice | WordWise" };

export default async function Page({ searchParams }) {
  const { level, sample, time } = await searchParams;
  return <Practice level={findLevel(level)} sample={sample === "1"} seconds={findSeconds(time)} />;
}
