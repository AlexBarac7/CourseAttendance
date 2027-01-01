alter table private.attendance_terms
  add column academic_year text check (btrim(academic_year) <> ''),
  add column semester text check (btrim(semester) <> '');
