import { MAX_WORKBOOK_BYTES, XLSX_TYPE, type RosterList } from "@/app/roster/format";
import { databaseError, forbidden, instructorForCourse, isId, json } from "../../access";
import { readRoster } from "./workbook";

type Context = RouteContext<"/api/courses/[courseId]/roster">;
type Client = Exclude<Awaited<ReturnType<typeof instructorForCourse>>, Response>;
type RosterRow = {
  matriculation_number: string;
  full_name: string;
  student_id: string | null;
  course_groups: { name: string };
};

async function rosterForCourse(client: Client, courseId: string) {
  const { data, error } = await client.from("roster_entries")
    .select("matriculation_number,full_name,student_id,course_groups!inner(name)")
    .eq("course_id", courseId).order("matriculation_number")
    .overrideTypes<RosterRow[], { merge: false }>();
  if (error) return databaseError(error);
  const roster: RosterList = {
    entries: data.map(({ matriculation_number, full_name, student_id, course_groups }) => ({
      matriculationNumber: matriculation_number,
      fullName: full_name,
      group: course_groups.name,
      linked: student_id !== null,
    })),
  };
  return json(roster);
}

export async function GET(_request: Request, { params }: Context) {
  const { courseId } = await params;
  if (!isId(courseId)) return json({ error: "Invalid course ID" }, 400);
  const client = await instructorForCourse(courseId);
  return client instanceof Response ? client : rosterForCourse(client, courseId);
}

async function workbookBytes(request: Request) {
  const tooLarge = () => json({ issues: [{ message: "Fișierul Excel depășește 1 MB." }] }, 413);
  if (Number(request.headers.get("content-length")) > MAX_WORKBOOK_BYTES) return tooLarge();
  if (!request.body) return json({ issues: [{ message: "Alege un fișier Excel." }] }, 400);
  const reader = request.body.getReader();
  try {
    const bytes = new Uint8Array(MAX_WORKBOOK_BYTES);
    let offset = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return bytes.subarray(0, offset);
      if (offset + value.byteLength > MAX_WORKBOOK_BYTES) {
        await reader.cancel();
        return tooLarge();
      }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
  } catch {
    return json({ issues: [{ message: "Fișierul nu a putut fi încărcat." }] }, 400);
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request, { params }: Context) {
  const { courseId } = await params;
  if (!isId(courseId)) return json({ error: "Invalid course ID" }, 400);
  const client = await instructorForCourse(courseId);
  if (client instanceof Response) return client;
  const requestUrl = new URL(request.url);
  const host = request.headers.get("host") ?? requestUrl.host;
  const origin = request.headers.get("origin");
  if (origin && origin !== `${requestUrl.protocol}//${host}`) return forbidden();
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== XLSX_TYPE) {
    return json({ issues: [{ message: "Alege un fișier Excel .xlsx." }] }, 415);
  }
  const bytes = await workbookBytes(request);
  if (bytes instanceof Response) return bytes;
  const roster = await readRoster(bytes);
  if ("issues" in roster) return json(roster, 400);

  const { error } = await client.rpc("import_course_roster", { target_course: courseId, entries: roster.entries });
  if (error) {
    const row = /^[1-9]\d*$/.test(error.details ?? "") ? Number(error.details) : undefined;
    if (error.code === "23505") {
      return json({ issues: [{ row, message: "Datele studentului intră în conflict cu o înscriere sau cu lista existentă." }] }, 409);
    }
    if (error.code === "22023") {
      return json({ issues: [{ row, message: "Rândul este invalid sau semigrupa lipsește din curs." }] }, 400);
    }
    return databaseError(error);
  }

  return rosterForCourse(client, courseId);
}
