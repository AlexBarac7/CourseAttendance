alter table private.attendance_attempts
  add column browser_pseudonym bytea,
  add constraint accepted_browser_pseudonym check (
    browser_pseudonym is null or
    (outcome = 'accepted' and octet_length(browser_pseudonym) = 32)
  );
