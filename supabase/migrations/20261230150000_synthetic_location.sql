-- Local fixtures only. Consume the scenario when the first check-in succeeds.
alter table private.synthetic_review_inputs
  drop constraint synthetic_review_inputs_classification_check,
  add constraint synthetic_review_inputs_classification_check check (classification in
    ('unavailable', 'inside', 'uncertainNear', 'uncertainFar', 'campusFar', 'uncertainCampus', 'outside')),
  add column location_scenario text check (location_scenario in
    ('failure', 'lab', 'near', 'far', 'campus', 'boundary', 'remote')),
  add constraint synthetic_location_one_stage check (location_scenario is null or classification is null);
