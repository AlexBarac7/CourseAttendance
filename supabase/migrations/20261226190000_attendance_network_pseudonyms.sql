alter table private.attendance_attempts
  add column network_pseudonym bytea,
  add column network_country_pseudonym bytea,
  add constraint accepted_network_pseudonym check (
    network_pseudonym is null or
    (outcome = 'accepted' and octet_length(network_pseudonym) = 32)
  ),
  add constraint accepted_network_country_pseudonym check (
    network_country_pseudonym is null or
    (outcome = 'accepted' and octet_length(network_country_pseudonym) = 32)
  );
