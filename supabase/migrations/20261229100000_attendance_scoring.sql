-- NULL denotes legacy clients or rows without verifiable submission identity.
alter table private.attendance_attempts add column submission_id uuid;
