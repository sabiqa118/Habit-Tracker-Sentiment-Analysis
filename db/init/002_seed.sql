-- 30 days of demo data so the insights panel has something to show on first run.
-- Mood is built to correlate with Workout and Sleep, and not with Reading,
-- so the insights should surface the first two and ignore the third.
select setseed(0.42);

insert into habits (id, name) values
  ('00000000-0000-0000-0000-0000000000a1', 'Workout'),
  ('00000000-0000-0000-0000-0000000000a2', 'Sleep 8h'),
  ('00000000-0000-0000-0000-0000000000a3', 'Read 20 min');

-- random() is drawn in the subquery's select list on purpose: in a plain
-- WHERE clause Postgres pushes it down to the habits scan, so each habit gets
-- ONE coin flip reused for every day (all days logged or none).
insert into habit_logs (habit_id, day)
select id, day
from (
  select h.id, h.name, d::date as day, random() as r
  from habits h
  cross join generate_series(current_date - 30, current_date - 1, interval '1 day') d
) x
where r < case name when 'Workout' then 0.5 when 'Sleep 8h' then 0.6 else 0.45 end;

with days as (
  select d::date as day,
         exists (select 1 from habit_logs where habit_id = '00000000-0000-0000-0000-0000000000a1' and day = d::date) as workout,
         exists (select 1 from habit_logs where habit_id = '00000000-0000-0000-0000-0000000000a2' and day = d::date) as slept,
         random() as noise
  from generate_series(current_date - 30, current_date - 1, interval '1 day') d
),
scored as (
  select day, workout, slept,
         greatest(-1, least(1, -0.25 + 0.40 * workout::int + 0.30 * slept::int + (noise - 0.5) * 0.5)) as score
  from days
)
insert into journal_entries (day, body, sentiment_label, sentiment_score, emotions, top_emotion, model_version, created_at)
select day,
       case
         when score > 0.3  then 'Good day. ' || case when workout then 'The gym session cleared my head. ' else '' end || 'Got through my list and felt on top of things.'
         when score < -0.2 then 'Rough one. ' || case when not slept then 'Barely slept and everything felt heavy. ' else '' end || 'Hard to focus and annoyed at myself.'
         else 'Pretty normal day. Some things went fine, some did not.'
       end,
       case when score > 0.2 then 'positive' when score < -0.2 then 'negative' else 'neutral' end,
       round(score::numeric, 3),
       case
         when score > 0.2  then '{"joy": 0.78, "neutral": 0.12, "surprise": 0.05, "sadness": 0.05}'::jsonb
         when score < -0.2 then '{"sadness": 0.55, "anger": 0.25, "neutral": 0.15, "joy": 0.05}'::jsonb
         else '{"neutral": 0.70, "joy": 0.15, "sadness": 0.15}'::jsonb
       end,
       case when score > 0.2 then 'joy' when score < -0.2 then 'sadness' else 'neutral' end,
       'seed',
       day + time '21:00'
from scored;
