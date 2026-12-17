-- GL-44 | S13 - Bo sung so cho con lai (remaining_seats) cho public_open_classes
-- Chay sau 20261216000100_gl32_create_core_schema.sql va 20261216000200_gl63_rls_views_rpcs.sql.
-- Chi dem so luot dang ky, khong tra ve du lieu ca nhan hoc vien (BR14, BR15).

begin;

create or replace view public.public_open_classes
with (security_barrier = true)
as
select
    cl.id as class_id,
    cl.course_id,
    co.name as course_name,
    co.description as course_description,
    co.level,
    co.duration,
    co.tuition_fee,
    cl.start_date,
    cl.schedule_description,
    cl.status,
    greatest(cl.max_students - coalesce(enr.enrolled_count, 0), 0)::integer as remaining_seats
from public.classes as cl
join public.courses as co on co.id = cl.course_id
left join (
    select class_id, count(*)::integer as enrolled_count
    from public.enrollments
    group by class_id
) as enr on enr.class_id = cl.id
where cl.status = 'Đang tuyển sinh'
  and co.is_active = true;

revoke all on public.public_open_classes from public;
grant select on public.public_open_classes to anon, authenticated;

commit;
