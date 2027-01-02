import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { forbidden, isId, json } from "../api/courses/access";
import { rosterKey } from "./roster";

export async function prepareOffline(db: PoolClient, meeting: string, instructor: string, device: unknown) {
  if (!isId(device)) return json({ error: "Invalid device" }, 400);
  const { rows: [lab] } = await db.query(
    `select m.course_id, m.group_id, c.name as course, g.name as "group", m.starts_at,
      statement_timestamp() as server_time
     from meetings m join course_instructors i using(course_id)
     join courses c on c.id=m.course_id
     join course_groups g on g.id=m.group_id and g.course_id=m.course_id
     where m.id=$1 and i.instructor_id=$2
       and (m.starts_at at time zone 'Europe/Bucharest')::date =
           (statement_timestamp() at time zone 'Europe/Bucharest')::date
     for share of m, i`,
    [meeting, instructor],
  );
  if (!lab) return forbidden();
  const { rows: [reservation] } = await db.query(
    `insert into private.offline_preparations(meeting_id,instructor_id,device_id,secret)
     values ($1,$2,$3,$4)
     on conflict (meeting_id,instructor_id,device_id) do update set device_id=excluded.device_id
     returning id,secret`,
    [meeting, instructor, device, randomBytes(32)],
  );
  const { rows } = await db.query(
    `select student_id, matriculation_number, coalesce(full_name,'Student ' || left(student_id::text,8)) as name
     from private.attendance_members where course_id=$1 and group_id=$2
     order by name,matriculation_number,student_id`,
    [lab.course_id, lab.group_id],
  );
  return json({
    meeting, instructor, session: reservation.id, key: reservation.secret.toString("base64"),
    course: lab.course, group: lab.group, startsAt: lab.starts_at, serverTime: lab.server_time,
    roster: rows.map(p => ({
      name: p.name, key: rosterKey(reservation.id, p.student_id, p.matriculation_number),
    })),
  });
}
